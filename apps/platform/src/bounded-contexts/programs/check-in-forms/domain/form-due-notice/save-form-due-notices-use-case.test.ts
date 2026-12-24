import { describe, expect, it } from "vitest";

import { CalendarDay, type SentForm, type WeeklyCall } from "../check-in-form";
import type { ClientClock } from "../client-moments-port";

import { SaveFormDueNoticesUseCase } from "./save-form-due-notices-use-case";

const DAY_ONE = new Date("2026-12-04T12:00:00.000Z");
const EIGHT_IN_BUCHAREST_ON_THE_DUE_DAY = new Date("2026-12-18T06:00:00.000Z");

type Client = {
  id: string;
  timeZone: string;
  coachingEnded?: true;
  weeklyCalls?: WeeklyCall[];
  recordGone?: true;
  recordError?: Error;
  noticeError?: Error;
  bellError?: Error;
};

const ANA: Client = { id: "client-ana", timeZone: "Europe/Bucharest" };
const MARIA: Client = { id: "client-maria", timeZone: "Europe/London" };

type SavedNotice = {
  clientId: string;
  lastFormId: string | null;
  noticedAt: Date;
};

function clockIn(timeZone: string): ClientClock {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
  });

  return {
    read(instant) {
      const parts = formatter.formatToParts(instant);
      const part = (type: Intl.DateTimeFormatPartTypes) =>
        Number(parts.find((candidate) => candidate.type === type)?.value);

      return {
        day: CalendarDay.of(part("year"), part("month"), part("day")),
        hour: part("hour"),
      };
    },
  };
}

function formSent(
  form: Pick<SentForm, "id" | "planWeek"> & {
    sentAt: string;
    weeklyCallId?: string;
  },
): SentForm {
  return {
    id: form.id,
    sendId: `send-of-${form.id}`,
    weeklyCallId: form.weeklyCallId ?? null,
    planWeek: form.planWeek,
    sentAt: new Date(form.sentAt),
  };
}

