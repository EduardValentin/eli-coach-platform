import { describe, expect, it } from "vitest";

import { WallClockZonedDaysAdapter } from "./wall-clock-zoned-days-adapter";

const LATE_EVENING_IN_LONDON = new Date("2026-12-04T23:30:00.000Z");

describe("WallClockZonedDaysAdapter.dayOf", () => {
  it("reads the day of an instant east of UTC, already the next day there", () => {
    // arrange
    const wallClockZonedDaysAdapter = new WallClockZonedDaysAdapter();

    // act
    const day = wallClockZonedDaysAdapter.dayOf(
      LATE_EVENING_IN_LONDON,
      "Europe/Bucharest",
    );

    // assert
    expect(day?.parts()).toEqual({ year: 2026, month: 12, day: 5 });
  });

  it("reads the day of the same instant west of UTC, still the earlier day there", () => {
    // arrange
    const wallClockZonedDaysAdapter = new WallClockZonedDaysAdapter();

    // act
    const day = wallClockZonedDaysAdapter.dayOf(
      LATE_EVENING_IN_LONDON,
      "America/New_York",
    );

    // assert
    expect(day?.parts()).toEqual({ year: 2026, month: 12, day: 4 });
  });

  it("answers nothing for a time zone the runtime does not know", () => {
    // arrange
    const wallClockZonedDaysAdapter = new WallClockZonedDaysAdapter();

    // act
    const day = wallClockZonedDaysAdapter.dayOf(
      LATE_EVENING_IN_LONDON,
      "Nowhere/Zone",
    );

    // assert
    expect(day).toBeNull();
  });
});
