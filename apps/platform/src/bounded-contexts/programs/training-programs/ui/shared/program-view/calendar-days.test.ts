import { describe, expect, it } from "vitest";

import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import { CalendarDay } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  calendarDayOf,
  datedRangeText,
  dayMonthText,
  dayRangeText,
  longDayMonthText,
  longRangeText,
  spokenRangeText,
} from "./calendar-days";

describe("the calendar day of an instant", () => {
  it("is the day the instant falls on in the viewer's time zone, so two zones can read different days", () => {
    // arrange
    const lateFriday = "2026-12-04T23:30:00.000Z";

    // act
    const inBucharest = calendarDayOf(lateFriday, "Europe/Bucharest");
    const inLosAngeles = calendarDayOf(lateFriday, "America/Los_Angeles");

    // assert
    expect(inBucharest.parts()).toEqual({ year: 2026, month: 12, day: 5 });
    expect(inLosAngeles.parts()).toEqual({ year: 2026, month: 12, day: 4 });
  });
});

describe("the wording of a calendar day", () => {
  it("names both months of a range that crosses the year, from the names it is given", () => {
    // arrange
    const first = CalendarDay.of(2026, 12, 28);
    const last = CalendarDay.of(2027, 1, 3);
    const { dates } = ENGLISH_DOCUMENT_WORDING;
    const upperCaseDates = {
      ...dates,
      months: dates.months.map((name) => name.toUpperCase()),
      shortMonths: dates.shortMonths.map((name) => name.toUpperCase()),
    };

    // act
    const english = longRangeText(first, last);
    const shouted = longRangeText(first, last, upperCaseDates);
    const shortShouted = dayRangeText(first, last, upperCaseDates);

    // assert
    expect(english).toBe("28\u00a0December\u00a0– 3\u00a0January");
    expect(shouted).toBe("28\u00a0DECEMBER\u00a0– 3\u00a0JANUARY");
    expect(shortShouted).toBe("28 DEC–3 JAN");
  });

  it("names both months of a range that crosses the year in Romanian, from the Romanian sheet", () => {
    // arrange
    const first = CalendarDay.of(2026, 12, 28);
    const last = CalendarDay.of(2027, 1, 3);
    const { dates } = documentWordingOf("ro");

    // act
    const text = longRangeText(first, last, dates);

    // assert
    expect(text).toBe("28\u00a0decembrie\u00a0– 3\u00a0ianuarie");
  });

  it("words a week cell's date as day and short month", () => {
    // act
    const text = dayMonthText(CalendarDay.of(2026, 12, 4));

    // assert
    expect(text).toBe("4 Dec");
  });

  it("words the plan's end as day and long month", () => {
    // act
    const text = longDayMonthText(CalendarDay.of(2027, 2, 18));

    // assert
    expect(text).toBe("18 February");
  });

  it("words a block's span inside one month with the month once", () => {
    // act
    const text = dayRangeText(
      CalendarDay.of(2026, 12, 4),
      CalendarDay.of(2026, 12, 31),
    );

    // assert
    expect(text).toBe("4–31 Dec");
  });

  it("words a block's span across months with both months", () => {
    // act
    const text = dayRangeText(
      CalendarDay.of(2027, 1, 1),
      CalendarDay.of(2027, 2, 11),
    );

    // assert
    expect(text).toBe("1 Jan–11 Feb");
  });

  it.each([
    [
      "one month",
      CalendarDay.of(2026, 12, 21),
      CalendarDay.of(2026, 12, 27),
      "21–27\u00a0Dec\u00a02026",
    ],
    [
      "two months",
      CalendarDay.of(2026, 11, 30),
      CalendarDay.of(2026, 12, 6),
      "30\u00a0Nov\u00a0– 6\u00a0Dec\u00a02026",
    ],
    [
      "two years",
      CalendarDay.of(2026, 12, 28),
      CalendarDay.of(2027, 1, 3),
      "28\u00a0Dec\u00a02026\u00a0– 3\u00a0Jan\u00a02027",
    ],
  ])(
    "words a week in %s with its year, breaking only after the dash",
    (_case, first, last, expected) => {
      // act
      const text = datedRangeText(first, last);

      // assert
      expect(text).toBe(expected);
    },
  );

  it("words a span for a screen reader with both ends spelled out", () => {
    // act
    const text = spokenRangeText(
      CalendarDay.of(2026, 12, 4),
      CalendarDay.of(2026, 12, 10),
    );

    // assert
    expect(text).toBe("4 Dec to 10 Dec");
  });
});
