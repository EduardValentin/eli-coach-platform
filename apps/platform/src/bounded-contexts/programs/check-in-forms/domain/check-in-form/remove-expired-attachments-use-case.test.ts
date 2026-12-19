import { describe, expect, it } from "vitest";

import { CheckInFormAttachment } from "./check-in-form-attachment";
import { RemoveExpiredAttachmentsUseCase } from "./remove-expired-attachments-use-case";

const NOW = new Date("2026-12-08T10:00:00.000Z");

type Stored = { id: string; storedAt: string; sent?: boolean };

function attachmentOf(stored: Stored): CheckInFormAttachment {
  return CheckInFormAttachment.reconstitute({
    id: stored.id,
    clientId: "client-her",
    sendId: "send-1",
    formId: stored.sent ? "form-1" : null,
    position: stored.sent ? 0 : null,
    kind: "image",
    fileName: "page.jpg",
    sizeBytes: 3,
    storedAt: new Date(stored.storedAt),
    reference: { storageKey: storageKeyOf(stored.id), keyId: "unit" },
  });
}

function storageKeyOf(id: string): string {
  return `client-her/check-in-forms/${id}.bin`;
}

function createCleanUp(
  stored: readonly Stored[],
  options: {
    failingRemovals?: readonly string[];
    failingDeletes?: readonly string[];
    tiedOnceListed?: readonly string[];
  } = {},
) {
  const records = new Map(stored.map((item) => [item.id, attachmentOf(item)]));
  const files = new Set(stored.map((item) => storageKeyOf(item.id)));
  const deletions: string[] = [];
  const tie = (id: string) => {
    const snapshot = records.get(id)?.toSnapshot();
    if (snapshot) {
      records.set(
        id,
        CheckInFormAttachment.reconstitute({
          ...snapshot,
          formId: "form-1",
          position: 0,
        }),
      );
    }
  };

  return {
    records,
    files,
    deletions,
    removeExpiredAttachmentsUseCase: new RemoveExpiredAttachmentsUseCase({
      checkInFormAttachmentsPort: {
        listUnsentStoredUntil: async (moment) => {
          const listed = [...records.values()].filter(
            (record) =>
              !record.isSent() &&
              record.toSnapshot().storedAt.getTime() <= moment.getTime(),
          );
          await Promise.resolve();
          options.tiedOnceListed?.forEach(tie);

          return listed;
        },
        removeUnsent: async (id) => {
          if (options.failingRemovals?.includes(id)) {
            throw new Error(`database busy for ${id}`);
          }
          await Promise.resolve();
          if (!records.get(id) || records.get(id)?.isSent()) {
            return "missing";
          }
          records.delete(id);

          return "removed";
        },
      },
      checkInFormAttachmentStorePort: {
        delete: async ({ storageKey }) => {
          if (
            options.failingDeletes?.some(
              (id) => storageKeyOf(id) === storageKey,
            )
          ) {
            throw new Error(`disk busy for ${storageKey}`);
          }
          deletions.push(storageKey);
          files.delete(storageKey);
        },
      },
      clockPort: { now: () => NOW },
    }),
  };
}

describe("RemoveExpiredAttachmentsUseCase", () => {
  it("removes the bytes and record of every unsent attachment added a day ago or earlier", async () => {
    // arrange
    const setup = createCleanUp([
      { id: "a-day-old", storedAt: "2026-12-07T10:00:00.000Z" },
      { id: "missed-while-stopped", storedAt: "2026-12-05T09:00:00.000Z" },
      { id: "just-under-a-day", storedAt: "2026-12-07T10:00:00.001Z" },
      { id: "sent-long-ago", storedAt: "2026-11-01T10:00:00.000Z", sent: true },
    ]);

    // act
    await setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    expect([...setup.records.keys()]).toEqual([
      "just-under-a-day",
      "sent-long-ago",
    ]);
    expect([...setup.files]).toEqual([
      storageKeyOf("just-under-a-day"),
      storageKeyOf("sent-long-ago"),
    ]);
  });

  it("goes on past an attachment it cannot remove, then fails with the first failure", async () => {
    // arrange
    const setup = createCleanUp(
      [
        { id: "att-1", storedAt: "2026-12-01T10:00:00.000Z" },
        { id: "att-2", storedAt: "2026-12-02T10:00:00.000Z" },
        { id: "att-3", storedAt: "2026-12-03T10:00:00.000Z" },
      ],
      { failingRemovals: ["att-1"], failingDeletes: ["att-2"] },
    );

    // act
    const cleaningUp = setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    await expect(cleaningUp).rejects.toThrow("database busy for att-1");
    expect([...setup.records.keys()]).toEqual(["att-1"]);
    expect([...setup.files]).toEqual([
      storageKeyOf("att-1"),
      storageKeyOf("att-2"),
    ]);
  });

  it("keeps the bytes of an attachment a send tied after it was listed", async () => {
    // arrange
    const setup = createCleanUp(
      [
        { id: "tied-meanwhile", storedAt: "2026-12-07T09:00:00.000Z" },
        { id: "left-unsent", storedAt: "2026-12-07T09:00:00.000Z" },
      ],
      { tiedOnceListed: ["tied-meanwhile"] },
    );

    // act
    await setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    expect([...setup.records.keys()]).toEqual(["tied-meanwhile"]);
    expect([...setup.files]).toEqual([storageKeyOf("tied-meanwhile")]);
  });

  it("removes each expired attachment once when two runs overlap, and neither fails", async () => {
    // arrange
    const setup = createCleanUp([
      { id: "att-1", storedAt: "2026-12-06T10:00:00.000Z" },
      { id: "att-2", storedAt: "2026-12-07T08:00:00.000Z" },
    ]);

    // act
    const runs = Promise.all([
      setup.removeExpiredAttachmentsUseCase.execute(),
      setup.removeExpiredAttachmentsUseCase.execute(),
    ]);

    // assert
    await expect(runs).resolves.toEqual([undefined, undefined]);
    expect(setup.records.size).toBe(0);
    expect([...setup.deletions].sort()).toEqual([
      storageKeyOf("att-1"),
      storageKeyOf("att-2"),
    ]);
  });
});
