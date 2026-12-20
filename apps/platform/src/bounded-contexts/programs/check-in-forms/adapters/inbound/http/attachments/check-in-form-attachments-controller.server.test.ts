import { describe, expect, it } from "vitest";

import type { ResolvedSession } from "~/bounded-contexts/access/public/session";
import {
  CheckInFormAttachment,
  DiscardCheckInFormAttachmentFilesUseCase,
  DiscardUnrecordedCheckInFormAttachmentFileUseCase,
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
const ATTACHMENT_ID = "0b6e2c1a-4d3f-4a5b-8c7d-9e0f1a2b3c4d";
const ATTACHMENTS_ADDRESS =
  "http://localhost/api/client/check-in-forms/attachments";
const NEW_FILE = `client-1/check-in-forms/${ATTACHMENT_ID}.bin`;
const DROPPED_FILE: AttachmentReference = {
  storageKey: "client-1/check-in-forms/att-old.bin",
  keyId: "unit",
};
const ADDED: RecordCheckInFormAttachmentResult = {
  status: "added",
  attachment: {
    id: ATTACHMENT_ID,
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

type RecordCommand = Parameters<
  RecordCheckInFormAttachmentUseCase["execute"]
>[0];

class InMemoryRecords {
  readonly byId = new Map<string, CheckInFormAttachment>();
  lookupFailing: Error | null = null;

  readonly findById = async (id: string) => {
    if (this.lookupFailing) {
      throw this.lookupFailing;
    }

    return this.byId.get(id) ?? null;
  };

  write(command: RecordCommand): void {
    this.byId.set(
      command.file.id,
      CheckInFormAttachment.added({
        id: command.file.id,
        clientId: command.file.clientId,
        sendId: command.sendId,
        kind: command.file.kind,
        fileName: command.givenName,
        sizeBytes: command.file.sizeBytes,
        storedAt: new Date("2026-12-08T10:00:00.000Z"),
        reference: command.file.reference,
      }),
    );
  }
}

function createController(
  recording: (
    command: RecordCommand,
    records: InMemoryRecords,
  ) => Promise<RecordCheckInFormAttachmentResult>,
) {
  const store = new InMemoryAttachmentStore();
  const records = new InMemoryRecords();
  const unitOfWork = new CommittingUnitOfWork();
  const recorded: RecordCommand[] = [];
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
          checkInFormAttachmentsPort: records,
          attachmentIncidentsPort: { attachmentAccessRefused: () => undefined },
          clockPort: { now: () => new Date("2026-12-08T11:00:00.000Z") },
        }),
      recordCheckInFormAttachmentUseCase: {
        execute: (command: RecordCommand) => {
          recorded.push(command);

          return recording(command, records);
        },
      } as unknown as RecordCheckInFormAttachmentUseCase,
      discardCheckInFormAttachmentFilesUseCase:
        new DiscardCheckInFormAttachmentFilesUseCase({
          checkInFormAttachmentStorePort: store,
        }),
      discardUnrecordedCheckInFormAttachmentFileUseCase:
        new DiscardUnrecordedCheckInFormAttachmentFileUseCase({
          checkInFormAttachmentsPort: records,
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

  return {
    checkInFormAttachmentsController,
    store,
    records,
    recorded,
    unitOfWork,
  };
}

function addArgs(
  ids: { attachmentId?: string; sendId?: string; signal?: AbortSignal } = {},
) {
  const form = new FormData();
  form.set("attachmentId", ids.attachmentId ?? ATTACHMENT_ID);
  form.set("sendId", ids.sendId ?? SEND_ID);
  form.set("file", new File([new Uint8Array([37, 80, 68, 70])], "log.pdf"));

  return createRequestArgs({
    session: CLIENT_SESSION,
    request: new Request(ATTACHMENTS_ADDRESS, {
      method: "POST",
      body: form,
      signal: ids.signal,
    }),
  });
}

function removeArgs() {
  return createRequestArgs({
    session: CLIENT_SESSION,
    request: new Request(`${ATTACHMENTS_ADDRESS}/${ATTACHMENT_ID}`, {
      method: "DELETE",
    }),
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

  it("keeps the new file when the unit of work fails after its record was committed", async () => {
    // arrange
    const setup = createController(async (command, records) => {
      records.write(command);

      return ADDED;
    });
    setup.unitOfWork.failing = new Error("commit acknowledgement lost");

    // act
    const adding = setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    await expect(adding).rejects.toThrow("commit acknowledgement lost");
    expect(setup.store.files.has(NEW_FILE)).toBe(true);
  });

  it("keeps the new file for the clean-up when it cannot tell whether the record was committed", async () => {
    // arrange
    const setup = createController(async () => {
      setup.records.lookupFailing = new Error("database unreachable");

      return ADDED;
    });
    setup.unitOfWork.failing = new Error("commit failed");

    // act
    const adding = setup.checkInFormAttachmentsController.add(addArgs());

    // assert
    await expect(adding).rejects.toThrow("commit failed");
    expect(setup.store.files.has(NEW_FILE)).toBe(true);
  });

  it("deletes the stored file and records nothing when she stopped the upload meanwhile", async () => {
    // arrange
    const setup = createController(async () => ADDED);
    const stopped = new AbortController();
    stopped.abort();

    // act
    const response = await setup.checkInFormAttachmentsController.add(
      addArgs({ signal: stopped.signal }),
    );

    // assert
    expect(response.status).toBe(404);
    expect(setup.recorded).toEqual([]);
    expect([...setup.store.files]).toEqual([DROPPED_FILE.storageKey]);
  });

  it("stores and records under the lower-case spelling of the ids she sent", async () => {
    // arrange
    const setup = createController(async () => ADDED);

    // act
    await setup.checkInFormAttachmentsController.add(
      addArgs({
        attachmentId: ATTACHMENT_ID.toUpperCase(),
        sendId: SEND_ID.toUpperCase(),
      }),
    );

    // assert
    expect(
      setup.recorded.map((command) => [command.sendId, command.file.id]),
    ).toEqual([[SEND_ID, ATTACHMENT_ID]]);
    expect(setup.store.files.has(NEW_FILE)).toBe(true);
  });

  it("answers the recorded file again for an id she already added, storing nothing new", async () => {
    // arrange
    const setup = createController(async (command, records) => {
      records.write(command);

      return ADDED;
    });
    await setup.checkInFormAttachmentsController.add(addArgs());

    // act
    const response = await setup.checkInFormAttachmentsController.add(
      addArgs({ attachmentId: ATTACHMENT_ID.toUpperCase() }),
    );

    // assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      status: "added",
      attachment: {
        id: ATTACHMENT_ID,
        kind: "pdf",
        name: "log.pdf",
        sizeBytes: 4,
      },
    });
    expect(setup.recorded).toHaveLength(1);
  });

  it("refuses a missing request part as malformed", async () => {
    // arrange
    const setup = createController(async () => ADDED);
    const form = new FormData();
    form.set("sendId", SEND_ID);
    form.set("file", new File(["%PDF"], "log.pdf"));

    // act
    const response = await setup.checkInFormAttachmentsController.add(
      createRequestArgs({
        session: CLIENT_SESSION,
        request: new Request(ATTACHMENTS_ADDRESS, {
          method: "POST",
          body: form,
        }),
      }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(setup.recorded).toEqual([]);
  });
});

describe("CheckInFormAttachmentsController.remove", () => {
  it.each([
    ["a missing attachment", ATTACHMENT_ID],
    ["an address that is no attachment id", "not-an-id"],
  ])("answers %s with the one not-found answer", async (_case, id) => {
    // arrange
    const setup = createController(async () => ADDED);

    // act
    const response = await setup.checkInFormAttachmentsController.remove(
      removeArgs(),
      id,
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "not-found" });
  });
});
