import { describe, expect, it } from "vitest";

import type { AttachmentReference } from "./check-in-form-attachment";
import { DiscardCheckInFormAttachmentFilesUseCase } from "./discard-check-in-form-attachment-files-use-case";

function referenceOf(id: string): AttachmentReference {
  return { storageKey: `client-1/check-in-forms/${id}.bin`, keyId: "unit" };
}

function createDiscard(failingFor: readonly string[] = []) {
  const files = new Set(
    ["att-1", "att-2", "att-3"]
      .map(referenceOf)
      .map(({ storageKey }) => storageKey),
  );

  return {
    files,
    discardCheckInFormAttachmentFilesUseCase:
      new DiscardCheckInFormAttachmentFilesUseCase({
        checkInFormAttachmentStorePort: {
          delete: async ({ storageKey }) => {
            if (failingFor.includes(storageKey)) {
              throw new Error("disk busy");
            }
            files.delete(storageKey);
          },
        },
      }),
  };
}

describe("DiscardCheckInFormAttachmentFilesUseCase", () => {
  it("deletes every file it is given", async () => {
    // arrange
    const setup = createDiscard();

    // act
    await setup.discardCheckInFormAttachmentFilesUseCase.execute([
      referenceOf("att-1"),
      referenceOf("att-3"),
    ]);

    // assert
    expect([...setup.files]).toEqual([referenceOf("att-2").storageKey]);
  });

  it("goes on past a file it cannot delete and does not fail", async () => {
    // arrange
    const setup = createDiscard([referenceOf("att-1").storageKey]);

    // act
    const discarding = setup.discardCheckInFormAttachmentFilesUseCase.execute([
      referenceOf("att-1"),
      referenceOf("att-2"),
    ]);

    // assert
    await expect(discarding).resolves.toBeUndefined();
    expect([...setup.files]).toEqual([
      referenceOf("att-1").storageKey,
      referenceOf("att-3").storageKey,
    ]);
  });
});