function createSaveFormDueNotices(clients: readonly Client[] = [ANA]) {
  const clock = { at: EIGHT_IN_BUCHAREST_ON_THE_DUE_DAY };
  const sentForms = new Map<string, SentForm[]>();
  const notices: SavedNotice[] = [];
  const bellItems: {
    clientId: string;
    lastFormId: string | null;
    at: Date;
  }[] = [];
  const reported: { clientId: string; cause: unknown }[] = [];
  const steps: string[] = [];
  const errorsLeavingUnitOfWork: unknown[] = [];
  const clientOf = (clientId: string) =>
    clients.find((client) => client.id === clientId);

  return {
    clock,
    sentForms,
    notices,
    bellItems,
    reported,
    steps,
    errorsLeavingUnitOfWork,
    saveFormDueNoticesUseCase: new SaveFormDueNoticesUseCase({
      publishedProgramPort: {
        listAll: async () =>
          clients.map((client) => ({ clientId: client.id, dayOne: DAY_ONE })),
      },
      clientMomentsPort: {
        clockOf: async (clientId) => {
          const client = clientOf(clientId);
          if (client?.recordError) {
            throw client.recordError;
          }

          return client && !client.recordGone ? clockIn(client.timeZone) : null;
        },
      },
      checkInFormsPort: {
        listSentLocked: async (clientId) => {
          steps.push(`hold sends of ${clientId}`);

          return sentForms.get(clientId) ?? [];
        },
      },
      coachingEndedPort: {
        hasEnded: async (clientId) => {
          steps.push(`read coaching end of ${clientId}`);

          return clientOf(clientId)?.coachingEnded ?? false;
        },
      },
      weeklyCallsPort: {
        nextAfter: async ({ clientId, after }) => {
          steps.push(`read next weekly call of ${clientId}`);

          return (
            clientOf(clientId)?.weeklyCalls?.find(
              (call) => call.startsAt > after,
            ) ?? null
          );
        },
      },
      formDueNoticesPort: {
        save: async (notice) => {
          const noticeError = clientOf(notice.clientId)?.noticeError;
          if (noticeError) {
            throw noticeError;
          }

          const isSaved = notices.some(
            (saved) =>
              saved.clientId === notice.clientId &&
              saved.lastFormId === notice.lastFormId,
          );
          if (isSaved) {
            return "already-saved";
          }
          notices.push(notice);

          return "saved";
        },
      },
      formDueBellPort: {
        formDue: async (item) => {
          const bellError = clientOf(item.clientId)?.bellError;
          if (bellError) {
            throw bellError;
          }
          bellItems.push(item);
        },
      },
      formDueNoticeIncidentsPort: {
        noticeNotSaved: (incident) => {
          reported.push(incident);
        },
      },
      clockPort: { now: () => clock.at },
      unitOfWork: async (work) => {
        steps.push("unit of work begins");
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

describe("SaveFormDueNoticesUseCase", () => {
  it.each([
    ["2026-12-17T10:00:00.000Z", 0],
    ["2026-12-18T05:59:00.000Z", 0],
    ["2026-12-18T06:00:00.000Z", 1],
    ["2026-12-20T21:59:00.000Z", 1],
    ["2026-12-20T22:00:00.000Z", 0],
  ])("at %s saves %i notices", async (instant, count) => {
    // arrange
    const { saveFormDueNoticesUseCase, clock, notices, bellItems } =
      createSaveFormDueNotices();
    clock.at = new Date(instant);

    // act
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(notices).toEqual(
      Array(count).fill({
        clientId: ANA.id,
        lastFormId: null,
        noticedAt: new Date(instant),
      }),
    );
    expect(bellItems).toEqual(
      Array(count).fill({
        clientId: ANA.id,
        lastFormId: null,
        at: new Date(instant),
      }),
    );
  });

  it("holds no client's sends apart before her 8:00 or before her first due day", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, clock, steps } =
      createSaveFormDueNotices();

    // act
    clock.at = new Date("2026-12-17T10:00:00.000Z");
    await saveFormDueNoticesUseCase.execute();
    clock.at = new Date("2026-12-18T05:59:00.000Z");
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(steps).toEqual([]);
  });

  it("holds her sends apart before it reads anything else about her form", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, steps } = createSaveFormDueNotices();

    // act
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(steps).toEqual([
      "unit of work begins",
      `hold sends of ${ANA.id}`,
      `read coaching end of ${ANA.id}`,
      `read next weekly call of ${ANA.id}`,
    ]);
  });

  it("tells clients in two zones each from their own 8:00", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, clock, notices } =
      createSaveFormDueNotices([ANA, MARIA]);
    const eightInLondon = new Date("2026-12-18T08:00:00.000Z");

    // act
    await saveFormDueNoticesUseCase.execute();
    const toldAtEightInBucharest = notices.map(({ clientId }) => clientId);
    clock.at = new Date("2026-12-18T07:59:00.000Z");
    await saveFormDueNoticesUseCase.execute();
    const toldBeforeEightInLondon = notices.map(({ clientId }) => clientId);
    clock.at = eightInLondon;
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(toldAtEightInBucharest).toEqual([ANA.id]);
    expect(toldBeforeEightInLondon).toEqual([ANA.id]);
    expect(notices).toEqual([
      {
        clientId: ANA.id,
        lastFormId: null,
        noticedAt: EIGHT_IN_BUCHAREST_ON_THE_DUE_DAY,
      },
      { clientId: MARIA.id, lastFormId: null, noticedAt: eightInLondon },
    ]);
  });

  it("counts her days in her time zone, not in UTC", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, clock, notices } =
      createSaveFormDueNotices([
        { id: "client-in-la", timeZone: "America/Los_Angeles" },
      ]);

    // act
    clock.at = new Date("2026-12-18T07:00:00.000Z");
    await saveFormDueNoticesUseCase.execute();
    const savedLateOnHer13thDay = notices.length;
    clock.at = new Date("2026-12-18T16:00:00.000Z");
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(savedLateOnHer13thDay).toBe(0);
    expect(notices).toHaveLength(1);
  });

  it("saves nothing more on a second run", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, clock, notices, bellItems } =
      createSaveFormDueNotices();
    await saveFormDueNoticesUseCase.execute();

    // act
    clock.at = new Date("2026-12-18T06:05:00.000Z");
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(notices).toHaveLength(1);
    expect(bellItems).toHaveLength(1);
  });

  it("saves a new notice 14 days after a form she sent, naming that form", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, clock, sentForms, notices, bellItems } =
      createSaveFormDueNotices();
    await saveFormDueNoticesUseCase.execute();
    sentForms.set(ANA.id, [
      formSent({
        id: "form-1",
        planWeek: 3,
        sentAt: "2026-12-18T22:30:00.000Z",
      }),
    ]);
    const eightOnHer14thDaySince = new Date("2027-01-02T06:00:00.000Z");

    // act
    clock.at = new Date("2027-01-01T10:00:00.000Z");
    await saveFormDueNoticesUseCase.execute();
    const savedOnHer13thDaySince = notices.length;
    clock.at = eightOnHer14thDaySince;
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(savedOnHer13thDaySince).toBe(1);
    expect(notices).toEqual([
      {
        clientId: ANA.id,
        lastFormId: null,
        noticedAt: EIGHT_IN_BUCHAREST_ON_THE_DUE_DAY,
      },
      {
        clientId: ANA.id,
        lastFormId: "form-1",
        noticedAt: eightOnHer14thDaySince,
      },
    ]);
    expect(bellItems).toEqual([
      {
        clientId: ANA.id,
        lastFormId: null,
        at: EIGHT_IN_BUCHAREST_ON_THE_DUE_DAY,
      },
      { clientId: ANA.id, lastFormId: "form-1", at: eightOnHer14thDaySince },
    ]);
  });

  it("saves nothing while her turn's form is sent for a weekly call that has not started, and saves one after it starts", async () => {
    // arrange
    const callStartsAt = new Date("2026-12-20T15:00:00.000Z");
    const { saveFormDueNoticesUseCase, clock, sentForms, notices } =
      createSaveFormDueNotices([
        {
          ...ANA,
          weeklyCalls: [{ id: "call-20-dec", startsAt: callStartsAt }],
        },
      ]);
    sentForms.set(ANA.id, [
      formSent({
        id: "form-1",
        planWeek: 1,
        weeklyCallId: "call-20-dec",
        sentAt: "2026-12-04T13:00:00.000Z",
      }),
    ]);

    // act
    clock.at = new Date("2026-12-20T14:59:00.000Z");
    await saveFormDueNoticesUseCase.execute();
    const savedBeforeTheCall = notices.length;
    clock.at = callStartsAt;
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(savedBeforeTheCall).toBe(0);
    expect(notices).toEqual([
      { clientId: ANA.id, lastFormId: "form-1", noticedAt: callStartsAt },
    ]);
  });

  it("saves nothing once her coaching has ended", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, notices, bellItems, reported } =
      createSaveFormDueNotices([{ ...ANA, coachingEnded: true }]);

    // act
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(notices).toEqual([]);
    expect(bellItems).toEqual([]);
    expect(reported).toEqual([]);
  });

  it("records the bell item only when the notice was saved", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, notices, bellItems } =
      createSaveFormDueNotices();
    const savedByAnotherCopy = {
      clientId: ANA.id,
      lastFormId: null,
      noticedAt: new Date("2026-12-18T06:00:00.000Z"),
    };
    notices.push(savedByAnotherCopy);

    // act
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(notices).toEqual([savedByAnotherCopy]);
    expect(bellItems).toEqual([]);
  });

  it("skips a client whose record is gone, and reports nothing", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, notices, reported, steps } =
      createSaveFormDueNotices([{ ...ANA, recordGone: true }]);

    // act
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(notices).toEqual([]);
    expect(reported).toEqual([]);
    expect(steps).toEqual([]);
  });

  it("reports a client it could not handle and still tells the next one", async () => {
    // arrange
    const recordError = new Error("Her client record could not be read.");
    const { saveFormDueNoticesUseCase, notices, bellItems, reported, clock } =
      createSaveFormDueNotices([{ ...ANA, recordError }, MARIA]);
    clock.at = new Date("2026-12-18T08:00:00.000Z");

    // act
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(reported).toEqual([{ clientId: ANA.id, cause: recordError }]);
    expect(notices).toEqual([
      { clientId: MARIA.id, lastFormId: null, noticedAt: clock.at },
    ]);
    expect(bellItems).toEqual([
      { clientId: MARIA.id, lastFormId: null, at: clock.at },
    ]);
  });

  it("keeps no notice when the bell item fails", async () => {
    // arrange
    const bellError = new Error("The bell item could not be recorded.");
    const { saveFormDueNoticesUseCase, errorsLeavingUnitOfWork, reported } =
      createSaveFormDueNotices([{ ...ANA, bellError }]);

    // act
    await saveFormDueNoticesUseCase.execute();

    // assert
    expect(errorsLeavingUnitOfWork).toEqual([bellError]);
    expect(reported).toEqual([{ clientId: ANA.id, cause: bellError }]);
  });

  it("reports no notice unsaved when every due notice is saved", async () => {
    // arrange
    const { saveFormDueNoticesUseCase, clock, notices } =
      createSaveFormDueNotices([ANA, MARIA]);
    clock.at = new Date("2026-12-18T08:00:00.000Z");

    // act
    const report = await saveFormDueNoticesUseCase.execute();

    // assert
    expect(notices).toHaveLength(2);
    expect(report).toEqual({ noticesNotSaved: 0 });
  });

  it("counts each client whose notice could not be saved", async () => {
    // arrange
    const noticeError = new Error("The notice could not be saved.");
    const ioana: Client = { id: "client-ioana", timeZone: "Europe/Bucharest" };
    const { saveFormDueNoticesUseCase, clock, notices, reported } =
      createSaveFormDueNotices([
        { ...ANA, noticeError },
        MARIA,
        { ...ioana, noticeError },
      ]);
    clock.at = new Date("2026-12-18T08:00:00.000Z");

    // act
    const report = await saveFormDueNoticesUseCase.execute();

    // assert
    expect(report).toEqual({ noticesNotSaved: 2 });
    expect(reported).toEqual([
      { clientId: ANA.id, cause: noticeError },
      { clientId: ioana.id, cause: noticeError },
    ]);
    expect(notices.map(({ clientId }) => clientId)).toEqual([MARIA.id]);
  });

  it("counts a client whose bell item could not be written", async () => {
    // arrange
    const bellError = new Error("The bell item could not be recorded.");
    const { saveFormDueNoticesUseCase, clock } = createSaveFormDueNotices([
      { ...ANA, bellError },
      MARIA,
    ]);
    clock.at = new Date("2026-12-18T08:00:00.000Z");

    // act
    const report = await saveFormDueNoticesUseCase.execute();

    // assert
    expect(report).toEqual({ noticesNotSaved: 1 });
  });
});
