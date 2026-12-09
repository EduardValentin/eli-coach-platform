import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";
import { PlanCalendar } from "./plan-calendar";
import type { Weekday } from "./vocabulary";

const day = (year: number, month: number, date: number) =>
  CalendarDay.of(year, month, date);

const dayOne = day(2026, 12, 4);
const beginnerPlan = [4, 6, 1];

function calendar(preferred: Weekday | null = "mon") {
  return PlanCalendar.of(dayOne, beginnerPlan, preferred);
}

function partsOf(days: CalendarDay[]) {
  return days.map((each) => each.parts());
}

describe("PlanCalendar layout", () => {
  it("sums the blocks' weeks", () => {
    // act
    const totals = [
      calendar().totalWeeks(),
      PlanCalendar.of(dayOne, [], null).totalWeeks(),
    ];

    // assert
    expect(totals).toEqual([11, 0]);
  });

  it("gives each block a 1-based inclusive week span and its first and last day", () => {
    // act
    const spans = [0, 1, 2].map((index) => calendar().blockSpan(index));

    // assert
    expect(
      spans.map(({ firstWeek, lastWeek }) => [firstWeek, lastWeek]),
    ).toEqual([
      [1, 4],
      [5, 10],
      [11, 11],
    ]);
    expect(spans[1].firstDay.parts()).toEqual({ year: 2027, month: 1, day: 1 });
    expect(spans[1].lastDay.parts()).toEqual({ year: 2027, month: 2, day: 11 });
  });

  it("ends the plan on 18 February 2027", () => {
    // act
    const last = calendar().lastDay();

    // assert
    expect(last.parts()).toEqual({ year: 2027, month: 2, day: 18 });
  });
});

describe("PlanCalendar positionOn", () => {
  it("reads week 1 of 11 on 4 and on 10 December and week 2 on 11 December", () => {
    // act
    const positions = [
      day(2026, 12, 4),
      day(2026, 12, 10),
      day(2026, 12, 11),
    ].map((each) => calendar().positionOn(each));

    // assert
    expect(positions).toEqual([
      {
        status: "in-plan",
        blockIndex: 0,
        weekOfBlock: 1,
        weekOfPlan: 1,
        totalWeeks: 11,
      },
      {
        status: "in-plan",
        blockIndex: 0,
        weekOfBlock: 1,
        weekOfPlan: 1,
        totalWeeks: 11,
      },
      {
        status: "in-plan",
        blockIndex: 0,
        weekOfBlock: 2,
        weekOfPlan: 2,
        totalWeeks: 11,
      },
    ]);
  });

  it("finds the block and the week of the block further into the plan", () => {
    // act
    const position = calendar().positionOn(day(2027, 1, 1));

    // assert
    expect(position).toMatchObject({
      blockIndex: 1,
      weekOfBlock: 1,
      weekOfPlan: 5,
    });
  });

  it("is in the last week on 18 February 2027 and ended on 19 February", () => {
    // act
    const positions = [day(2027, 2, 18), day(2027, 2, 19)].map((each) =>
      calendar().positionOn(each),
    );

    // assert
    expect(positions[0]).toMatchObject({ status: "in-plan", weekOfPlan: 11 });
    expect(positions[1]).toEqual({ status: "ended" });
  });

  it("is before when the day precedes day 1", () => {
    // act
    const position = calendar().positionOn(day(2026, 12, 3));

    // assert
    expect(position).toEqual({ status: "before" });
  });
});

describe("PlanCalendar form days", () => {
  it.each([
    [
      "mon",
      [
        [2026, 12, 21],
        [2027, 1, 4],
        [2027, 1, 18],
      ],
    ],
    [
      "fri",
      [
        [2026, 12, 18],
        [2027, 1, 1],
        [2027, 1, 15],
      ],
    ],
    [
      "thu",
      [
        [2026, 12, 24],
        [2027, 1, 7],
      ],
    ],
    [
      null,
      [
        [2026, 12, 21],
        [2027, 1, 4],
        [2027, 1, 18],
      ],
    ],
  ] as const)(
    "with %s preferred the first form days are %j",
    (preferred, dates) => {
      // act
      const formDays = [1, 2, 3]
        .slice(0, dates.length)
        .map((n) => calendar(preferred).formDay(n));

      // assert
      expect(partsOf(formDays)).toEqual(
        dates.map(([year, month, date]) => ({ year, month, day: date })),
      );
    },
  );

  it("finds the next form day on or after a day", () => {
    // act
    const found = [day(2026, 12, 21), day(2026, 12, 22), day(2026, 12, 4)].map(
      (each) => calendar().nextFormDayOnOrAfter(each).parts(),
    );

    // assert
    expect(found).toEqual([
      { year: 2026, month: 12, day: 21 },
      { year: 2027, month: 1, day: 4 },
      { year: 2026, month: 12, day: 21 },
    ]);
  });

  it("lists the form days up to and including a day", () => {
    // act
    const found = [day(2027, 1, 4), day(2026, 12, 20)].map((each) =>
      partsOf(calendar().formDaysUpTo(each)),
    );

    // assert
    expect(found).toEqual([
      [
        { year: 2026, month: 12, day: 21 },
        { year: 2027, month: 1, day: 4 },
      ],
      [],
    ]);
  });
});

describe("PlanCalendar weeks", () => {
  it("lists every week with its days, block, week of block and form day", () => {
    // act
    const weeks = calendar().weeks();

    // assert
    expect(weeks).toHaveLength(11);
    expect(weeks[0].firstDay.parts()).toEqual({
      year: 2026,
      month: 12,
      day: 4,
    });
    expect(weeks[0].lastDay.parts()).toEqual({
      year: 2026,
      month: 12,
      day: 10,
    });
    expect(weeks[4]).toMatchObject({
      weekOfPlan: 5,
      blockIndex: 1,
      weekOfBlock: 1,
    });
    expect(weeks[0].formDay).toBeNull();
    expect(weeks[2].formDay?.parts()).toEqual({
      year: 2026,
      month: 12,
      day: 21,
    });
    expect(weeks.filter((week) => week.formDay !== null)).toHaveLength(5);
  });
});

describe("PlanCalendar weeks a form covers", () => {
  it.each([
    [1, []],
    [2, [1]],
    [3, [1, 2]],
    [9, [7, 8]],
  ])("answers the weeks before week %s", (weekOfPlan, covered) => {
    // arrange
    const week = weekOfPlan;

    // act
    const weeks = PlanCalendar.weeksCoveredByFormIn(week);

    // assert
    expect(weeks).toEqual(covered);
  });
});
