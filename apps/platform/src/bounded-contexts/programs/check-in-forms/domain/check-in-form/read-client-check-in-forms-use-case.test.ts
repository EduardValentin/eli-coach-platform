import { describe, expect, it } from "vitest";

import { WallClockZonedDaysAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clock/wall-clock-zoned-days-adapter";

import type { SentForm, WeeklyCall } from "./form-turn";
import {
  type FormExpectation,
  ReadClientCheckInFormsUseCase,
} from "./read-client-check-in-forms-use-case";

const NOW = new Date("2026-12-24T10:00:00.000Z");
const DAY_ONE = new Date("2026-10-15T09:00:00.000Z");
const CALL_AHEAD: WeeklyCall = {
  id: "call-ahead",
  startsAt: new Date("2026-12-28T08:00:00.000Z"),
};

type Facts = {
  timeZone: string | null;
  dayOne: Date | null;
  sentForms: SentForm[];
  nextWeeklyCall: WeeklyCall | null;
  coachingEnded: boolean;
  now: Date;
};

function sentAt(moment: string, weeklyCallId: string | null = null): SentForm {
  return {
    id: `form-${moment}`,
    sendId: `send-${moment}`,
    weeklyCallId,
    planWeek: 1,
    sentAt: new Date(moment),
  };
}

function createUseCase(given: Partial<Facts>) {
  const facts: Facts = {
    timeZone: "Europe/Bucharest",
    dayOne: DAY_ONE,
    sentForms: [],
    nextWeeklyCall: null,
    coachingEnded: false,
    now: NOW,
    ...given,
  };

  return new ReadClientCheckInFormsUseCase({
    clientTimeZonePort: { timeZoneOf: async () => facts.timeZone },
    publishedProgramPort: {
      findFor: async () =>
        facts.dayOne && { programId: "program-1", dayOne: facts.dayOne },
    },
    weeklyCallsPort: { nextAfter: async () => facts.nextWeeklyCall },
    coachingEndedPort: { hasEnded: async () => facts.coachingEnded },
    checkInFormsPort: {
      listSent: async () => facts.sentForms,
      listSentMomentsOf: async () =>
        facts.sentForms
          .map((form) => ({ id: form.id, sentAt: form.sentAt }))
          .sort((one, other) => other.sentAt.getTime() - one.sentAt.getTime()),
    },
    zonedDaysPort: new WallClockZonedDaysAdapter(),
    clockPort: { now: () => facts.now },
  });
}

async function expectationOf(given: Partial<Facts>) {
  const reading = await createUseCase(given).execute({ clientId: "client-1" });

  return reading.status === "forms" ? shown(reading.expectation) : reading;
}

function shown(expectation: FormExpectation) {
  return "day" in expectation
    ? { ...expectation, day: expectation.day.toIsoDate() }
    : expectation;
}

describe("ReadClientCheckInFormsUseCase", () => {
  it("answers an unknown client as such", async () => {
    // arrange
    const readClientCheckInFormsUseCase = createUseCase({ timeZone: null });

    // act
    const reading = await readClientCheckInFormsUseCase.execute({
      clientId: "client-1",
    });

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
  });

  const lateOnTheNinth = {
    sentForms: [sentAt("2026-12-09T22:30:00.000Z")],
    now: new Date("2026-12-23T22:30:00.000Z"),
  };

  it.each<{ name: string; given: Partial<Facts>; expected: object }>([
    {
      name: "awaits her program while none is published",
      given: { dayOne: null },
      expected: { status: "awaiting-program" },
    },
    {
      name: "names the day the first form is due while it is ahead",
      given: { dayOne: new Date("2026-12-24T08:00:00.000Z") },
      expected: { status: "first-due-on", day: "2027-01-07" },
    },
    {
      name: "has the first form due since the 14th day after day 1",
      given: {},
      expected: { status: "due-since", day: "2026-10-29" },
    },
    {
      name: "has nothing due within 14 days of her last form",
      given: { sentForms: [sentAt("2026-12-16T10:00:00.000Z")] },
      expected: { status: "nothing-due" },
    },
    {
      name: "has nothing due while the call she sent a form for is ahead",
      given: {
        sentForms: [sentAt("2026-12-08T10:00:00.000Z", CALL_AHEAD.id)],
        nextWeeklyCall: CALL_AHEAD,
      },
      expected: { status: "nothing-due" },
    },
    {
      name: "counts the days in her zone when it is ahead of UTC",
      given: lateOnTheNinth,
      expected: { status: "due-since", day: "2026-12-24" },
    },
    {
      name: "counts the days in her zone when it is behind UTC",
      given: { ...lateOnTheNinth, timeZone: "America/New_York" },
      expected: { status: "due-since", day: "2026-12-23" },
    },
    {
      name: "counts the days in UTC when the runtime does not know her zone",
      given: { ...lateOnTheNinth, timeZone: "Mars/Olympus" },
      expected: { status: "due-since", day: "2026-12-23" },
    },
  ])("$name", async ({ given, expected }) => {
    // arrange
    const facts = given;

    // act
    const expectation = await expectationOf(facts);

    // assert
    expect(expectation).toEqual(expected);
  });

  it("lists her forms newest first beside the day one is due since", async () => {
    // arrange
    const older = sentAt("2026-11-24T10:00:00.000Z");
    const latest = sentAt("2026-12-08T10:00:00.000Z");
    const readClientCheckInFormsUseCase = createUseCase({
      sentForms: [older, latest],
    });

    // act
    const reading = await readClientCheckInFormsUseCase.execute({
      clientId: "client-1",
    });

    // assert
    expect(reading).toMatchObject({
      status: "forms",
      forms: [
        { id: latest.id, sentAt: latest.sentAt },
        { id: older.id, sentAt: older.sentAt },
      ],
    });
    expect(reading.status === "forms" && shown(reading.expectation)).toEqual({
      status: "due-since",
      day: "2026-12-22",
    });
  });

  it.each([
    { name: "her past forms", sentForms: [sentAt("2026-12-08T10:00:00.000Z")] },
    { name: "no forms", sentForms: [] },
  ])(
    "has nothing due once her coaching ended, with $name",
    async ({ sentForms }) => {
      // arrange
      const readClientCheckInFormsUseCase = createUseCase({
        coachingEnded: true,
        sentForms,
      });

      // act
      const reading = await readClientCheckInFormsUseCase.execute({
        clientId: "client-1",
      });

      // assert
      expect(reading).toEqual({
        status: "forms",
        forms: sentForms.map(({ id, sentAt }) => ({ id, sentAt })),
        expectation: { status: "nothing-due" },
      });
    },
  );
});
