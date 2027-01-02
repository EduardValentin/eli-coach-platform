import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";
import { VersionOnDay, type VersionPublishDay } from "./version-on-day";

const VERSION_ONE: VersionPublishDay = {
  number: 1,
  publishDay: CalendarDay.of(2027, 3, 1),
};
const VERSION_TWO: VersionPublishDay = {
  number: 2,
  publishDay: CalendarDay.of(2027, 3, 10),
};

describe("VersionOnDay", () => {
  it.each([
    ["on version 1's publish day", CalendarDay.of(2027, 3, 1), 1],
    ["the day before version 2 was published", CalendarDay.of(2027, 3, 9), 1],
    ["on version 2's publish day", CalendarDay.of(2027, 3, 10), 2],
    ["the day after version 2 was published", CalendarDay.of(2027, 3, 11), 2],
    ["months later", CalendarDay.of(2027, 12, 30), 2],
  ])("answers %s with the version in force", (_case, day, number) => {
    // arrange
    const versions = [VERSION_TWO, VERSION_ONE];

    // act
    const answer = VersionOnDay.of(versions, day);

    // assert
    expect(answer).toBe(number);
  });

  it("answers the same whatever order the versions are given in", () => {
    // arrange
    const day = CalendarDay.of(2027, 3, 9);

    // act
    const answers = [
      VersionOnDay.of([VERSION_ONE, VERSION_TWO], day),
      VersionOnDay.of([VERSION_TWO, VERSION_ONE], day),
    ];

    // assert
    expect(answers).toEqual([1, 1]);
  });

  it("answers with the highest number when several versions were published on one day", () => {
    // arrange
    const versions: VersionPublishDay[] = [
      VERSION_ONE,
      { number: 3, publishDay: CalendarDay.of(2027, 3, 10) },
      VERSION_TWO,
    ];

    // act
    const onThatDay = VersionOnDay.of(versions, CalendarDay.of(2027, 3, 10));
    const later = VersionOnDay.of(versions, CalendarDay.of(2027, 3, 20));

    // assert
    expect(onThatDay).toBe(3);
    expect(later).toBe(3);
  });

  it("answers a day before every publish day with the lowest number", () => {
    // arrange
    const versions: VersionPublishDay[] = [
      { number: 3, publishDay: CalendarDay.of(2027, 3, 20) },
      VERSION_TWO,
    ];

    // act
    const answer = VersionOnDay.of(versions, CalendarDay.of(2027, 2, 28));

    // assert
    expect(answer).toBe(2);
  });

  it("answers nothing when no version is given", () => {
    // act
    const answer = VersionOnDay.of([], CalendarDay.of(2027, 3, 10));

    // assert
    expect(answer).toBeNull();
  });
});
