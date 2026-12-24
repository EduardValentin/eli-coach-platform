import { describe, expect, it, vi } from "vitest";

import { CalendarDay } from "./calendar-day";
import type { CheckInForm } from "./check-in-form";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormDraft } from "./check-in-form-answers";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { SentForm, WeeklyCall } from "./form-turn";
import type { PublishedProgram } from "./published-program-port";
import { SendCheckInFormUseCase } from "./send-check-in-form-use-case";
import type { ZonedDaysPort } from "./zoned-days-port";

const PROGRAM: PublishedProgram = {
  programId: "program-1",
  dayOne: new Date("2026-12-04T12:00:00.000Z"),
};
const MONDAY_CALLS: WeeklyCall[] = [
  { id: "call-7-dec", startsAt: new Date("2026-12-07T08:00:00.000Z") },
  { id: "call-14-dec", startsAt: new Date("2026-12-14T08:00:00.000Z") },
];
const DRAFT: CheckInFormDraft = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: 3,
  wentWell: "Kept every session",
  wasHard: "Early mornings",
  pain: false,
  painWhere: "",
  painWhen: "",
  nutritionEase: 4,
  nutritionComment: "",
  anythingElse: "",
};
const EMPTY_DRAFT: CheckInFormDraft = {
  overallFeeling: null,
  energy: null,
  sleep: null,
  sessionsDone: null,
  wentWell: "",
  wasHard: "",
  pain: null,
  painWhere: "",
  painWhen: "",
  nutritionEase: null,
  nutritionComment: "",
  anythingElse: "",
};

class InMemoryCheckInForms implements Pick<
  CheckInFormsPort,
  "listSentLocked" | "findById" | "add"
> {
  readonly added: CheckInForm[] = [];
  readonly calls: string[] = [];
  readonly listSent = vi.fn();

  async listSentLocked(clientId: string): Promise<SentForm[]> {
    this.calls.push("listSentLocked");

    return this.added
      .map((form) => form.toSnapshot())
      .filter((snapshot) => snapshot.clientId === clientId)
      .map(({ id, sendId, weeklyCallId, planWeek, sentAt }) => ({
        id,
        sendId,
        weeklyCallId,
        planWeek,
        sentAt,
      }));
  }

  async findById(formId: string): Promise<CheckInForm | null> {
    return this.added.find((form) => form.toSnapshot().id === formId) ?? null;
  }

  async add(checkInForm: CheckInForm): Promise<void> {
    this.calls.push("add");
    this.added.push(checkInForm);
  }
}

class InMemoryAttachments implements Pick<
  CheckInFormAttachmentsPort,
  "listUnsentOf" | "listOfForm" | "tie" | "removeUnsent"
> {
  records: CheckInFormAttachment[] = [];
  readonly ties: { formId: string; attachmentIds: readonly string[] }[] = [];
  readonly removed: string[] = [];
  /** Ids another request removes between her send's read and its tie. */
  readonly removedBeforeTie = new Set<string>();
  /** Ids whose record is there while the file behind it is not. */
  readonly missingFiles = new Set<string>();

  constructor(private readonly steps: string[] = []) {}

  async listUnsentOf(clientId: string): Promise<CheckInFormAttachment[]> {
    return this.records.filter(
      (record) => record.isOwnedBy(clientId) && !record.isSent(),
    );
  }

  async listOfForm(formId: string): Promise<CheckInFormAttachment[]> {
    return this.records
      .filter((record) => record.toSnapshot().formId === formId)
      .sort(
        (one, other) =>
          (one.toSnapshot().position ?? 0) - (other.toSnapshot().position ?? 0),
      );
  }

  async tie(tying: {
    formId: string;
    attachmentIds: readonly string[];
  }): Promise<number> {
    this.ties.push(tying);
    this.steps.push(`tie ${tying.attachmentIds.join(", ")}`);
    const tied = tying.attachmentIds.filter(
      (id) => !this.removedBeforeTie.has(id),
    );
    this.records = this.records.map((record) => {
      const snapshot = record.toSnapshot();
      const position = tied.indexOf(snapshot.id);

      return position === -1
        ? record
        : CheckInFormAttachment.reconstitute({
            ...snapshot,
            formId: tying.formId,
            position,
          });
    });

    return tied.length;
  }

  async removeUnsent(attachmentId: string): Promise<"removed" | "missing"> {
    const before = this.records.length;
    this.records = this.records.filter(
      (record) => record.toSnapshot().id !== attachmentId || record.isSent(),
    );
    if (this.records.length === before) {
      return "missing";
    }
    this.removed.push(attachmentId);
    this.steps.push(`remove file ${attachmentId}`);

    return "removed";
  }

  hold(held: {
    id: string;
    clientId?: string;
    sendId?: string;
    formId?: string;
    storedAt?: Date;
  }): void {
    this.records.push(
      CheckInFormAttachment.reconstitute({
        id: held.id,
        clientId: held.clientId ?? "client-1",
        sendId: held.sendId ?? "send-1",
        formId: held.formId ?? null,
        position: held.formId === undefined ? null : 0,
        kind: "pdf",
        fileName: `${held.id}.pdf`,
        sizeBytes: 1,
        storedAt: held.storedAt ?? new Date("2026-12-05T09:00:00.000Z"),
        reference: { storageKey: `${held.id}.bin`, keyId: "unit" },
        unfinishedFormChangedAt: null,
      }),
    );
  }
}

