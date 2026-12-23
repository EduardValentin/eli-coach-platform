import { describe, expect, it } from "vitest";

import type { AttachmentContents } from "./attachment-contents-port";
import {
  type AttachmentReference,
  CheckInFormAttachment,
} from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import { StoreCheckInFormAttachmentFileUseCase } from "./store-check-in-form-attachment-file-use-case";

const CLIENT_ID = "client-1";
const SEND_ID = "send-1";
const NOW = new Date("2026-12-08T10:00:00.000Z");
const PREPARED_PHOTO = new Uint8Array([1, 2, 3]);
const MAX_BYTES = 10 * 1024 * 1024;

class InMemoryAttachmentStore implements Pick<
  CheckInFormAttachmentStorePort,
  "store"
> {
  readonly files = new Map<string, Uint8Array>();
  failing: Error | null = null;

  async store(
    owner: { clientId: string; attachmentId: string },
    bytes: Uint8Array,
  ): Promise<AttachmentReference> {
    if (this.failing) {
      throw this.failing;
    }
    const storageKey = `${owner.clientId}/check-in-forms/${owner.attachmentId}.bin`;
    this.files.set(storageKey, bytes);

    return { storageKey, keyId: "unit" };
  }
}

class CountingContents {
  readonly prepared: Uint8Array[] = [];

  constructor(private readonly answer: AttachmentContents) {}

  async prepare(bytes: Uint8Array): Promise<AttachmentContents> {
    this.prepared.push(bytes);

    return this.answer;
  }
}

function earlierAdd(
  facts: { clientId?: string; sendId?: string; formId?: string } = {},
): CheckInFormAttachment {
  return CheckInFormAttachment.reconstitute({
    id: "att-1",
    clientId: facts.clientId ?? CLIENT_ID,
    sendId: facts.sendId ?? SEND_ID,
    formId: facts.formId ?? null,
    position: facts.formId ? 0 : null,
    kind: "pdf",
    fileName: "log.pdf",
    sizeBytes: 3,
    storedAt: new Date("2026-12-08T09:00:00.000Z"),
    reference: {
      storageKey: "client-1/check-in-forms/att-1.bin",
      keyId: "unit",
    },
    unfinishedFormChangedAt: null,
  });
}

function createStoreFile(
  facts: {
    clientId?: string | null;
    contents?: AttachmentContents;
    earlier?: CheckInFormAttachment;
  } = {},
) {
  const store = new InMemoryAttachmentStore();
  const incidents: { requesterRole: string; attachmentId: string }[] = [];
  const contents = new CountingContents(
    facts.contents ?? {
      status: "accepted",
      kind: "image",
      bytes: PREPARED_PHOTO,
    },
  );

  return {
    store,
    contents,
    incidents,
    storeCheckInFormAttachmentFileUseCase:
      new StoreCheckInFormAttachmentFileUseCase({
        ownClientPort: {
          clientIdOf: async () =>
            facts.clientId === undefined ? CLIENT_ID : facts.clientId,
        },
        attachmentContentsPort: contents,
        checkInFormAttachmentStorePort: store,
        checkInFormAttachmentsPort: {
          findById: async () => facts.earlier ?? null,
        },
        attachmentIncidentsPort: {
          attachmentAccessRefused: (incident) => incidents.push(incident),
        },
        clockPort: { now: () => NOW },
      }),
  };
}

function storing(bytes = new Uint8Array([9, 9, 9, 9])) {
  return {
    authSubjectId: "subject-1",
    attachmentId: "att-1",
    sendId: SEND_ID,
    bytes,
  };
}

