import { describe, expect, it } from "vitest";

import { CheckInFormAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { SentForm } from "./form-turn";
import { RecordCheckInFormAttachmentUseCase } from "./record-check-in-form-attachment-use-case";
import type { StoredAttachmentFile } from "./store-check-in-form-attachment-file-use-case";
import {
  EMPTY_CHECK_IN_FORM_DRAFT,
  UnfinishedCheckInForm,
} from "./unfinished-check-in-form";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";

const CLIENT_ID = "client-1";
const SEND_ID = "send-this";
const SEND_IDS_AFTER = [SEND_ID, "send-next"];
const NOW = new Date("2026-12-14T10:00:00.000Z");
const A_DAY_AGO = new Date("2026-12-13T10:00:00.000Z");
const THIS_MORNING = new Date("2026-12-14T06:00:00.000Z");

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

  constructor(private readonly herSendsLock: HerSendsLock) {}

  async add(attachment: CheckInFormAttachment): Promise<void> {
    this.records.push(attachment);
  }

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

class NotedChanges implements Pick<
  UnfinishedCheckInFormsPort,
  "findOf" | "removeOf" | "noteChange"
> {
  readonly noted: { clientId: string; sendId: string; at: Date }[] = [];
  readonly removedOf: string[] = [];
  stored: UnfinishedCheckInForm | null = null;

  async findOf(): Promise<UnfinishedCheckInForm | null> {
    return this.stored;
  }

  async removeOf(clientId: string): Promise<void> {
    this.removedOf.push(clientId);
    this.stored = null;
  }

  async noteChange(change: {
    clientId: string;
    sendId: string;
    at: Date;
  }): Promise<void> {
    this.noted.push(change);
  }
}

function keyOf(attachmentId: string): string {
  return `${CLIENT_ID}/check-in-forms/${attachmentId}.bin`;
}

function createRecordAttachment(
  facts: { coachingEnded?: boolean; hasProgram?: boolean } = {},
) {
  const herSendsLock = new HerSendsLock();
  const sentForms = new InMemorySentForms(herSendsLock);
  const attachments = new InMemoryAttachments(herSendsLock);
  const unfinishedForms = new NotedChanges();

  return {
    sentForms,
    attachments,
    unfinishedForms,
    recordCheckInFormAttachmentUseCase: new RecordCheckInFormAttachmentUseCase({
      coachingEndedPort: {
        hasEnded: async () => facts.coachingEnded ?? false,
      },
      publishedProgramPort: {
        findFor: async () =>
          (facts.hasProgram ?? true)
            ? { programId: "program-1", dayOne: A_DAY_AGO }
            : null,
      },
      checkInFormsPort: sentForms,
      checkInFormIdsPort: {
        sendIdAfter: ({ sentForms: sent }) => SEND_IDS_AFTER[sent],
      },
      unfinishedCheckInFormsPort: unfinishedForms,
      checkInFormAttachmentsPort: attachments,
      clockPort: { now: () => NOW },
    }),
  };
}

function storedFile(
  overrides: Partial<StoredAttachmentFile> = {},
): StoredAttachmentFile {
  return {
    clientId: CLIENT_ID,
    id: "att-1",
    kind: "image",
    sizeBytes: 3,
    reference: { storageKey: keyOf("att-1"), keyId: "unit" },
    ...overrides,
  };
}

function recording(overrides: { sendId?: string; givenName?: string } = {}) {
  return {
    sendId: overrides.sendId ?? SEND_ID,
    givenName: overrides.givenName ?? "page.jpg",
    file: storedFile(),
  };
}

function holding(
  setup: ReturnType<typeof createRecordAttachment>,
  held: { id: string; sendId: string; storedAt: Date }[],
  unfinishedForm:
    { changedAt: Date | null } | "stored-with-it" = "stored-with-it",
): void {
  for (const { id, sendId, storedAt } of held) {
    const attachment = CheckInFormAttachment.added({
      id,
      clientId: CLIENT_ID,
      sendId,
      kind: "image",
      fileName: `${id}.jpg`,
      sizeBytes: 1,
      storedAt,
      reference: { storageKey: keyOf(id), keyId: "unit" },
    });
    setup.attachments.records.push(
      unfinishedForm === "stored-with-it"
        ? attachment
        : CheckInFormAttachment.reconstitute({
            ...attachment.toSnapshot(),
            unfinishedFormChangedAt: unfinishedForm.changedAt,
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

describe("RecordCheckInFormAttachmentUseCase", () => {
  it("adds a photo under her send identity with the cleaned name and the stored size", async () => {
    // arrange
    const setup = createRecordAttachment();

    // act
    const result = await setup.recordCheckInFormAttachmentUseCase.execute(
      recording({ givenName: "DCIM/page 1.jpg" }),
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
      droppedFiles: [],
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
        unfinishedFormChangedAt: NOW,
      },
    ]);
  });

  it("notes the change of her unfinished form under the send identity when it adds a file", async () => {
    // arrange
    const setup = createRecordAttachment();

    // act
    await setup.recordCheckInFormAttachmentUseCase.execute(recording());

    // assert
    expect(setup.unfinishedForms.noted).toEqual([
      { clientId: CLIENT_ID, sendId: SEND_ID, at: NOW },
    ]);
  });

  it("ends her form whose 30 days have passed, with its files, before adding, and hands their files back", async () => {
    // arrange
    const setup = createRecordAttachment();
    const goneAt = new Date(NOW.getTime() - 30 * 24 * 60 * 60 * 1000);
    setup.unfinishedForms.stored = UnfinishedCheckInForm.reconstitute({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      answers: EMPTY_CHECK_IN_FORM_DRAFT,
      changedAt: goneAt,
    });
    holding(
      setup,
      [{ id: "of-the-gone-form", sendId: SEND_ID, storedAt: goneAt }],
      { changedAt: goneAt },
    );

    // act
    const result =
      await setup.recordCheckInFormAttachmentUseCase.execute(recording());

    // assert
    expect(result).toEqual(
      expect.objectContaining({
        status: "added",
        droppedFiles: [
          { storageKey: keyOf("of-the-gone-form"), keyId: "unit" },
        ],
      }),
    );
    expect(setup.unfinishedForms.removedOf).toEqual([CLIENT_ID]);
    expect(setup.attachments.idsUnder(SEND_ID)).toEqual(["att-1"]);
    expect(setup.unfinishedForms.noted).toEqual([
      { clientId: CLIENT_ID, sendId: SEND_ID, at: NOW },
    ]);
  });

  it("refuses as already sent a send identity that is not the one of her next form, and adds nothing", async () => {
    // arrange
    const setup = createRecordAttachment();

    // act
    const result = await setup.recordCheckInFormAttachmentUseCase.execute(
      recording({ sendId: "send-made-up" }),
    );

    // assert
    expect(result).toEqual({ status: "refused", refusal: "already-sent" });
    expect(setup.attachments.records).toEqual([]);
    expect(setup.unfinishedForms.noted).toEqual([]);
  });

  it("refuses a client whose coaching has ended, and one with no published program", async () => {
    // arrange
    const ended = createRecordAttachment({ coachingEnded: true });
    const unpublished = createRecordAttachment({ hasProgram: false });

    // act
    const endedResult =
      await ended.recordCheckInFormAttachmentUseCase.execute(recording());
    const unpublishedResult =
      await unpublished.recordCheckInFormAttachmentUseCase.execute(recording());

    // assert
    expect([endedResult, unpublishedResult]).toEqual([
      { status: "refused", refusal: "coaching-ended" },
      { status: "refused", refusal: "no-program" },
    ]);
    expect([
      ended.attachments.records.length,
      unpublished.attachments.records.length,
    ]).toEqual([0, 0]);
  });

  it("refuses a send identity whose form is stored", async () => {
    // arrange
    const setup = createRecordAttachment();
    setup.sentForms.sent.push({
      id: "form-1",
      sendId: SEND_ID,
      weeklyCallId: null,
      planWeek: 1,
      sentAt: new Date("2026-12-05T12:00:00.000Z"),
    });

    // act
    const result =
      await setup.recordCheckInFormAttachmentUseCase.execute(recording());

    // assert
    expect(result).toEqual({ status: "refused", refusal: "already-sent" });
    expect(setup.attachments.records).toEqual([]);
    expect(setup.unfinishedForms.noted).toEqual([]);
  });

  it("refuses an eleventh file under one send identity", async () => {
    // arrange
    const setup = createRecordAttachment();
    holding(
      setup,
      heldAt(10, { sendId: SEND_ID, from: THIS_MORNING, prefix: "held" }),
    );

    // act
    const result =
      await setup.recordCheckInFormAttachmentUseCase.execute(recording());

    // assert
    expect(result).toEqual({ status: "refused", refusal: "too-many" });
    expect(setup.attachments.records).toHaveLength(10);
  });

  it("does not count her files with no unfinished form that are gone after 24 hours", async () => {
    // arrange
    const setup = createRecordAttachment();
    const expired = new Date(NOW.getTime() - 24 * 60 * 60 * 1000 - 10 * 60_000);
    holding(
      setup,
      heldAt(10, { sendId: SEND_ID, from: expired, prefix: "expired" }),
      { changedAt: null },
    );

    // act
    const result =
      await setup.recordCheckInFormAttachmentUseCase.execute(recording());

    // assert
    expect(result.status).toBe("added");
    expect(setup.attachments.idsUnder(SEND_ID)).toHaveLength(11);
  });

  it("drops the records of her oldest unsent files of other send identities at 30, never this identity's, and hands their files back", async () => {
    // arrange
    const setup = createRecordAttachment();
    holding(setup, [
      ...heldAt(5, { sendId: SEND_ID, from: THIS_MORNING, prefix: "this" }),
      ...heldAt(15, {
        sendId: "send-first",
        from: new Date("2026-12-14T07:00:00.000Z"),
        prefix: "first",
      }),
      ...heldAt(10, {
        sendId: "send-second",
        from: new Date("2026-12-14T08:00:00.000Z"),
        prefix: "second",
      }),
    ]);

    // act
    const result =
      await setup.recordCheckInFormAttachmentUseCase.execute(recording());

    // assert
    expect(result).toEqual(
      expect.objectContaining({
        status: "added",
        droppedFiles: [{ storageKey: keyOf("first-1"), keyId: "unit" }],
      }),
    );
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
  });
});
