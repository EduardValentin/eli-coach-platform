import { describe, expect, it } from "vitest";

import {
  nextMiddayUtcFrom,
  oldFirstFormMondayOf,
  shortDayMonthOf,
  weekdayDayMonthOf,
} from "./pinned-days";

describe("pinned days", () => {
  it("moves a morning to its own midday UTC and an afternoon to the next one", () => {
    // arrange
    const morning = new Date("2026-12-04T09:00:00.000Z");
    const afternoon = new Date("2026-12-04T15:00:00.000Z");

    // act
    const fromMorning = nextMiddayUtcFrom(morning);
    const fromAfternoon = nextMiddayUtcFrom(afternoon);

    // assert
    expect(fromMorning.toISOString()).toBe("2026-12-04T12:00:00.000Z");
    expect(fromAfternoon.toISOString()).toBe("2026-12-05T12:00:00.000Z");
  });

  it("finds 21 December as the old first form Monday of a plan published on Friday 4 December", () => {
    // arrange
    const publishedAt = new Date("2026-12-04T12:00:00.000Z");

    // act
    const monday = oldFirstFormMondayOf(publishedAt);

    // assert
    expect(monday.toISOString()).toBe("2026-12-21T12:00:00.000Z");
  });

  it("keeps a Monday 14 days on as the old first form day of a plan published on a Monday", () => {
    // arrange
    const publishedAt = new Date("2026-12-07T12:00:00.000Z");

    // act
    const monday = oldFirstFormMondayOf(publishedAt);

    // assert
    expect(monday.toISOString()).toBe("2026-12-21T12:00:00.000Z");
  });

  it("names a day as the day tab and the plan overview do", () => {
    // arrange
    const day = new Date("2026-09-21T12:00:00.000Z");

    // act
    const tab = weekdayDayMonthOf(day);
    const overview = shortDayMonthOf(day);

    // assert
    expect(tab).toBe("Monday 21 September");
    expect(overview).toBe("21 Sep");
  });
});
