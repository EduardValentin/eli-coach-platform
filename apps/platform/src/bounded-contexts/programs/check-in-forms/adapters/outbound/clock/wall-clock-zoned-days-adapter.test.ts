import { describe, expect, it } from "vitest";

import { WallClockZonedDaysAdapter } from "./wall-clock-zoned-days-adapter";

const LATE_EVENING_IN_LONDON = new Date("2026-12-10T22:30:00.000Z");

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
    expect(day?.toIsoDate()).toBe("2026-12-11");
  });

  it("reads the day of the same instant west of UTC, still the earlier day there", () => {
    // arrange
    const wallClockZonedDaysAdapter = new WallClockZonedDaysAdapter();

    // act
    const day = wallClockZonedDaysAdapter.dayOf(
      LATE_EVENING_IN_LONDON,
      "America/Los_Angeles",
    );

    // assert
    expect(day?.toIsoDate()).toBe("2026-12-10");
  });

  it("counts a plan week across the daylight-saving change in her zone as seven calendar days", () => {
    // arrange
    const wallClockZonedDaysAdapter = new WallClockZonedDaysAdapter();
    const dayInBucharest = (instant: string) => {
      const day = wallClockZonedDaysAdapter.dayOf(
        new Date(instant),
        "Europe/Bucharest",
      );

      if (!day) {
        throw new Error("Europe/Bucharest is a known zone.");
      }

      return day;
    };

    // act
    const dayOne = dayInBucharest("2027-03-26T10:00:00.000Z");
    const lastEveningOfWeekOne = dayInBucharest("2027-04-01T20:30:00.000Z");
    const firstMinutesOfWeekTwo = dayInBucharest("2027-04-01T21:30:00.000Z");

    // assert
    expect(dayOne.daysUntil(lastEveningOfWeekOne)).toBe(6);
    expect(dayOne.daysUntil(firstMinutesOfWeekTwo)).toBe(7);
    expect(firstMinutesOfWeekTwo.toIsoDate()).toBe("2027-04-02");
  });

  it("reads a zone written in another letter case as the zone itself", () => {
    // arrange
    const wallClockZonedDaysAdapter = new WallClockZonedDaysAdapter();

    // act
    const [lowerCase, mixedCase, canonical] = [
      "europe/bucharest",
      "eUrOpE/bUcHaReSt",
      "Europe/Bucharest",
    ].map((timeZone) =>
      wallClockZonedDaysAdapter.dayOf(LATE_EVENING_IN_LONDON, timeZone),
    );

    // assert
    expect(canonical?.toIsoDate()).toBe("2026-12-11");
    expect(lowerCase?.toIsoDate()).toBe("2026-12-11");
    expect(mixedCase?.toIsoDate()).toBe("2026-12-11");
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