class IntlZonedDays implements ZonedDaysPort {
  dayOf(instant: Date, timeZone: string): CalendarDay | null {
    try {
      const [year, month, day] = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .format(instant)
        .split("-")
        .map(Number);

      return CalendarDay.of(year, month, day);
    } catch {
      return null;
    }
  }
}

function createSendCheckInForm(
  facts: {
    clientId?: string | null;
    coachingEnded?: boolean;
    program?: PublishedProgram | null;
    weeklyCalls?: WeeklyCall[];
  } = {},
) {
  const clock = { at: new Date("2026-12-05T10:00:00.000Z") };
  const checkInForms = new InMemoryCheckInForms();
  const steps: string[] = [];
  const attachments = new InMemoryAttachments(steps);
  const unfinishedFormsRemoved: string[] = [];
  let nextId = 0;
  const weeklyCalls = facts.weeklyCalls ?? MONDAY_CALLS;

  return {
    clock,
    checkInForms,
    attachments,
    unfinishedFormsRemoved,
    steps,
    sendCheckInFormUseCase: new SendCheckInFormUseCase({
      ownClientPort: {
        clientIdOf: async () =>
          facts.clientId === undefined ? "client-1" : facts.clientId,
      },
      coachingEndedPort: { hasEnded: async () => facts.coachingEnded ?? false },
      publishedProgramPort: {
        findFor: async () =>
          facts.program === undefined ? PROGRAM : facts.program,
      },
      weeklyCallsPort: {
        nextAfter: async ({ after }) =>
          weeklyCalls.find((call) => call.startsAt > after) ?? null,
      },
      zonedDaysPort: new IntlZonedDays(),
      checkInFormsPort: checkInForms,
      checkInFormIdsPort: {
        generate: () => `form-${++nextId}`,
        sendIdAfter: ({ sentForms }) => `send-${sentForms + 1}`,
      },
      checkInFormAttachmentsPort: attachments,
      unfinishedCheckInFormsPort: {
        removeOf: async (clientId) => {
          unfinishedFormsRemoved.push(clientId);
          steps.push("remove unfinished form");
        },
      },
      checkInFormAttachmentStorePort: {
        exists: async ({ storageKey }) =>
          !attachments.missingFiles.has(storageKey.replace(/\.bin$/, "")),
      },
      clockPort: { now: () => clock.at },
    }),
  };
}

function sending(command: {
  sendId: string;
  timeZone?: string | null;
  draft?: CheckInFormDraft;
  attachmentIds?: string[];
}) {
  return {
    authSubjectId: "subject-1",
    sendId: command.sendId,
    timeZone:
      command.timeZone === undefined ? "Europe/Bucharest" : command.timeZone,
    draft: command.draft ?? DRAFT,
    attachmentIds: command.attachmentIds ?? [],
  };
}

