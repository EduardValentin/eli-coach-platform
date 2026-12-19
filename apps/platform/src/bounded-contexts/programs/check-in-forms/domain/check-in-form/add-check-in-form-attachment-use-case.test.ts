import { describe, expect, it } from "vitest";

import { AddCheckInFormAttachmentUseCase } from "./add-check-in-form-attachment-use-case";
import type { AttachmentContents } from "./attachment-contents-port";
import {
  type AttachmentReference,
  CheckInFormAttachment,
} from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { SentForm } from "./form-turn";

const CLIENT_ID = "client-1";
const SEND_ID = "send-this";
const NOW = new Date("2026-12-14T10:00:00.000Z");
const A_DAY_AGO = new Date("2026-12-13T10:00:00.000Z");
const THIS_MORNING = new Date("2026-12-14T06:00:00.000Z");
const PREPARED_PHOTO = new Uint8Array([1, 2, 3]);
const MAX_BYTES = 10 * 1024 * 1024;

class HerSendsLock {
  readonly heldFor = new Set<string>();
}

class InMemorySentForms implements Pick<CheckInFormsPort, "listSentLocked"> {
  readonly sent: SentForm[] = [];

  constructor(private readonly herSendsLock: HerSendsLock) {}

  async listSentLocked(clientId: string): Promise<SentForm[]> {
    this.herSendsLock.heldFor.add(clientId);

    return this.sent;
  }
}

class InMemoryAttachments implements Pick<
  CheckInFormAttachmentsPort,
  "add" | "listUnsentOf" | "removeUnsent"
> {
  readonly records: CheckInFormAttachment[] = [];
  add: (attachment: CheckInFormAttachment) => Promise<void> = async (
    attachment,
  ) => {
    this.records.push(attachment);
  };

  constructor(private readonly herSendsLock: HerSendsLock) {}

  async listUnsentOf(clientId: string): Promise<CheckInFormAttachment[]> {
    if (!this.herSendsLock.heldFor.has(clientId)) {
      throw new Error("Her attachments were read without her lock.");
    }

    return this.records.filter(
      (record) => record.isOwnedBy(clientId) && !record.isSent(),
    );
  }

  async removeUnsent(attachmentId: string): Promise<"removed" | "missing"> {
    const index = this.records.findIndex(
      (record) => record.toSnapshot().id === attachmentId,
    );
    if (index === -1) {
      return "missing";
    }
    this.records.splice(index, 1);

    return "removed";
  }

  idsUnder(sendId: string): string[] {
    return this.records
      .filter((record) => record.wasAddedUnder(sendId))
      .map((record) => record.toSnapshot().id);
  }
}

class InMemoryAttachmentStore implements CheckInFormAttachmentStorePort {
  readonly files = new Map<string, Uint8Array>();
  failing: Error | null = null;
  deleteFailing: Error | null = null;

  async store(
    owner: { clientId: string; attachmentId: string },
    bytes: Uint8Array,
  ): Promise<AttachmentReference> {
    if (this.failing) {
      throw this.failing;
    }
    const storageKey = keyOf(owner.attachmentId);
    this.files.set(storageKey, bytes);

    return { storageKey, keyId: "unit" };
  }

