import { describe, expect, it, vi } from "vitest";

import { CalendarDay, type SentForm } from "../check-in-form";
import type { ClientClock } from "../client-moments-port";

import { SaveFormRemindersUseCase } from "./save-form-reminders-use-case";

const ANA = "client-ana";
const MARIA = "client-maria";

const EIGHT_ON_DECEMBER_18 = "2026-12-18T08:00:00.000Z";
const EIGHT_ON_DECEMBER_20 = "2026-12-20T08:00:00.000Z";

const LONDON_WINTER_OFFSET_HOURS = 0;
const BUCHAREST_WINTER_OFFSET_HOURS = 2;

type Notice = {
  id: string;
  clientId: string;
  lastFormId: string | null;
  noticedAt: Date;
};

function noticeOf(clientId: string, overrides: Partial<Notice> = {}): Notice {
  return {
    id: `notice-of-${clientId}`,
    clientId,
    lastFormId: null,
    noticedAt: new Date(EIGHT_ON_DECEMBER_18),
    ...overrides,
  };
}

function clockAhead(offsetHours: number): ClientClock {
  return {
    read(instant) {
      const local = new Date(instant.getTime() + offsetHours * 60 * 60 * 1000);

      return {
        day: CalendarDay.of(
          local.getUTCFullYear(),
          local.getUTCMonth() + 1,
          local.getUTCDate(),
        ),
        hour: local.getUTCHours(),
      };
    },
  };
}

function formSent(id: string, sentAt: string): SentForm {
  return {
    id,
    sendId: `send-of-${id}`,
    weeklyCallId: null,
    planWeek: 2,
    sentAt: new Date(sentAt),
  };
}

function createSaveFormReminders({
  now = EIGHT_ON_DECEMBER_20,
  clientIds = [ANA],
  notices = clientIds.map((clientId) => noticeOf(clientId)),
  sentForms = [],
  clock = clockAhead(LONDON_WINTER_OFFSET_HOURS),
}: {
  now?: string;
  clientIds?: string[];
  notices?: Notice[];
  sentForms?: SentForm[];
  clock?: ClientClock | null;
} = {}) {
  const errorsLeavingUnitOfWork: unknown[] = [];
  const unitOfWork = vi.fn();
  const listSentLocked = vi.fn(async (_clientId: string) => sentForms);
  const hasEnded = vi.fn(async (_clientId: string) => false);
  const findFor = vi.fn(
    async (dueForm: { clientId: string; lastFormId: string | null }) =>
      notices.find(
        (notice) =>
          notice.clientId === dueForm.clientId &&
          notice.lastFormId === dueForm.lastFormId,
      ) ?? null,
  );
  const save = vi.fn(
    async (_reminder: {
      noticeId: string;
      remindedAt: Date;
    }): Promise<"saved" | "already-saved"> => "saved",
  );
  const formStillDue = vi.fn(
    async (_item: {
      clientId: string;
      lastFormId: string | null;
      at: Date;
    }) => {},
  );
  const reminderNotSaved = vi.fn();

  return {
    now: new Date(now),
    unitOfWork,
    errorsLeavingUnitOfWork,
    listSentLocked,
    hasEnded,
    findFor,
    save,
    formStillDue,
    reminderNotSaved,
    saveFormRemindersUseCase: new SaveFormRemindersUseCase({
      publishedProgramPort: {
        listAll: async () =>
          clientIds.map((clientId) => ({
            clientId,
            dayOne: new Date("2026-12-04T12:00:00.000Z"),
          })),
      },
      clientMomentsPort: { clockOf: async () => clock },
      checkInFormsPort: { listSentLocked },
      coachingEndedPort: { hasEnded },
      formDueNoticesPort: { findFor },
      formRemindersPort: { save },
      formReminderBellPort: { formStillDue },
      formReminderIncidentsPort: { reminderNotSaved },
      clockPort: { now: () => new Date(now) },
      unitOfWork: async (work) => {
        unitOfWork();
        try {
          return await work();
        } catch (error) {
          errorsLeavingUnitOfWork.push(error);
          throw error;
        }
      },
    }),
  };
}

