import { describe, expect, it } from "vitest";

import {
  checkInFormStandingOf,
  isCheckInFormDue,
  type CheckInFormFactsView,
} from "./own-check-in-form";

const LATE_ON_10_DECEMBER: CheckInFormFactsView = {
  state: "form",
  now: "2026-12-10T22:30:00.000Z",
  dayOne: "2026-12-04T12:00:00.000Z",
  nextWeeklyCall: null,
  sentForms: [
    { weeklyCallId: null, planWeek: 1, sentAt: "2026-12-05T12:00:00.000Z" },
  ],
};

describe("checkInFormStandingOf", () => {
  it("reads her turn as open in Europe/Bucharest at 22:30 UTC on 10 December although plan week 1 holds a form", () => {
    // arrange
    const facts = LATE_ON_10_DECEMBER;

    // act
    const standing = checkInFormStandingOf(facts, "Europe/Bucharest");

    // assert
    expect(standing).toEqual({ status: "open" });
  });

  it("reads the same facts as sent in UTC, with 11 December as the day she can send again", () => {
    // arrange
    const facts = LATE_ON_10_DECEMBER;

    // act
    const standing = checkInFormStandingOf(facts, "UTC");

    // assert
    expect(standing).toEqual({
      status: "sent",
      nextSend: { kind: "plan-week", day: "2026-12-11" },
    });
  });

  it("reads her turn against her next weekly call whatever the time zone", () => {
    // arrange
    const sentForTheCall: CheckInFormFactsView = {
      ...LATE_ON_10_DECEMBER,
      nextWeeklyCall: {
        id: "call-14-december",
        startsAt: "2026-12-14T08:00:00.000Z",
      },
      sentForms: [
        {
          weeklyCallId: "call-14-december",
          planWeek: 1,
          sentAt: "2026-12-05T12:00:00.000Z",
        },
      ],
    };
    const sentForAnotherCall: CheckInFormFactsView = {
      ...sentForTheCall,
      sentForms: [
        {
          weeklyCallId: "call-7-december",
          planWeek: 1,
          sentAt: "2026-12-05T12:00:00.000Z",
        },
      ],
    };

    // act
    const standings = ["UTC", "Europe/Bucharest", "America/Los_Angeles"].map(
      (timeZone) => [
        checkInFormStandingOf(sentForTheCall, timeZone),
        checkInFormStandingOf(sentForAnotherCall, timeZone),
      ],
    );

    // assert
    expect(standings).toEqual(
      standings.map(() => [
        {
          status: "sent",
          nextSend: { kind: "weekly-call", at: "2026-12-14T08:00:00.000Z" },
        },
        { status: "open" },
      ]),
    );
  });

  it("counts an unknown time zone as UTC", () => {
    // arrange
    const facts = LATE_ON_10_DECEMBER;

    // act
    const standing = checkInFormStandingOf(facts, "Nowhere/Zone");

    // assert
    expect(standing).toEqual(checkInFormStandingOf(facts, "UTC"));
  });

  it("reads a zone written in another letter case as the zone itself", () => {
    // arrange
    const facts = LATE_ON_10_DECEMBER;

    // act
    const standing = checkInFormStandingOf(facts, "europe/bucharest");

    // assert
    expect(standing).toEqual({ status: "open" });
  });

  it("counts plan weeks across the daylight-saving change in her zone by her calendar days", () => {
    // arrange
    const facts: CheckInFormFactsView = {
      state: "form",
      now: "2027-04-01T21:30:00.000Z",
      dayOne: "2027-03-26T10:00:00.000Z",
      nextWeeklyCall: null,
      sentForms: [
        { weeklyCallId: null, planWeek: 1, sentAt: "2027-03-27T12:00:00.000Z" },
      ],
    };
    const anHourEarlier = { ...facts, now: "2027-04-01T20:30:00.000Z" };

    // act
    const atMidnightPast = checkInFormStandingOf(facts, "Europe/Bucharest");
    const beforeMidnight = checkInFormStandingOf(
      anHourEarlier,
      "Europe/Bucharest",
    );

    // assert
    expect(atMidnightPast).toEqual({ status: "open" });
    expect(beforeMidnight).toEqual({
      status: "sent",
      nextSend: { kind: "plan-week", day: "2027-04-02" },
    });
  });
});

describe("isCheckInFormDue", () => {
  const NONE_SENT: CheckInFormFactsView = {
    state: "form",
    dayOne: "2026-12-04T12:00:00.000Z",
    now: "2026-12-17T22:30:00.000Z",
    nextWeeklyCall: null,
    sentForms: [],
  };

  it("makes a form due at midnight in her zone", () => {
    // arrange
    const facts = NONE_SENT;

    // act
    const inBucharest = isCheckInFormDue(facts, "Europe/Bucharest");
    const inUtc = isCheckInFormDue(facts, "UTC");

    // assert
    expect(inBucharest).toBe(true);
    expect(inUtc).toBe(false);
  });

  it("reads the day she sent her last form in her zone", () => {
    // arrange
    const facts: CheckInFormFactsView = {
      ...NONE_SENT,
      now: "2026-12-24T12:00:00.000Z",
      sentForms: [
        {
          weeklyCallId: null,
          planWeek: 1,
          sentAt: "2026-12-10T22:30:00.000Z",
        },
      ],
    };

    // act
    const inBucharest = isCheckInFormDue(facts, "Europe/Bucharest");
    const inUtc = isCheckInFormDue(facts, "UTC");

    // assert
    expect(inBucharest).toBe(false);
    expect(inUtc).toBe(true);
  });

  it("makes no form due while her next weekly call's form is sent, however long ago, and makes one due once that call has passed", () => {
    // arrange
    const sentForHerNextCall: CheckInFormFactsView = {
      ...NONE_SENT,
      now: "2026-12-29T12:00:00.000Z",
      nextWeeklyCall: { id: "call-a", startsAt: "2026-12-30T08:00:00.000Z" },
      sentForms: [
        {
          weeklyCallId: "call-a",
          planWeek: 2,
          sentAt: "2026-12-14T10:00:00.000Z",
        },
      ],
    };
    const onceThatCallHasPassed: CheckInFormFactsView = {
      ...sentForHerNextCall,
      now: "2026-12-31T12:00:00.000Z",
      nextWeeklyCall: { id: "call-b", startsAt: "2027-01-06T08:00:00.000Z" },
    };

    // act
    const beforeTheCall = isCheckInFormDue(sentForHerNextCall, "UTC");
    const afterTheCall = isCheckInFormDue(onceThatCallHasPassed, "UTC");

    // assert
    expect(beforeTheCall).toBe(false);
    expect(afterTheCall).toBe(true);
  });

  it("counts calendar days across the change to summer time", () => {
    // arrange
    const facts = { ...NONE_SENT, dayOne: "2027-03-20T10:00:00.000Z" };

    // act
    const beforeMidnight = isCheckInFormDue(
      { ...facts, now: "2027-04-02T20:30:00.000Z" },
      "Europe/Bucharest",
    );
    const pastMidnight = isCheckInFormDue(
      { ...facts, now: "2027-04-02T21:30:00.000Z" },
      "Europe/Bucharest",
    );

    // assert
    expect(beforeMidnight).toBe(false);
    expect(pastMidnight).toBe(true);
  });
});
