import { describe, expect, it } from "vitest";

import { CheckInFormAttachment } from "./check-in-form-attachment";
import { RemoveExpiredAttachmentsUseCase } from "./remove-expired-attachments-use-case";

const NOW = new Date("2026-12-08T10:00:00.000Z");

type Stored = {
  id: string;
  storedAt: string;
  sent?: boolean;
  unfinishedFormChangedAt?: string;
};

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
    unfinishedFormChangedAt: stored.unfinishedFormChangedAt
      ? new Date(stored.unfinishedFormChangedAt)
      : null,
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
    unfinishedFormsRemovalFails?: true;
    tiedOnceListed?: readonly string[];
    unrecordedFiles?: readonly { storageKey: string; storedAt: string }[];
  } = {},
) {
  const records = new Map(stored.map((item) => [item.id, attachmentOf(item)]));
  const files = new Set([
    ...stored.map((item) => storageKeyOf(item.id)),
    ...(options.unrecordedFiles ?? []).map((file) => file.storageKey),
  ]);
  const fileStoredAt = new Map([
    ...stored.map((item): [string, Date] => [
      storageKeyOf(item.id),
      new Date(item.storedAt),
    ]),
    ...(options.unrecordedFiles ?? []).map((file): [string, Date] => [
      file.storageKey,
      new Date(file.storedAt),
    ]),
  ]);
  const deletions: string[] = [];
  const steps: string[] = [];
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
    steps,
    removeExpiredAttachmentsUseCase: new RemoveExpiredAttachmentsUseCase({
      checkInFormAttachmentsPort: {
        findById: async (id) => records.get(id) ?? null,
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
          steps.push(`removed file ${id}`);

          return "removed";
        },
      },
      checkInFormAttachmentStorePort: {
        listStoredBefore: async (moment) =>
          [...files]
            .filter((storageKey) => fileStoredAt.get(storageKey)! < moment)
            .map((storageKey) => ({
              attachmentId: /\/([^/]+)\.bin$/.exec(storageKey)![1],
              reference: { storageKey, keyId: "unit" },
            })),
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
      unfinishedCheckInFormsPort: {
        removeChangedUntil: async (moment) => {
          if (options.unfinishedFormsRemovalFails) {
            throw new Error("database busy for unfinished forms");
          }
          steps.push(`removed unfinished forms until ${moment.toISOString()}`);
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

  it("keeps a file older than 24 hours while its unfinished form changed less than 30 days ago", async () => {
    // arrange
    const setup = createCleanUp([
      {
        id: "kept-with-her-form",
        storedAt: "2026-12-01T10:00:00.000Z",
        unfinishedFormChangedAt: "2026-12-08T08:00:00.000Z",
      },
      {
        id: "form-gone",
        storedAt: "2026-11-01T10:00:00.000Z",
        unfinishedFormChangedAt: "2026-11-08T10:00:00.000Z",
      },
    ]);

    // act
    await setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    expect([...setup.records.keys()]).toEqual(["kept-with-her-form"]);
    expect([...setup.files]).toEqual([storageKeyOf("kept-with-her-form")]);
  });

  it("removes the record and bytes of a file whose unfinished form changed exactly 30 days ago, and keeps one changed a millisecond later", async () => {
    // arrange
    const setup = createCleanUp([
      {
        id: "thirty-days",
        storedAt: "2026-11-08T09:00:00.000Z",
        unfinishedFormChangedAt: "2026-11-08T10:00:00.000Z",
      },
      {
        id: "a-millisecond-short",
        storedAt: "2026-11-08T09:00:00.000Z",
        unfinishedFormChangedAt: "2026-11-08T10:00:00.001Z",
      },
    ]);

    // act
    await setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    expect([...setup.records.keys()]).toEqual(["a-millisecond-short"]);
    expect([...setup.files]).toEqual([storageKeyOf("a-millisecond-short")]);
  });

  it("removes the unfinished forms last changed 30 days ago or earlier after the files", async () => {
    // arrange
    const setup = createCleanUp([
      { id: "a-day-old", storedAt: "2026-12-07T10:00:00.000Z" },
    ]);

    // act
    await setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    expect(setup.steps).toEqual([
      "removed file a-day-old",
      "removed unfinished forms until 2026-11-08T10:00:00.000Z",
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
    expect(setup.files.size).toBe(0);
    expect([...new Set(setup.deletions)].sort()).toEqual([
      storageKeyOf("att-1"),
      storageKeyOf("att-2"),
    ]);
  });

  it("deletes a file no record names once it is 25 hours old, and keeps every file a record names", async () => {
    // arrange
    const setup = createCleanUp(
      [
        {
          id: "sent-long-ago",
          storedAt: "2026-11-01T10:00:00.000Z",
          sent: true,
        },
        { id: "unsent-today", storedAt: "2026-12-08T09:00:00.000Z" },
      ],
      {
        unrecordedFiles: [
          {
            storageKey: storageKeyOf("left-by-a-crash"),
            storedAt: "2026-12-07T08:59:59.999Z",
          },
          {
            storageKey: storageKeyOf("still-being-added"),
            storedAt: "2026-12-07T09:00:00.000Z",
          },
        ],
      },
    );

    // act
    await setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    expect([...setup.files].sort()).toEqual([
      storageKeyOf("sent-long-ago"),
      storageKeyOf("still-being-added"),
      storageKeyOf("unsent-today"),
    ]);
    expect([...setup.records.keys()]).toEqual([
      "sent-long-ago",
      "unsent-today",
    ]);
  });

  it("deletes an old file whose id names a record stored under another key", async () => {
    // arrange
    const elsewhere = "client-other/check-in-forms/sent-long-ago.bin";
    const setup = createCleanUp(
      [
        {
          id: "sent-long-ago",
          storedAt: "2026-11-01T10:00:00.000Z",
          sent: true,
        },
      ],
      {
        unrecordedFiles: [
          { storageKey: elsewhere, storedAt: "2026-11-01T10:00:00.000Z" },
        ],
      },
    );

    // act
    await setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    expect([...setup.files]).toEqual([storageKeyOf("sent-long-ago")]);
  });

  it("goes on past a file no record names that it cannot delete, then fails with that failure", async () => {
    // arrange
    const setup = createCleanUp([], {
      unrecordedFiles: [
        {
          storageKey: storageKeyOf("stuck"),
          storedAt: "2026-12-01T10:00:00.000Z",
        },
        {
          storageKey: storageKeyOf("loose"),
          storedAt: "2026-12-01T10:00:00.000Z",
        },
      ],
      failingDeletes: ["stuck"],
    });

    // act
    const cleaningUp = setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    await expect(cleaningUp).rejects.toThrow(
      `disk busy for ${storageKeyOf("stuck")}`,
    );
    expect([...setup.files]).toEqual([storageKeyOf("stuck")]);
  });

  it("fails with the failure to remove unfinished forms after removing the expired files", async () => {
    // arrange
    const setup = createCleanUp(
      [{ id: "a-day-old", storedAt: "2026-12-07T10:00:00.000Z" }],
      { unfinishedFormsRemovalFails: true },
    );

    // act
    const cleaningUp = setup.removeExpiredAttachmentsUseCase.execute();

    // assert
    await expect(cleaningUp).rejects.toThrow(
      "database busy for unfinished forms",
    );
    expect(setup.steps).toEqual(["removed file a-day-old"]);
    expect([...setup.files]).toEqual([]);
  });
});
