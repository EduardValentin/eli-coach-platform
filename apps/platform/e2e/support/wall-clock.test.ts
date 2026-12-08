import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WallClock } from "./wall-clock";

const BOUNDARY_INSTANTS = [
  ["23:30 Europe/Bucharest", "2026-11-10T21:30:00Z"],
  ["00:15 Europe/Bucharest", "2026-11-10T22:15:00Z"],
  ["06:00 Europe/Bucharest", "2026-11-10T04:00:00Z"],
  ["21:00 Europe/Bucharest", "2026-11-10T19:00:00Z"],
  ["the last day of a month", "2026-11-30T21:30:00Z"],
  ["the evening before the October 2026 clock change", "2026-10-24T20:30:00Z"],
  ["03:30 before the October 2026 clocks go back", "2026-10-25T00:30:00Z"],
  ["03:30 after the October 2026 clocks go back", "2026-10-25T01:30:00Z"],
  ["the evening before the March 2027 clock change", "2027-03-27T21:30:00Z"],
  ["04:30 after the March 2027 clocks go forward", "2027-03-28T01:30:00Z"],
] as const;

describe("WallClock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(BOUNDARY_INSTANTS)(
    "keeps the instant the test started at %s while time passes",
    (_name, start) => {
      // arrange
      vi.setSystemTime(new Date(start));
      const clock = new WallClock();

      // act
      vi.setSystemTime(new Date(new Date(start).getTime() + 3 * 3_600_000));

      // assert
      expect(clock.testStartedAt).toEqual(new Date(start));
    },
  );

  it.each(BOUNDARY_INSTANTS)(
    "reads a fresh instant after the clock moved on from %s",
    (_name, start) => {
      // arrange
      vi.setSystemTime(new Date(start));
      const clock = new WallClock();
      const later = new Date(new Date(start).getTime() + 45 * 60_000);

      // act
      vi.setSystemTime(later);
      const reading = clock.read();

      // assert
      expect(reading).toEqual(later);
    },
  );

  it("hands out a new date on every reading", () => {
    // arrange
    const clock = new WallClock();

    // act
    const first = clock.read();
    const second = clock.read();

    // assert
    expect(first).not.toBe(second);
  });
});