  async open(reference: AttachmentReference): Promise<Uint8Array | null> {
    return this.files.get(reference.storageKey) ?? null;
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

  async run<T>(work: () => Promise<T>): Promise<T> {
    const done = await work();
    if (this.failing) {
      throw this.failing;
    }

    return done;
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

function keyOf(attachmentId: string): string {
  return `${CLIENT_ID}/check-in-forms/${attachmentId}.bin`;
}

function createAddAttachment(
  facts: {
    clientId?: string | null;
    coachingEnded?: boolean;
    hasProgram?: boolean;
    contents?: AttachmentContents;
  } = {},
) {
  const herSendsLock = new HerSendsLock();
  const sentForms = new InMemorySentForms(herSendsLock);
  const attachments = new InMemoryAttachments(herSendsLock);
  const store = new InMemoryAttachmentStore();
  const unitOfWork = new CommittingUnitOfWork();
  const contents = new CountingContents(
    facts.contents ?? {
      status: "accepted",
      kind: "image",
      bytes: PREPARED_PHOTO,
    },
  );
  let nextId = 0;

  return {
    sentForms,
    attachments,
    store,
    unitOfWork,
    contents,
    addCheckInFormAttachmentUseCase: new AddCheckInFormAttachmentUseCase({
      ownClientPort: {
        clientIdOf: async () =>
          facts.clientId === undefined ? CLIENT_ID : facts.clientId,
      },
      coachingEndedPort: { hasEnded: async () => facts.coachingEnded ?? false },
      publishedProgramPort: {
        findFor: async () =>
          (facts.hasProgram ?? true)
            ? { programId: "program-1", dayOne: A_DAY_AGO }
            : null,
      },
      checkInFormsPort: sentForms,
      checkInFormAttachmentsPort: attachments,
      checkInFormAttachmentStorePort: store,
      attachmentContentsPort: contents,
      checkInFormIdsPort: { generate: () => `att-${++nextId}` },
      clockPort: { now: () => NOW },
      unitOfWorkPort: unitOfWork,
    }),
  };
}

function adding(
  overrides: { sendId?: string; name?: string; bytes?: Uint8Array } = {},
) {
  return {
    authSubjectId: "subject-1",
    sendId: overrides.sendId ?? SEND_ID,
    file: {
      name: overrides.name ?? "page.jpg",
      bytes: overrides.bytes ?? new Uint8Array([9, 9, 9, 9]),
    },
  };
}

async function holding(
  setup: ReturnType<typeof createAddAttachment>,
  held: { id: string; sendId: string; storedAt: Date }[],
): Promise<void> {
  for (const { id, sendId, storedAt } of held) {
    const reference = { storageKey: keyOf(id), keyId: "unit" };
    setup.store.files.set(reference.storageKey, new Uint8Array([7]));
    setup.attachments.records.push(
      CheckInFormAttachment.added({
        id,
        clientId: CLIENT_ID,
        sendId,
        kind: "image",
        fileName: `${id}.jpg`,
        sizeBytes: 1,
        storedAt,
        reference,
      }),
    );
  }
}

function heldAt(
  count: number,
  under: { sendId: string; from: Date; prefix: string },
) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${under.prefix}-${index + 1}`,
    sendId: under.sendId,
    storedAt: new Date(under.from.getTime() + index * 60_000),
  }));
}

describe("AddCheckInFormAttachmentUseCase", () => {
  it("adds a photo under her send identity with the cleaned name and the stored size", async () => {
    // arrange
    const setup = createAddAttachment();

    // act
    const result = await setup.addCheckInFormAttachmentUseCase.execute(
      adding({ name: "DCIM/page 1.jpg" }),
    );

    // assert
    expect(result).toEqual({
      status: "added",
      attachment: {
        id: "att-1",
        kind: "image",
        name: "page 1.jpg",
        sizeBytes: 3,
      },
    });
    expect(
      setup.attachments.records.map((record) => record.toSnapshot()),
    ).toEqual([
      {
        id: "att-1",
        clientId: CLIENT_ID,
        sendId: SEND_ID,
        formId: null,
        position: null,
        kind: "image",
        fileName: "page 1.jpg",
        sizeBytes: 3,
        storedAt: NOW,
        reference: { storageKey: keyOf("att-1"), keyId: "unit" },
      },
    ]);
    expect(setup.store.files.get(keyOf("att-1"))).toEqual(PREPARED_PHOTO);
  });

  it("answers a signed-in person who is no client without reading the file", async () => {
    // arrange
    const setup = createAddAttachment({ clientId: null });

    // act
    const result =
      await setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    expect(result).toEqual({ status: "no-client" });
    expect(setup.contents.prepared).toEqual([]);
    expect(setup.store.files.size).toBe(0);
  });

  it("refuses a client whose coaching has ended, and one with no published program", async () => {
    // arrange
    const ended = createAddAttachment({ coachingEnded: true });
    const unpublished = createAddAttachment({ hasProgram: false });

    // act
    const endedResult =
      await ended.addCheckInFormAttachmentUseCase.execute(adding());
    const unpublishedResult =
      await unpublished.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    expect([endedResult, unpublishedResult]).toEqual([
      { status: "refused", refusal: "coaching-ended" },
      { status: "refused", refusal: "no-program" },
    ]);
    expect([ended.store.files.size, unpublished.store.files.size]).toEqual([
      0, 0,
    ]);
    expect([
      ended.attachments.records.length,
      unpublished.attachments.records.length,
    ]).toEqual([0, 0]);
  });

  it("refuses 10 MiB plus one byte as too large without reading it", async () => {
    // arrange
    const setup = createAddAttachment();

    // act
    const result = await setup.addCheckInFormAttachmentUseCase.execute(
      adding({ bytes: new Uint8Array(MAX_BYTES + 1) }),
    );

    // assert
    expect(result).toEqual({ status: "refused", refusal: "too-large" });
    expect(setup.contents.prepared).toEqual([]);
    expect(setup.store.files.size).toBe(0);
  });

  it("adds a file of exactly 10 MiB", async () => {
    // arrange
    const setup = createAddAttachment();

    // act
    const result = await setup.addCheckInFormAttachmentUseCase.execute(
      adding({ bytes: new Uint8Array(MAX_BYTES) }),
    );

    // assert
    expect(result.status).toBe("added");
  });

  it("passes on the contents port's refusal and stores nothing", async () => {
    // arrange
    const wrongKind = createAddAttachment({
      contents: { status: "refused", refusal: "wrong-kind" },
    });
    const unreadable = createAddAttachment({
      contents: { status: "refused", refusal: "unreadable" },
    });

    // act
    const wrongKindResult =
      await wrongKind.addCheckInFormAttachmentUseCase.execute(adding());
    const unreadableResult =
      await unreadable.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    expect([wrongKindResult, unreadableResult]).toEqual([
      { status: "refused", refusal: "wrong-kind" },
      { status: "refused", refusal: "unreadable" },
    ]);
    expect([wrongKind.store.files.size, unreadable.store.files.size]).toEqual([
      0, 0,
    ]);
    expect([
      wrongKind.attachments.records.length,
      unreadable.attachments.records.length,
    ]).toEqual([0, 0]);
  });

  it("stores a PDF as the contents port prepared it, under the PDF kind", async () => {
    // arrange
    const pdf = new TextEncoder().encode("%PDF-1.7 log pages");
    const setup = createAddAttachment({
      contents: { status: "accepted", kind: "pdf", bytes: pdf },
    });

    // act
    const result = await setup.addCheckInFormAttachmentUseCase.execute(
      adding({ name: "log.pdf", bytes: pdf }),
    );

    // assert
    expect(result).toEqual({
      status: "added",
      attachment: {
        id: "att-1",
        kind: "pdf",
        name: "log.pdf",
        sizeBytes: pdf.byteLength,
      },
    });
    expect(setup.store.files.get(keyOf("att-1"))).toEqual(pdf);
  });

  it("refuses a send identity whose form is stored", async () => {
    // arrange
    const setup = createAddAttachment();
    setup.sentForms.sent.push({
      sendId: SEND_ID,
      weeklyCallId: null,
      planWeek: 1,
    });

    // act
    const result =
      await setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    expect(result).toEqual({ status: "refused", refusal: "already-sent" });
    expect(setup.store.files.size).toBe(0);
    expect(setup.attachments.records).toEqual([]);
  });

  it("refuses an eleventh file under one send identity", async () => {
    // arrange
    const setup = createAddAttachment();
    await holding(
      setup,
      heldAt(10, { sendId: SEND_ID, from: THIS_MORNING, prefix: "held" }),
    );

    // act
    const result =
      await setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    expect(result).toEqual({ status: "refused", refusal: "too-many" });
    expect(setup.attachments.records).toHaveLength(10);
    expect(setup.store.files.size).toBe(10);
  });

  it("does not count her files that are gone after 24 hours", async () => {
    // arrange
    const setup = createAddAttachment();
    const expired = new Date(NOW.getTime() - 24 * 60 * 60 * 1000 - 10 * 60_000);
    await holding(
      setup,
      heldAt(10, { sendId: SEND_ID, from: expired, prefix: "expired" }),
    );

    // act
    const result =
      await setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    expect(result.status).toBe("added");
    expect(setup.attachments.idsUnder(SEND_ID)).toHaveLength(11);
  });

  it("drops her oldest unsent files of other send identities at 30, never this identity's", async () => {
    // arrange
    const setup = createAddAttachment();
    const thisIdentity = heldAt(5, {
      sendId: SEND_ID,
      from: THIS_MORNING,
      prefix: "this",
    });
    const firstOther = heldAt(15, {
      sendId: "send-first",
      from: new Date("2026-12-14T07:00:00.000Z"),
      prefix: "first",
    });
    const secondOther = heldAt(10, {
      sendId: "send-second",
      from: new Date("2026-12-14T08:00:00.000Z"),
      prefix: "second",
    });
    await holding(setup, [...thisIdentity, ...firstOther, ...secondOther]);

    // act
    const result =
      await setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    expect(result.status).toBe("added");
    expect(setup.attachments.records).toHaveLength(30);
    expect(setup.attachments.idsUnder(SEND_ID)).toEqual([
      "this-1",
      "this-2",
      "this-3",
      "this-4",
      "this-5",
      "att-1",
    ]);
    expect(setup.attachments.idsUnder("send-first")).toHaveLength(14);
    expect(setup.attachments.idsUnder("send-first")).not.toContain("first-1");
    expect(setup.store.files.has(keyOf("first-1"))).toBe(false);
    expect(setup.store.files.has(keyOf("att-1"))).toBe(true);
    expect(setup.store.files.size).toBe(30);
  });

  it("keeps the dropped file's bytes when the new record cannot be written", async () => {
    // arrange
    const setup = createAddAttachment();
    await holding(setup, [
      ...heldAt(20, {
        sendId: "send-other",
        from: THIS_MORNING,
        prefix: "other",
      }),
      ...heldAt(10, {
        sendId: SEND_ID,
        from: new Date("2026-12-14T08:00:00.000Z"),
        prefix: "this",
      }),
    ]);
    setup.attachments.add = () => Promise.reject(new Error("down"));

    // act
    const adding30th = setup.addCheckInFormAttachmentUseCase.execute(
      adding({ sendId: "send-third" }),
    );

    // assert
    await expect(adding30th).rejects.toThrow("down");
    expect(setup.store.files.has(keyOf("other-1"))).toBe(true);
    expect(setup.store.files.has(keyOf("att-1"))).toBe(false);
  });

  it("adds the file when a dropped file's bytes cannot be deleted", async () => {
    // arrange
    const setup = createAddAttachment();
    await holding(setup, [
      ...heldAt(20, {
        sendId: "send-other",
        from: THIS_MORNING,
        prefix: "other",
      }),
      ...heldAt(10, {
        sendId: SEND_ID,
        from: new Date("2026-12-14T08:00:00.000Z"),
        prefix: "this",
      }),
    ]);
    setup.store.deleteFailing = new Error("disk busy");

    // act
    const result = await setup.addCheckInFormAttachmentUseCase.execute(
      adding({ sendId: "send-third" }),
    );

    // assert
    expect(result.status).toBe("added");
    expect(setup.attachments.idsUnder("send-third")).toEqual(["att-1"]);
    expect(setup.attachments.idsUnder("send-other")).not.toContain("other-1");
    expect(setup.store.files.has(keyOf("att-1"))).toBe(true);
  });

  it("deletes the new file and keeps the dropped file's bytes when the unit of work does not commit", async () => {
    // arrange
    const setup = createAddAttachment();
    await holding(setup, [
      ...heldAt(20, {
        sendId: "send-other",
        from: THIS_MORNING,
        prefix: "other",
      }),
      ...heldAt(10, {
        sendId: SEND_ID,
        from: new Date("2026-12-14T08:00:00.000Z"),
        prefix: "this",
      }),
    ]);
    setup.unitOfWork.failing = new Error("commit failed");

    // act
    const result = setup.addCheckInFormAttachmentUseCase.execute(
      adding({ sendId: "send-third" }),
    );

    // assert
    await expect(result).rejects.toThrow("commit failed");
    expect(setup.store.files.has(keyOf("att-1"))).toBe(false);
    expect(setup.store.files.has(keyOf("other-1"))).toBe(true);
  });

  it("answers with the record's failure when the new file cannot be deleted either", async () => {
    // arrange
    const setup = createAddAttachment();
    setup.attachments.add = () => Promise.reject(new Error("down"));
    setup.store.deleteFailing = new Error("disk gone");

    // act
    const result = setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    await expect(result).rejects.toThrow("down");
  });

  it("leaves no file when the record cannot be written", async () => {
    // arrange
    const setup = createAddAttachment();
    setup.attachments.add = () => Promise.reject(new Error("down"));

    // act
    const result = setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    await expect(result).rejects.toThrow("down");
    expect(setup.store.files.size).toBe(0);
  });

  it("leaves no record when the file cannot be stored", async () => {
    // arrange
    const setup = createAddAttachment();
    setup.store.failing = new Error("disk full");

    // act
    const result = setup.addCheckInFormAttachmentUseCase.execute(adding());

    // assert
    await expect(result).rejects.toThrow("disk full");
    expect(setup.attachments.records).toEqual([]);
  });
});