function addedTurns(checkInForms: InMemoryCheckInForms) {
  return checkInForms.added.map((form) => {
    const { weeklyCallId, planWeek } = form.toSnapshot();

    return { weeklyCallId, planWeek };
  });
}

describe("SendCheckInFormUseCase", () => {
  it("stores a form for her next weekly call before that call's time", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm();

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(checkInForms.added.map((form) => form.toSnapshot())).toEqual([
      {
        id: "form-1",
        clientId: "client-1",
        programId: "program-1",
        sendId: "send-1",
        sentAt: clock.at,
        planWeek: 1,
        weeklyCallId: "call-7-dec",
        answers: expect.objectContaining({ wentWell: "Kept every session" }),
      },
    ]);
  });

  it("reports the first send with the form's id, the client, the moment and that pain was reported", async () => {
    // arrange
    const { sendCheckInFormUseCase, clock } = createSendCheckInForm();

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        draft: {
          ...DRAFT,
          pain: true,
          painWhere: "Left knee",
          painWhen: "Squats",
        },
      }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: {
        formId: "form-1",
        clientId: "client-1",
        sentAt: clock.at,
        pain: "reported",
      },
    });
  });

  it("reports no pain when she reported none", async () => {
    // arrange
    const { sendCheckInFormUseCase } = createSendCheckInForm();

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toMatchObject({ firstSend: { pain: "none" } });
  });

  it("reports no first send for a retry of the same send", async () => {
    // arrange
    const { sendCheckInFormUseCase } = createSendCheckInForm();
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: null,
    });
  });

  it("refuses a second form before that call and says she can send again at its time", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms } = createSendCheckInForm();
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-2" }),
    );

    // assert
    expect(result).toEqual({
      status: "already-sent",
      nextSend: {
        kind: "weekly-call",
        at: new Date("2026-12-07T08:00:00.000Z"),
      },
    });
    expect(checkInForms.added).toHaveLength(1);
  });

  it("counts a form sent at the call's exact time for the following call", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm();
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));
    clock.at = new Date("2026-12-07T08:00:00.000Z");

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-2" }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(addedTurns(checkInForms)).toEqual([
      { weeklyCallId: "call-7-dec", planWeek: 1 },
      { weeklyCallId: "call-14-dec", planWeek: 1 },
    ]);
  });

  it("stores a form for her plan week when she has no weekly call ahead", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm({ weeklyCalls: [] });
    clock.at = new Date("2026-12-10T10:00:00.000Z");

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(addedTurns(checkInForms)).toEqual([
      { weeklyCallId: null, planWeek: 1 },
    ]);
  });

  it("refuses a second form in the same plan week and says the next plan week's first day", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm({ weeklyCalls: [] });
    clock.at = new Date("2026-12-10T10:00:00.000Z");
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-2" }),
    );

    // assert
    expect(result).toEqual({
      status: "already-sent",
      nextSend: { kind: "plan-week", day: CalendarDay.of(2026, 12, 11) },
    });
    expect(checkInForms.added).toHaveLength(1);
  });

  it("counts 22:30 UTC on 10 December for plan week 2 in Europe/Bucharest", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm({ weeklyCalls: [] });
    clock.at = new Date("2026-12-10T22:30:00.000Z");

    // act
    await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", timeZone: "Europe/Bucharest" }),
    );

    // assert
    expect(addedTurns(checkInForms)).toEqual([
      { weeklyCallId: null, planWeek: 2 },
    ]);
  });

  it("counts 07:30 UTC on 11 December for plan week 1 in America/Los_Angeles", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm({ weeklyCalls: [] });
    clock.at = new Date("2026-12-11T07:30:00.000Z");

    // act
    await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", timeZone: "America/Los_Angeles" }),
    );

    // assert
    expect(addedTurns(checkInForms)).toEqual([
      { weeklyCallId: null, planWeek: 1 },
    ]);
  });

  it("counts a plan week across the daylight-saving change in Europe/Bucharest as seven calendar days", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm({
        weeklyCalls: [],
        program: {
          programId: "program-1",
          dayOne: new Date("2027-03-26T10:00:00.000Z"),
        },
      });
    clock.at = new Date("2027-03-27T10:00:00.000Z");
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));
    clock.at = new Date("2027-04-01T20:30:00.000Z");
    const lastEvening = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-2" }),
    );
    clock.at = new Date("2027-04-01T21:30:00.000Z");

    // act
    const nextMidnight = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-3" }),
    );

    // assert
    expect(lastEvening).toEqual({
      status: "already-sent",
      nextSend: { kind: "plan-week", day: CalendarDay.of(2027, 4, 2) },
    });
    expect(nextMidnight).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(addedTurns(checkInForms)).toEqual([
      { weeklyCallId: null, planWeek: 1 },
      { weeklyCallId: null, planWeek: 2 },
    ]);
  });

  it("counts an unknown time zone as UTC and never refuses over it", async () => {
    // arrange
    const unknownZone = createSendCheckInForm({ weeklyCalls: [] });
    const noZone = createSendCheckInForm({ weeklyCalls: [] });
    unknownZone.clock.at = new Date("2026-12-10T22:30:00.000Z");
    noZone.clock.at = new Date("2026-12-10T22:30:00.000Z");

    // act
    const unknownZoneResult = await unknownZone.sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", timeZone: "Mars/Phobos" }),
    );
    const noZoneResult = await noZone.sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", timeZone: null }),
    );

    // assert
    expect(unknownZoneResult).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(noZoneResult).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(addedTurns(unknownZone.checkInForms)).toEqual([
      { weeklyCallId: null, planWeek: 1 },
    ]);
    expect(addedTurns(noZone.checkInForms)).toEqual([
      { weeklyCallId: null, planWeek: 1 },
    ]);
  });

  it("answers a repeat with the same answers and files as sent, and stores nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();
    attachments.hold({ id: "a" });
    attachments.hold({ id: "b" });
    await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["b", "a"] }),
    );
    attachments.hold({ id: "next-form", sendId: "send-2" });

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        draft: { ...DRAFT, wentWell: "  Kept every session  " },
        attachmentIds: ["b", "a"],
      }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: null,
    });
    expect(checkInForms.added).toHaveLength(1);
    expect(attachments.ties).toEqual([
      { formId: "form-1", attachmentIds: ["b", "a"] },
    ]);
    expect(attachments.removed).toEqual([]);
    expect(attachments.records.map((record) => record.toSnapshot().id)).toEqual(
      ["a", "b", "next-form"],
    );
  });

  it("answers a repeat with one answer changed as sent elsewhere, says when she can send next and stores nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, unfinishedFormsRemoved } =
      createSendCheckInForm();
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));

    // act
    const changed = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        draft: { ...DRAFT, wentWell: "Something else" },
      }),
    );
    const invalid = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", draft: EMPTY_DRAFT }),
    );

    // assert
    const sentElsewhere = {
      status: "sent-elsewhere",
      nextSend: {
        kind: "weekly-call",
        at: new Date("2026-12-07T08:00:00.000Z"),
      },
    };
    expect([changed, invalid]).toEqual([sentElsewhere, sentElsewhere]);
    expect(checkInForms.added.map((form) => form.toSnapshot())).toEqual([
      expect.objectContaining({
        sendId: "send-1",
        answers: expect.objectContaining({ wentWell: "Kept every session" }),
      }),
    ]);
    expect(unfinishedFormsRemoved).toEqual(["client-1"]);
  });

  it("answers a changed repeat after her turn has moved on as sent elsewhere with no next send", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, clock } =
      createSendCheckInForm();
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));
    clock.at = new Date("2026-12-07T08:00:00.000Z");

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        draft: { ...DRAFT, wentWell: "Something else" },
      }),
    );

    // assert
    expect(result).toEqual({ status: "sent-elsewhere", nextSend: null });
    expect(checkInForms.added).toHaveLength(1);
  });

  it("refuses a draft with problems and stores nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms } = createSendCheckInForm();

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        draft: { ...DRAFT, energy: 9, wasHard: "" },
      }),
    );

    // assert
    expect(result).toEqual({
      status: "invalid",
      problems: [
        { field: "energy", message: "Choose a number from 1 to 5." },
        { field: "wasHard", message: "Write a few words." },
      ],
      attachmentsProblem: null,
    });
    expect(checkInForms.added).toEqual([]);
  });

  it("refuses a client whose coaching has ended and stores nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms } = createSendCheckInForm({
      coachingEnded: true,
    });

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toEqual({ status: "coaching-ended" });
    expect(checkInForms.added).toEqual([]);
  });

  it("refuses a client with no published program and stores nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms } = createSendCheckInForm({
      program: null,
    });

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toEqual({ status: "no-form" });
    expect(checkInForms.added).toEqual([]);
  });

  it("refuses a subject who is no client", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms } = createSendCheckInForm({
      clientId: null,
    });

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toEqual({ status: "no-client" });
    expect(checkInForms.added).toEqual([]);
  });

  it("reads her sent forms under her lock before deciding", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms } = createSendCheckInForm();

    // act
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));

    // assert
    expect(checkInForms.calls).toEqual(["listSentLocked", "add"]);
    expect(checkInForms.listSent).not.toHaveBeenCalled();
  });
});

