import { describe, expect, it } from "vitest";

import { lastPeriodStartOf } from "./submitted-clients";

describe("lastPeriodStartOf", () => {
  it.each([
    ["23:30 Europe/Bucharest", "2026-11-10T21:30:00Z", "2026-10-31"],
    ["00:15 Europe/Bucharest", "2026-11-10T22:15:00Z", "2026-10-31"],
    ["06:00 Europe/Bucharest", "2026-11-10T04:00:00Z", "2026-10-31"],
    ["21:00 Europe/Bucharest", "2026-11-10T19:00:00Z", "2026-10-31"],
    ["the last day of a month", "2026-11-30T21:30:00Z", "2026-11-20"],
    ["the first day of a month", "2026-12-01T00:30:00Z", "2026-11-21"],
    [
      "the day before the October 2026 clock change",
      "2026-10-24T20:30:00Z",
      "2026-10-14",
    ],
    ["the October 2026 clock change", "2026-10-25T01:30:00Z", "2026-10-15"],
    [
      "the day before the March 2027 clock change",
      "2027-03-27T21:30:00Z",
      "2027-03-17",
    ],
    ["the March 2027 clock change", "2027-03-28T01:30:00Z", "2027-03-18"],
  ])("is ten UTC days before the submission at %s", (_name, at, expected) => {
    // arrange
    const submittedAt = new Date(at);

    // act
    const lastPeriodStart = lastPeriodStartOf(submittedAt);

    // assert
    expect(lastPeriodStart).toBe(expected);
  });
});