describe("SaveFormRemindersUseCase", () => {
  it.each([
    {
      when: "at 8:00 two days after she was told",
      noticedAt: EIGHT_ON_DECEMBER_18,
      now: EIGHT_ON_DECEMBER_20,
      offsetHours: LONDON_WINTER_OFFSET_HOURS,
    },
    {
      when: "at 8:00 two days after she was told late in the evening",
      noticedAt: "2026-12-18T23:50:00.000Z",
      now: EIGHT_ON_DECEMBER_20,
      offsetHours: LONDON_WINTER_OFFSET_HOURS,
    },
    {
      when: "from 8:00 in the time zone she has moved to",
      noticedAt: EIGHT_ON_DECEMBER_18,
      now: "2026-12-20T06:00:00.000Z",
      offsetHours: BUCHAREST_WINTER_OFFSET_HOURS,
    },
    {
      when: "days late when no earlier check reminded her",
      noticedAt: EIGHT_ON_DECEMBER_18,
      now: "2026-12-25T10:00:00.000Z",
      offsetHours: LONDON_WINTER_OFFSET_HOURS,
    },
  ])("reminds her $when", async ({ noticedAt, now, offsetHours }) => {
    // arrange
    const notice = noticeOf(ANA, { noticedAt: new Date(noticedAt) });
    const { saveFormRemindersUseCase, save, formStillDue } =
      createSaveFormReminders({
        now,
        notices: [notice],
        clock: clockAhead(offsetHours),
      });

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(save).toHaveBeenCalledExactlyOnceWith({
      noticeId: notice.id,
      remindedAt: new Date(now),
    });
    expect(formStillDue).toHaveBeenCalledExactlyOnceWith({
      clientId: ANA,
      lastFormId: null,
      at: new Date(now),
    });
  });

  it.each([
    {
      when: "before 8:00 on the reminder's day",
      now: "2026-12-20T07:59:00.000Z",
      offsetHours: LONDON_WINTER_OFFSET_HOURS,
    },
    {
      when: "before 8:00 in the time zone she has moved to",
      now: "2026-12-20T05:59:00.000Z",
      offsetHours: BUCHAREST_WINTER_OFFSET_HOURS,
    },
    {
      when: "the day after she was told",
      now: "2026-12-19T12:00:00.000Z",
      offsetHours: LONDON_WINTER_OFFSET_HOURS,
    },
  ])("does not remind her $when", async ({ now, offsetHours }) => {
    // arrange
    const { saveFormRemindersUseCase, save, formStillDue } =
      createSaveFormReminders({ now, clock: clockAhead(offsetHours) });

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(save).not.toHaveBeenCalled();
    expect(formStillDue).not.toHaveBeenCalled();
  });

  it("holds no client's sends apart before her 8:00", async () => {
    // arrange
    const { saveFormRemindersUseCase, unitOfWork, listSentLocked } =
      createSaveFormReminders({ now: "2026-12-20T07:59:00.000Z" });

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(unitOfWork).not.toHaveBeenCalled();
    expect(listSentLocked).not.toHaveBeenCalled();
  });

  it("holds her sends apart before it looks up her notice", async () => {
    // arrange
    const { saveFormRemindersUseCase, unitOfWork, listSentLocked, findFor } =
      createSaveFormReminders();

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(unitOfWork).toHaveBeenCalledBefore(listSentLocked);
    expect(listSentLocked).toHaveBeenCalledBefore(findFor);
  });

  it("reminds her of the form due after the last one she sent", async () => {
    // arrange
    const notice = noticeOf(ANA, { lastFormId: "form-2" });
    const { saveFormRemindersUseCase, save, formStillDue, now } =
      createSaveFormReminders({
        notices: [noticeOf(ANA, { id: "earlier-notice" }), notice],
        sentForms: [
          formSent("form-2", "2026-12-04T13:00:00.000Z"),
          formSent("form-1", "2026-11-20T13:00:00.000Z"),
        ],
      });

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(save).toHaveBeenCalledExactlyOnceWith({
      noticeId: notice.id,
      remindedAt: now,
    });
    expect(formStillDue).toHaveBeenCalledExactlyOnceWith({
      clientId: ANA,
      lastFormId: "form-2",
      at: now,
    });
  });

  it.each([
    {
      reason: "she has sent a form since she was told",
      notices: [noticeOf(ANA)],
      sentForms: [formSent("form-1", "2026-12-19T10:00:00.000Z")],
    },
    { reason: "she was never told", notices: [], sentForms: [] },
  ])("does not remind her when $reason", async ({ notices, sentForms }) => {
    // arrange
    const { saveFormRemindersUseCase, save, formStillDue } =
      createSaveFormReminders({ notices, sentForms });

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(save).not.toHaveBeenCalled();
    expect(formStillDue).not.toHaveBeenCalled();
  });

  it("adds no bell item when the notice already has its reminder", async () => {
    // arrange
    const { saveFormRemindersUseCase, save, formStillDue } =
      createSaveFormReminders();
    save.mockResolvedValue("already-saved");

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(save).toHaveBeenCalledOnce();
    expect(formStillDue).not.toHaveBeenCalled();
  });

  it("does not remind her once her coaching has ended", async () => {
    // arrange
    const { saveFormRemindersUseCase, hasEnded, findFor, save, formStillDue } =
      createSaveFormReminders();
    hasEnded.mockResolvedValue(true);

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(findFor).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(formStillDue).not.toHaveBeenCalled();
  });

  it("skips a client whose record is gone, and reports nothing", async () => {
    // arrange
    const {
      saveFormRemindersUseCase,
      unitOfWork,
      save,
      formStillDue,
      reminderNotSaved,
    } = createSaveFormReminders({ clock: null });

    // act
    await saveFormRemindersUseCase.execute();

    // assert
    expect(unitOfWork).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(formStillDue).not.toHaveBeenCalled();
    expect(reminderNotSaved).not.toHaveBeenCalled();
  });

  it("reports no reminder unsaved when every client is reminded", async () => {
    // arrange
    const { saveFormRemindersUseCase, save } = createSaveFormReminders({
      clientIds: [ANA, MARIA],
    });

    // act
    const report = await saveFormRemindersUseCase.execute();

    // assert
    expect(save).toHaveBeenCalledTimes(2);
    expect(report).toEqual({ remindersNotSaved: 0 });
  });

  it("reports a client it could not handle and still reminds the next one", async () => {
    // arrange
    const {
      saveFormRemindersUseCase,
      listSentLocked,
      save,
      formStillDue,
      reminderNotSaved,
      now,
    } = createSaveFormReminders({ clientIds: [ANA, MARIA] });
    const cause = new Error("Her sent forms could not be read.");
    listSentLocked.mockRejectedValueOnce(cause);

    // act
    const report = await saveFormRemindersUseCase.execute();

    // assert
    expect(report).toEqual({ remindersNotSaved: 1 });
    expect(reminderNotSaved).toHaveBeenCalledExactlyOnceWith({
      clientId: ANA,
      cause,
    });
    expect(save).toHaveBeenCalledExactlyOnceWith({
      noticeId: `notice-of-${MARIA}`,
      remindedAt: now,
    });
    expect(formStillDue).toHaveBeenCalledExactlyOnceWith({
      clientId: MARIA,
      lastFormId: null,
      at: now,
    });
  });

  it("keeps no reminder when the bell item fails", async () => {
    // arrange
    const {
      saveFormRemindersUseCase,
      formStillDue,
      errorsLeavingUnitOfWork,
      reminderNotSaved,
    } = createSaveFormReminders();
    const cause = new Error("The bell item could not be recorded.");
    formStillDue.mockRejectedValue(cause);

    // act
    const report = await saveFormRemindersUseCase.execute();

    // assert
    expect(report).toEqual({ remindersNotSaved: 1 });
    expect(errorsLeavingUnitOfWork).toEqual([cause]);
    expect(reminderNotSaved).toHaveBeenCalledExactlyOnceWith({
      clientId: ANA,
      cause,
    });
  });
});
