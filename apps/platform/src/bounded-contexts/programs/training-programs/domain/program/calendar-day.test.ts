import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";

describe("CalendarDay", () => {
  it("adds days across a month end and a year end", () => {
    // arrange
    const day = CalendarDay.of(2026, 12, 4);

    // act
    const parts = [
      day.addDays(27).parts(),
      day.addDays(28).parts(),
      day.addDays(-4).parts(),
      day.addDays(-5).parts(),
    ];

    // assert
    expect(parts).toEqual([
      { year: 2026, month: 12, day: 31 },
      { year: 2027, month: 1, day: 1 },
      { year: 2026, month: 11, day: 30 },
      { year: 2026, month: 11, day: 29 },
    ]);
  });

  it("counts the days to another day, both ways", () => {
    // arrange
    const first = CalendarDay.of(2026, 12, 4);
    const second = CalendarDay.of(2027, 2, 18);

    // act
    const counts = [first.daysUntil(second), second.daysUntil(first)];

    // assert
    expect(counts).toEqual([76, -76]);
  });

  it("names Friday 4 December 2026 as fri and the days after it in turn", () => {
    // arrange
    const friday = CalendarDay.of(2026, 12, 4);

    // act
    const weekdays = [0, 1, 2, 3, 4, 5, 6].map((count) =>
      friday.addDays(count).weekday(),
    );

    // assert
    expect(weekdays).toEqual(["fri", "sat", "sun", "mon", "tue", "wed", "thu"]);
  });

  it("compares with another day", () => {
    // arrange
    const earlier = CalendarDay.of(2026, 12, 4);
    const later = CalendarDay.of(2026, 12, 5);

    // act
    const comparisons = [
      earlier.compareTo(later),
      later.compareTo(earlier),
      earlier.compareTo(CalendarDay.of(2026, 12, 4)),
    ];

    // assert
    expect(comparisons).toEqual([-1, 1, 0]);
  });

  it("refuses a day that is not on the calendar", () => {
    // act
    const build = () => CalendarDay.of(2026, 2, 30);

    // assert
    expect(build).toThrow(RangeError);
  });

  it("reads a day written as YYYY-MM-DD", () => {
    // act
    const parts = CalendarDay.fromIso("2026-12-09")?.parts();

    // assert
    expect(parts).toEqual({ year: 2026, month: 12, day: 9 });
  });

  it.each(["2026-02-30", "2026-1-1", "", "2026-12-09T00:00"])(
    "reads no day from %j",
    (text) => {
      // act
      const day = CalendarDay.fromIso(text);

      // assert
      expect(day).toBeNull();
    },
  );

  it("writes itself as YYYY-MM-DD", () => {
    // act
    const text = CalendarDay.of(2026, 1, 5).toIso();

    // assert
    expect(text).toBe("2026-01-05");
  });
});
