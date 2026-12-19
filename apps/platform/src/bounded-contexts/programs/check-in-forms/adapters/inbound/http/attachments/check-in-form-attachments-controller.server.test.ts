import { describe, expect, it } from "vitest";

import type { ResolvedSession } from "~/bounded-contexts/access/public/session";
import {
  DiscardCheckInFormAttachmentFilesUseCase,
  type OpenCheckInFormAttachmentUseCase,
  type RecordCheckInFormAttachmentResult,
  type RecordCheckInFormAttachmentUseCase,
  type RemoveCheckInFormAttachmentUseCase,
  StoreCheckInFormAttachmentFileUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { CheckInFormAttachmentsController } from "./check-in-form-attachments-controller.server";

type AttachmentReference = { storageKey: string; keyId: string };

const CLIENT_SESSION: ResolvedSession = {
  account: { authSubjectId: "user_ana", id: "acct_ana", role: "CLIENT" },
  kind: "authenticated",
};

const SEND_ID = "5f1c3a8e-7b2d-4e6f-9a0b-1c2d3e4f5a6b";
const ATTACHMENTS_ADDRESS =
  "http://localhost/api/client/check-in-forms/attachments";
const NEW_FILE = "client-1/check-in-forms/att-new.bin";
const DROPPED_FILE: AttachmentReference = {
  storageKey: "client-1/check-in-forms/att-old.bin",
  keyId: "unit",
};
const ADDED: RecordCheckInFormAttachmentResult = {
  status: "added",
  attachment: {
    id: "0b6e2c1a-4d3f-4a5b-8c7d-9e0f1a2b3c4d",
    kind: "pdf",
    name: "log.pdf",
    sizeBytes: 4,
  },
  droppedFiles: [DROPPED_FILE],
};

class InMemoryAttachmentStore {
  readonly files = new Set<string>([DROPPED_FILE.storageKey]);
  deleteFailing: Error | null = null;

  async store(owner: {
    clientId: string;
    attachmentId: string;
  }): Promise<AttachmentReference> {
    const storageKey = `${owner.clientId}/check-in-forms/${owner.attachmentId}.bin`;
    this.files.add(storageKey);

    return { storageKey, keyId: "unit" };
  }

  async open(): Promise<Uint8Array | null> {
    return null;
  }

  async delete(reference: AttachmentReference): Promise<void> {
    if (this.deleteFailing) {
      throw this.deleteFailing;
    }
    this.files.delete(reference.storageKey);
  }
}

class CommittingUnitOfWork {
  failing: Error | null = null;

  readonly run = async <T>(work: () => Promise<T>): Promise<T> => {
    const done = await work();
    if (this.failing) {
      throw this.failing;
    }

    return done;
  };
}

function createController(
  recording: () => Promise<RecordCheckInFormAttachmentResult>,
) {
  const store = new InMemoryAttachmentStore();
  const unitOfWork = new CommittingUnitOfWork();
  const checkInFormAttachmentsController = new CheckInFormAttachmentsController(
    {
      storeCheckInFormAttachmentFileUseCase:
        new StoreCheckInFormAttachmentFileUseCase({
          ownClientPort: { clientIdOf: async () => "client-1" },
          attachmentContentsPort: {
            prepare: async (bytes) => ({
              status: "accepted",
              kind: "pdf",
              bytes,
            }),
          },
          checkInFormAttachmentStorePort: store,
          checkInFormIdsPort: { generate: () => "att-new" },
        }),
      recordCheckInFormAttachmentUseCase: {
        execute: recording,
      } as unknown as RecordCheckInFormAttachmentUseCase,
      discardCheckInFormAttachmentFilesUseCase:
        new DiscardCheckInFormAttachmentFilesUseCase({
          checkInFormAttachmentStorePort: store,
        }),
      openCheckInFormAttachmentUseCase: {
        execute: async () => ({ status: "not-found" }),
      } as unknown as OpenCheckInFormAttachmentUseCase,
      removeCheckInFormAttachmentUseCase: {
        execute: async () => ({ status: "not-found" }),
      } as unknown as RemoveCheckInFormAttachmentUseCase,
      unitOfWork: unitOfWork.run,
    },
  );

  return { checkInFormAttachmentsController, store, unitOfWork };
}

function addArgs() {
  const form = new FormData();
  form.set("sendId", SEND_ID);
  form.set("file", new File([new Uint8Array([37, 80, 68, 70])], "log.pdf"));

  return createRequestArgs({
    session: CLIENT_SESSION,
    request: new Request(ATTACHMENTS_ADDRESS, { method: "POST", body: form }),
  });
}

describe("CheckInFormAttachmentsController.add", () => {
  it("keeps the new file and deletes the dropped files' bytes once the record commits", async () => {
    // arrange
    const setup = createController(async () => ADDED);

    // act
    const response =
      await setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      status: "added",
      attachment: (ADDED as Extract<typeof ADDED, { status: "added" }>)
        .attachment,
    });
    expect([...setup.store.files]).toEqual([NEW_FILE]);
  });

  it("answers the add when a dropped file's bytes cannot be deleted", async () => {
    // arrange
    const setup = createController(async () => ADDED);
    setup.store.deleteFailing = new Error("disk busy");

    // act
    const response =
      await setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    expect(response.status).toBe(201);
    expect(setup.store.files.has(NEW_FILE)).toBe(true);
  });

  it("deletes the new file and keeps the dropped file's bytes when the unit of work does not commit", async () => {
    // arrange
    const setup = createController(async () => ADDED);
    setup.unitOfWork.failing = new Error("commit failed");

    // act
    const adding = setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    await expect(adding).rejects.toThrow("commit failed");
    expect([...setup.store.files]).toEqual([DROPPED_FILE.storageKey]);
  });

  it("deletes the new file and keeps the dropped file's bytes when the record cannot be written", async () => {
    // arrange
    const setup = createController(() => Promise.reject(new Error("down")));

    // act
    const adding = setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    await expect(adding).rejects.toThrow("down");
    expect([...setup.store.files]).toEqual([DROPPED_FILE.storageKey]);
  });

  it("answers with the record's failure when the new file cannot be deleted either", async () => {
    // arrange
    const setup = createController(() => Promise.reject(new Error("down")));
    setup.store.deleteFailing = new Error("disk gone");

    // act
    const adding = setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    await expect(adding).rejects.toThrow("down");
  });

  it("deletes the new file when the record is refused", async () => {
    // arrange
    const setup = createController(async () => ({
      status: "refused",
      refusal: "already-sent",
    }));

    // act
    const response =
      await setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      status: "refused",
      refusal: "already-sent",
    });
    expect([...setup.store.files]).toEqual([DROPPED_FILE.storageKey]);
  });
});