describe("StoreCheckInFormAttachmentFileUseCase", () => {
  it("stores the prepared photo under her client and the attachment id her browser made", async () => {
    // arrange
    const setup = createStoreFile();

    // act
    const result =
      await setup.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    const reference = {
      storageKey: `${CLIENT_ID}/check-in-forms/att-1.bin`,
      keyId: "unit",
    };
    expect(result).toEqual({
      status: "stored",
      file: {
        clientId: CLIENT_ID,
        id: "att-1",
        kind: "image",
        sizeBytes: 3,
        reference,
      },
    });
    expect(setup.store.files.get(reference.storageKey)).toEqual(PREPARED_PHOTO);
  });

  it("stores a PDF as the contents port prepared it, under the PDF kind", async () => {
    // arrange
    const pdf = new TextEncoder().encode("%PDF-1.7 log pages");
    const setup = createStoreFile({
      contents: { status: "accepted", kind: "pdf", bytes: pdf },
    });

    // act
    const result = await setup.storeCheckInFormAttachmentFileUseCase.execute(
      storing(pdf),
    );

    // assert
    expect(result).toEqual({
      status: "stored",
      file: expect.objectContaining({ kind: "pdf", sizeBytes: pdf.byteLength }),
    });
    expect([...setup.store.files.values()]).toEqual([pdf]);
  });

  it("answers a signed-in person who is no client without reading the file", async () => {
    // arrange
    const setup = createStoreFile({ clientId: null });

    // act
    const result =
      await setup.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    expect(result).toEqual({ status: "no-client" });
    expect(setup.contents.prepared).toEqual([]);
    expect(setup.store.files.size).toBe(0);
  });

  it("refuses 10 MiB plus one byte as too large without reading it", async () => {
    // arrange
    const setup = createStoreFile();

    // act
    const result = await setup.storeCheckInFormAttachmentFileUseCase.execute(
      storing(new Uint8Array(MAX_BYTES + 1)),
    );

    // assert
    expect(result).toEqual({ status: "refused", refusal: "too-large" });
    expect(setup.contents.prepared).toEqual([]);
    expect(setup.store.files.size).toBe(0);
  });

  it("stores a file of exactly 10 MiB", async () => {
    // arrange
    const setup = createStoreFile();

    // act
    const result = await setup.storeCheckInFormAttachmentFileUseCase.execute(
      storing(new Uint8Array(MAX_BYTES)),
    );

    // assert
    expect(result.status).toBe("stored");
  });

  it("passes on the contents port's refusal and stores nothing", async () => {
    // arrange
    const wrongKind = createStoreFile({
      contents: { status: "refused", refusal: "wrong-kind" },
    });
    const unreadable = createStoreFile({
      contents: { status: "refused", refusal: "unreadable" },
    });

    // act
    const wrongKindResult =
      await wrongKind.storeCheckInFormAttachmentFileUseCase.execute(storing());
    const unreadableResult =
      await unreadable.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    expect([wrongKindResult, unreadableResult]).toEqual([
      { status: "refused", refusal: "wrong-kind" },
      { status: "refused", refusal: "unreadable" },
    ]);
    expect([wrongKind.store.files.size, unreadable.store.files.size]).toEqual([
      0, 0,
    ]);
  });

  it("passes on a store that fails", async () => {
    // arrange
    const setup = createStoreFile();
    setup.store.failing = new Error("disk full");

    // act
    const result =
      setup.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    await expect(result).rejects.toThrow("disk full");
  });

  it("answers the file it recorded when she adds the same id again under the same send identity, storing nothing", async () => {
    // arrange
    const setup = createStoreFile({ earlier: earlierAdd() });

    // act
    const result =
      await setup.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    expect(result).toEqual({
      status: "already-added",
      attachment: { id: "att-1", kind: "pdf", name: "log.pdf", sizeBytes: 3 },
    });
    expect(setup.contents.prepared).toEqual([]);
    expect(setup.store.files.size).toBe(0);
  });

  it("refuses an id already tied to her sent form as already sent", async () => {
    // arrange
    const setup = createStoreFile({
      earlier: earlierAdd({ formId: "form-1" }),
    });

    // act
    const result =
      await setup.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    expect(result).toEqual({ status: "refused", refusal: "already-sent" });
    expect(setup.store.files.size).toBe(0);
  });

  it("answers not found for someone else's id, storing nothing, and records a refused access by role and id", async () => {
    // arrange
    const setup = createStoreFile({
      earlier: earlierAdd({ clientId: "client-2" }),
    });

    // act
    const result =
      await setup.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.contents.prepared).toEqual([]);
    expect(setup.store.files.size).toBe(0);
    expect(setup.incidents).toEqual([
      { requesterRole: "CLIENT", attachmentId: "att-1" },
    ]);
  });

  it("answers not found for an id another of her send identities added, storing nothing and recording no incident", async () => {
    // arrange
    const setup = createStoreFile({
      earlier: earlierAdd({ sendId: "send-2" }),
    });

    // act
    const result =
      await setup.storeCheckInFormAttachmentFileUseCase.execute(storing());

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.contents.prepared).toEqual([]);
    expect(setup.store.files.size).toBe(0);
    expect(setup.incidents).toEqual([]);
  });
});
