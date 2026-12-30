import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";
import { CycleEstimate } from "./cycle-estimate";
import { CYCLE_PHASES, type CyclePhase } from "./cycle-phase-port";

const START = CalendarDay.of(2026, 12, 1);

function daysByPhase(cycleLengthDays: number): Record<CyclePhase, string> {
  const details = { lastPeriodStart: START.toIso(), cycleLengthDays };
  const days = Array.from({ length: cycleLengthDays }, (_, index) =>
    new CycleEstimate().cycleDayOn(details, START.addDays(index))!,
  );
  const spans = CYCLE_PHASES.map((phase) => {
    const inPhase = days.filter((day) => day.phase === phase);
    const span = inPhase.length
      ? `${inPhase[0].day}-${inPhase[inPhase.length - 1].day}`
      : "";

    return [phase, span];
  });

  return Object.fromEntries(spans) as Record<CyclePhase, string>;
}

describe("CycleEstimate", () => {
  it.each([
    [28, "1-5", "6-11", "12-14", "15-28"],
    [22, "1-5", "", "6-8", "9-22"],
    [20, "1-5", "", "6-6", "7-20"],
    [19, "1-5", "", "", "6-19"],
    [15, "1-1", "", "", "2-15"],
  ])(
    "splits a cycle of %i days",
    (length, menstrual, follicular, ovulatory, luteal) => {
      // act
      const spans = daysByPhase(length);

      // assert
      expect(spans).toEqual({ menstrual, follicular, ovulatory, luteal });
    },
  );

  it("gives the cycle day and phase on a date", () => {
    // arrange
    const details = { lastPeriodStart: "2026-12-09", cycleLengthDays: 28 };

    // act
    const cycleDay = new CycleEstimate().cycleDayOn(
      details,
      CalendarDay.of(2026, 12, 28),
    );

    // assert
    expect(cycleDay).toEqual({ day: 20, phase: "luteal" });
  });

  it("repeats the cycle after its last day and before the start", () => {
    // arrange
    const details = { lastPeriodStart: START.toIso(), cycleLengthDays: 28 };
    const estimate = new CycleEstimate();

    // act
    const after = estimate.cycleDayOn(details, START.addDays(28));
    const before = estimate.cycleDayOn(details, START.addDays(-1));

    // assert
    expect(after).toEqual({ day: 1, phase: "menstrual" });
    expect(before).toEqual({ day: 28, phase: "luteal" });
  });

  it.each([
    ["no details", null],
    [
      "a cycle length that is not allowed",
      { lastPeriodStart: "2026-12-09", cycleLengthDays: 14 },
    ],
    [
      "a start that is not a real day",
      { lastPeriodStart: "2026-02-30", cycleLengthDays: 28 },
    ],
  ])("gives no cycle day for %s", (_, details) => {
    // act
    const cycleDay = new CycleEstimate().cycleDayOn(details, START);

    // assert
    expect(cycleDay).toBeNull();
  });

  it.each([
    [15, true],
    [90, true],
    [14, false],
    [91, false],
    [28.5, false],
  ])("says whether a cycle of %s days is allowed", (days, allowed) => {
    // act
    const result = CycleEstimate.allowsCycleLength(days);

    // assert
    expect(result).toBe(allowed);
  });
});
