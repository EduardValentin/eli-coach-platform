import { describe, expect, it } from "vitest";

import {
  checkInFormStandingOf,
  type CheckInFormFactsView,
} from "./own-check-in-form";

const LATE_ON_10_DECEMBER: CheckInFormFactsView = {
  state: "form",
  now: "2026-12-10T22:30:00.000Z",
  dayOne: "2026-12-04T12:00:00.000Z",
  nextWeeklyCall: null,
  sentForms: [{ weeklyCallId: null, planWeek: 1 }],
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
      sentForms: [{ weeklyCallId: "call-14-december", planWeek: 1 }],
    };
    const sentForAnotherCall: CheckInFormFactsView = {
      ...sentForTheCall,
      sentForms: [{ weeklyCallId: "call-7-december", planWeek: 1 }],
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
      sentForms: [{ weeklyCallId: null, planWeek: 1 }],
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
