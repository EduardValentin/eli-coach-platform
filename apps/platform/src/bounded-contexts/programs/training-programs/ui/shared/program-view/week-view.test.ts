import { describe, expect, it } from "vitest";

import { RowWeeks } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { examplePublishedPage } from "~test-support/published-program-page";

import { planReadingOf, programReadingOf } from "./program-reading";
import {
  clampedWeekOfPlan,
  currentWeekOfPlan,
  defaultWeekday,
  planOn,
  planWeekAt,
  weekViewAt,
} from "./week-view";

const TIME_ZONE = "Europe/Bucharest";

function readingAt(now: string) {
  return programReadingOf(examplePublishedPage({ now }), TIME_ZONE);
}

describe("the days of a week of the plan", () => {
  it("lists a plan that started on a Friday from Friday to Thursday, each with its date", () => {
    // arrange
    const reading = readingAt("2026-12-16T10:00:00.000Z");

    // act
    const week = weekViewAt(reading, 1);

    // assert
    expect(week.days.map((day) => day.weekday)).toEqual([
      "fri",
      "sat",
      "sun",
      "mon",
      "tue",
      "wed",
      "thu",
    ]);
    expect(week.days.map((day) => day.date?.parts().day)).toEqual([
      4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it("marks today and the check-in form day, Monday 21 December in week 3", () => {
    // arrange
    const reading = readingAt("2026-12-21T10:00:00.000Z");

    // act
    const week = weekViewAt(reading, 3);

    // assert
    const today = week.days.filter((day) => day.isToday);
    const formDays = week.days.filter((day) => day.checkIn);
    expect(today.map((day) => day.weekday)).toEqual(["mon"]);
    expect(formDays.map((day) => day.weekday)).toEqual(["mon"]);
  });

  it("reads the block's week, its start and whether it is written", () => {
    // arrange
    const reading = readingAt("2026-12-16T10:00:00.000Z");

    // act
    const foundation = weekViewAt(reading, 2);
    const deload = weekViewAt(reading, 11);

    // assert
    expect(foundation).toMatchObject({
      weekOfPlan: 2,
      totalWeeks: 11,
      blockIndex: 0,
      weekOfBlock: 2,
      isWritten: true,
    });
    expect(deload).toMatchObject({
      blockIndex: 2,
      weekOfBlock: 1,
      isWritten: false,
    });
    expect(deload.blockStart.parts()).toEqual({
      year: 2027,
      month: 2,
      day: 12,
    });
  });

  it("marks the first week of a block with a calibration week, and no other", () => {
    // arrange
    const reading = programReadingOf(
      examplePublishedPage({ hypertrophy: { calibrationWeek: true } }),
      TIME_ZONE,
    );

    // act
    const calibration = weekViewAt(reading, 5);
    const next = weekViewAt(reading, 6);

    // assert
    expect(calibration.calibration).toBe(true);
    expect(next.calibration).toBe(false);
  });
});

describe("a week of the plan read without a today", () => {
  it("is the week a viewer reads, with no day that is or is not today", () => {
    // arrange
    const page = examplePublishedPage({ now: "2026-12-21T10:00:00.000Z" });
    const {
      plan: { now: _now, ...plan },
      reading,
    } = page;
    const viewed = weekViewAt(programReadingOf(page, TIME_ZONE), 3);

    // act
    const week = planWeekAt(planReadingOf({ plan, reading }, TIME_ZONE), 3);

    // assert
    expect(viewed.days.some((day) => day.isToday)).toBe(true);
    expect(week).toEqual({
      ...viewed,
      days: viewed.days.map(({ isToday: _isToday, ...day }) => day),
    });
    week.days.forEach((day) => {
      expect(day).not.toHaveProperty("isToday");
    });
  });
});

describe("the sets of a week of the plan", () => {
  it("shows a value she typed in one week in that week only", () => {
    // arrange
    const now = "2026-12-16T10:00:00.000Z";
    const [foundation] = examplePublishedPage({ now }).reading.content.plan
      .blocks;
    const [monday, friday] = foundation.sessions;
    const [squat] = monday.rows;
    const typedInWeek3 = RowWeeks.withChanges(squat, 3, {
      typed: { [squat.startSets[0].id]: { weightKg: 60 } },
    });
    const reading = programReadingOf(
      examplePublishedPage({
        now,
        foundation: {
          sessions: [{ ...monday, rows: [typedInWeek3] }, friday],
        },
      }),
      TIME_ZONE,
    );
    const mondayFirstSetWeight = (weekOfPlan: number) => {
      const plan = weekViewAt(reading, weekOfPlan).days.find(
        (day) => day.weekday === "mon",
      )?.plan;

      if (plan?.kind !== "session") {
        throw new Error(`No session on Monday of week ${weekOfPlan}`);
      }

      return plan.session.rows[0].sets[0].weightKg;
    };

    // act
    const weights = [2, 3, 4].map(mondayFirstSetWeight);

    // assert
    expect(weights).toEqual([undefined, 60, undefined]);
  });
});

describe("the day a week opens on", () => {
  it.each([
    ["today, when she trains today", "2026-12-16T10:00:00.000Z", 2, "wed"],
    [
      "the next training day, when today is a rest day",
      "2026-12-15T10:00:00.000Z",
      2,
      "wed",
    ],
    [
      "the latest earlier training day, when none follows today",
      "2026-12-17T10:00:00.000Z",
      2,
      "wed",
    ],
    [
      "the first training day, in a week without today",
      "2026-12-16T10:00:00.000Z",
      3,
      "fri",
    ],
  ])("is %s", (_case, now, weekOfPlan, weekday) => {
    // arrange
    const reading = readingAt(now);

    // act
    const day = defaultWeekday(weekViewAt(reading, weekOfPlan));

    // assert
    expect(day).toBe(weekday);
  });
});

describe("the week the page shows", () => {
  it.each([
    ["week 1 below 1", 0, 1],
    ["the last week above it", 99, 11],
    ["the current week for a value that is not a whole number", 2.5, 2],
    ["the current week when none is asked for", null, 2],
    ["the week asked for", 7, 7],
  ])("is %s", (_case, requested, shown) => {
    // arrange
    const reading = readingAt("2026-12-16T10:00:00.000Z");

    // act
    const week = clampedWeekOfPlan(reading, requested);

    // assert
    expect(week).toBe(shown);
  });

  it.each([
    ["week 1 before her calendar reaches day 1", "2026-12-03T10:00:00.000Z", 1],
    ["the last week after the plan has ended", "2027-02-19T12:00:00.000Z", 11],
  ])("opens on %s, with no day marked today", (_case, now, weekOfPlan) => {
    // arrange
    const reading = readingAt(now);

    // act
    const current = currentWeekOfPlan(reading);

    // assert
    expect(current).toBe(weekOfPlan);
    expect(weekViewAt(reading, current).days.some((day) => day.isToday)).toBe(
      false,
    );
  });
});

describe("a day of a block as the builder plans it", () => {
  it("reads a day whose calendar names a cardio session the block no longer holds as rest", () => {
    // arrange
    const reading = readingAt("2026-12-16T10:00:00.000Z");
    const block = {
      ...reading.content.plan.blocks[0],
      calendar: {
        ...reading.content.plan.blocks[0].calendar,
        sat: { kind: "cardio", cardioId: "missing" },
      },
    } as const;
    const timing = {
      level: reading.level,
      exercisesById: reading.exercisesById,
    };

    // act
    const plan = planOn(block, "sat", timing);

    // assert
    expect(plan).toEqual({ kind: "rest" });
  });
});
