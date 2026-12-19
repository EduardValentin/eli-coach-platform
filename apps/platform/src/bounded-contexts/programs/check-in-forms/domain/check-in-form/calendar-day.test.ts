import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";

describe("CalendarDay", () => {
  it("counts the days between two days across a month end", () => {
    // arrange
    const first = CalendarDay.of(2026, 11, 27);
    const second = CalendarDay.of(2026, 12, 4);

    // act
    const counts = [first.daysUntil(second), second.daysUntil(first)];

    // assert
    expect(counts).toEqual([7, -7]);
  });

  it("adds days across a year end", () => {
    // arrange
    const day = CalendarDay.of(2026, 12, 28);

    // act
    const later = day.addDays(7);

    // assert
    expect(later.toIsoDate()).toBe("2027-01-04");
  });

  it("refuses a date that does not exist", () => {
    // arrange
    const thirtiethOfFebruary = { year: 2026, month: 2, day: 30 };

    // act
    const build = () =>
      CalendarDay.of(
        thirtiethOfFebruary.year,
        thirtiethOfFebruary.month,
        thirtiethOfFebruary.day,
      );

    // assert
    expect(build).toThrow(RangeError);
  });
});