describe("SendCheckInFormUseCase with her files", () => {
  it("ties the listed files to the stored form in the order listed", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();
    attachments.hold({ id: "a" });
    attachments.hold({ id: "b" });

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["b", "a"] }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(checkInForms.added.map((form) => form.toSnapshot().id)).toEqual([
      "form-1",
    ]);
    expect(attachments.ties).toEqual([
      { formId: "form-1", attachmentIds: ["b", "a"] },
    ]);
  });

  it("stores a form with no file and ties nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      droppedFiles: [],
      firstSend: expect.any(Object),
    });
    expect(checkInForms.added).toHaveLength(1);
    expect(attachments.ties).toEqual([]);
  });

  it("refuses 11 listed files, a file listed twice, and files she cannot send, and stores nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();
    attachments.hold({ id: "hers" });
    attachments.hold({ id: "marias", clientId: "client-2" });
    attachments.hold({ id: "other-tab", sendId: "send-2" });
    attachments.hold({ id: "tied", formId: "form-0" });
    attachments.hold({
      id: "yesterday",
      storedAt: new Date("2026-12-04T10:00:00.000Z"),
    });
    const eleven = Array.from({ length: 11 }, (_, index) => `file-${index}`);

    // act
    const tooMany = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: eleven }),
    );
    const repeated = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["hers", "hers"] }),
    );
    const gone = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        attachmentIds: [
          "hers",
          "unknown",
          "marias",
          "other-tab",
          "tied",
          "yesterday",
        ],
      }),
    );

    // assert
    expect([tooMany, repeated, gone]).toEqual([
      {
        status: "invalid",
        problems: [],
        attachmentsProblem: { reason: "too-many" },
      },
      {
        status: "invalid",
        problems: [],
        attachmentsProblem: { reason: "repeated" },
      },
      {
        status: "invalid",
        problems: [],
        attachmentsProblem: {
          reason: "gone",
          attachmentIds: [
            "unknown",
            "marias",
            "other-tab",
            "tied",
            "yesterday",
          ],
        },
      },
    ]);
    expect(checkInForms.added).toEqual([]);
    expect(attachments.ties).toEqual([]);
  });

  it("names a listed file whose record is there but whose file is not as gone, and ties nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();
    attachments.hold({ id: "kept" });
    attachments.hold({ id: "lost-in-a-restart" });
    attachments.missingFiles.add("lost-in-a-restart");

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        attachmentIds: ["kept", "lost-in-a-restart"],
      }),
    );

    // assert
    expect(result).toEqual({
      status: "invalid",
      problems: [],
      attachmentsProblem: {
        reason: "gone",
        attachmentIds: ["lost-in-a-restart"],
      },
    });
    expect(checkInForms.added).toEqual([]);
    expect(attachments.ties).toEqual([]);
  });

  it("reports answer problems and the files problem together", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({
        sendId: "send-1",
        draft: { ...DRAFT, wasHard: "" },
        attachmentIds: ["unknown"],
      }),
    );

    // assert
    expect(result).toEqual({
      status: "invalid",
      problems: [{ field: "wasHard", message: "Write a few words." }],
      attachmentsProblem: { reason: "gone", attachmentIds: ["unknown"] },
    });
    expect(checkInForms.added).toEqual([]);
    expect(attachments.ties).toEqual([]);
  });

  it("answers a repeat listing other files as sent elsewhere, and ties nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();
    attachments.hold({ id: "a" });
    attachments.hold({ id: "b" });
    await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["a", "b"] }),
    );

    // act
    const fewer = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["a"] }),
    );
    const reordered = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["b", "a"] }),
    );
    const none = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1" }),
    );

    // assert
    expect([fewer, reordered, none].map(({ status }) => status)).toEqual([
      "sent-elsewhere",
      "sent-elsewhere",
      "sent-elsewhere",
    ]);
    expect(checkInForms.added).toHaveLength(1);
    expect(attachments.ties).toEqual([
      { formId: "form-1", attachmentIds: ["a", "b"] },
    ]);
  });

  it("removes her unfinished form and every file she did not send, and answers their references", async () => {
    // arrange
    const { sendCheckInFormUseCase, attachments, unfinishedFormsRemoved } =
      createSendCheckInForm();
    attachments.hold({ id: "sent" });
    attachments.hold({ id: "left-out" });
    attachments.hold({ id: "other-tab", sendId: "send-other" });
    attachments.hold({ id: "marias", clientId: "client-2" });
    attachments.hold({ id: "earlier-form", formId: "form-0" });

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["sent"] }),
    );

    // assert
    expect(result).toEqual({
      status: "sent",
      firstSend: expect.any(Object),
      droppedFiles: [
        { storageKey: "left-out.bin", keyId: "unit" },
        { storageKey: "other-tab.bin", keyId: "unit" },
      ],
    });
    expect(unfinishedFormsRemoved).toEqual(["client-1"]);
    expect(attachments.removed).toEqual(["left-out", "other-tab"]);
    expect(attachments.records.map((record) => record.toSnapshot().id)).toEqual(
      ["sent", "marias", "earlier-form"],
    );
  });

  it("ties the listed files before it removes her unfinished form and the files she did not send", async () => {
    // arrange
    const { sendCheckInFormUseCase, attachments, steps } =
      createSendCheckInForm();
    attachments.hold({ id: "sent" });
    attachments.hold({ id: "left-out" });

    // act
    await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["sent"] }),
    );

    // assert
    expect(steps).toEqual([
      "tie sent",
      "remove unfinished form",
      "remove file left-out",
    ]);
  });

  it("ties nothing when her turn's form is already stored", async () => {
    // arrange
    const { sendCheckInFormUseCase, checkInForms, attachments } =
      createSendCheckInForm();
    await sendCheckInFormUseCase.execute(sending({ sendId: "send-1" }));
    attachments.hold({ id: "second-tab", sendId: "send-2" });

    // act
    const result = await sendCheckInFormUseCase.execute(
      sending({ sendId: "send-2", attachmentIds: ["second-tab"] }),
    );

    // assert
    expect(result).toEqual({
      status: "already-sent",
      nextSend: {
        kind: "weekly-call",
        at: new Date("2026-12-07T08:00:00.000Z"),
      },
    });
    expect(checkInForms.added).toHaveLength(1);
    expect(attachments.ties).toEqual([]);
  });

  it("fails the send when a listed file stops being unsent before it is tied, so her unit of work stores nothing", async () => {
    // arrange
    const { sendCheckInFormUseCase, attachments } = createSendCheckInForm();
    attachments.hold({ id: "a" });
    attachments.hold({ id: "b" });
    attachments.removedBeforeTie.add("b");

    // act
    const sent = sendCheckInFormUseCase.execute(
      sending({ sendId: "send-1", attachmentIds: ["a", "b"] }),
    );

    // assert
    await expect(sent).rejects.toThrow(
      "A listed check-in form attachment was no longer unsent when the form was stored.",
    );
  });
});
