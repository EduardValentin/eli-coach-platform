import { describe, expect, it } from "vitest";

import {
  type AttachmentReference,
  CheckInFormAttachment,
} from "./check-in-form-attachment";
import { DiscardUnrecordedCheckInFormAttachmentFileUseCase } from "./discard-unrecorded-check-in-form-attachment-file-use-case";

const REFERENCE: AttachmentReference = {
  storageKey: "client-1/check-in-forms/att-1.bin",
  keyId: "unit",
};

function recordAt(reference: AttachmentReference): CheckInFormAttachment {
  return CheckInFormAttachment.added({
    id: "att-1",
    clientId: "client-1",
    sendId: "send-1",
    kind: "pdf",
    fileName: "log.pdf",
    sizeBytes: 3,
    storedAt: new Date("2026-12-08T10:00:00.000Z"),
    reference,
  });
}

function createDiscard(lookUp: () => Promise<CheckInFormAttachment | null>) {
  const files = new Set([REFERENCE.storageKey]);

  return {
    files,
    discardUnrecordedCheckInFormAttachmentFileUseCase:
      new DiscardUnrecordedCheckInFormAttachmentFileUseCase({
        checkInFormAttachmentsPort: { findById: lookUp },
        checkInFormAttachmentStorePort: {
          delete: async ({ storageKey }) => {
            files.delete(storageKey);
          },
        },
      }),
  };
}

describe("DiscardUnrecordedCheckInFormAttachmentFileUseCase", () => {
  it("deletes the file when no record names it", async () => {
    // arrange
    const setup = createDiscard(async () => null);

    // act
    await setup.discardUnrecordedCheckInFormAttachmentFileUseCase.execute({
      id: "att-1",
      reference: REFERENCE,
    });

    // assert
    expect(setup.files.size).toBe(0);
  });

  it("keeps the file when its record was committed after all", async () => {
    // arrange
    const setup = createDiscard(async () => recordAt(REFERENCE));

    // act
    await setup.discardUnrecordedCheckInFormAttachmentFileUseCase.execute({
      id: "att-1",
      reference: REFERENCE,
    });

    // assert
    expect([...setup.files]).toEqual([REFERENCE.storageKey]);
  });

  it("deletes the file when the record under its id names another file", async () => {
    // arrange
    const setup = createDiscard(async () =>
      recordAt({
        storageKey: "client-2/check-in-forms/att-1.bin",
        keyId: "unit",
      }),
    );

    // act
    await setup.discardUnrecordedCheckInFormAttachmentFileUseCase.execute({
      id: "att-1",
      reference: REFERENCE,
    });

    // assert
    expect(setup.files.size).toBe(0);
  });

  it("keeps the file for the clean-up when it cannot tell, and does not fail", async () => {
    // arrange
    const setup = createDiscard(() =>
      Promise.reject(new Error("database unreachable")),
    );

    // act
    const discarding =
      setup.discardUnrecordedCheckInFormAttachmentFileUseCase.execute({
        id: "att-1",
        reference: REFERENCE,
      });

    // assert
    await expect(discarding).resolves.toBeUndefined();
    expect([...setup.files]).toEqual([REFERENCE.storageKey]);
  });
});
