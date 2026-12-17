import { describe, expect, it } from "vitest";

import type {
  Block,
  SetSpec,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { weekViewAt } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import { examplePublishedPage } from "~test-support/published-program-page";

import { documentReadingOf } from "./document-reading";
import {
  dayPageAnchor,
  firstWeekOfBlock,
  isCardioDay,
  loggedRows,
  printsSamePages,
  samePrintedDay,
  trainingDays,
  weekAnchor,
  weeksOfBlock,
  publicationWeek,
  type PrintedDay,
  type SessionDay,
} from "./document-weeks";

const TIME_ZONE = "Europe/Bucharest";
const DAY_ONE = "2026-12-07T10:00:00.000Z";

function readingPublishedAt(
  publishedAt: string,
  changes: Parameters<typeof examplePublishedPage>[0] = {},
) {
  const { plan, reading } = examplePublishedPage(changes);

  return documentReadingOf(
    {
      plan: { ...plan, dayOne: DAY_ONE, publishedAt, now: publishedAt },
      reading,
      changeNote: "",
      clientName: "Ana Pop",
      clientFirstName: "Ana",
      appAddress: "https://evoa.example/eli-coach-platform",
    },
    TIME_ZONE,
  );
}

function mondayOf(week: ReturnType<typeof weekViewAt>): SessionDay {
  const day = trainingDays(week).find(
    (candidate): candidate is SessionDay =>
      candidate.weekday === "mon" && candidate.plan.kind === "session",
  );
  if (!day) throw new Error(`No Monday session in week ${week.weekOfPlan}`);

  return day;
}

function withSets(
  printed: PrintedDay,
  change: (set: SetSpec, index: number) => SetSpec,
): PrintedDay {
  const { session } = printed.day.plan;
  const [first, ...rows] = session.rows;
  const changed = { ...first, sets: first.sets.map(change) };

  return {
    ...printed,
    day: {
      ...printed.day,
      plan: {
        ...printed.day.plan,
        session: { ...session, rows: [changed, ...rows] },
      },
    },
  };
}

describe("the week a document starts at", () => {
  it("starts a version published before day 1 at week 1", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");

    // act
    const week = publicationWeek(reading);

    // assert
    expect(week).toBe(1);
  });

  it("starts a version published mid-plan at the week it was published in", () => {
    // arrange
    const reading = readingPublishedAt("2027-01-06T12:00:00.000Z");

    // act
    const week = publicationWeek(reading);

    // assert
    expect(week).toBe(5);
  });

  it("gives a version published after the plan's last day no week", () => {
    // arrange
    const reading = readingPublishedAt("2027-03-01T12:00:00.000Z");

    // act
    const weeks = [0, 1, 2].flatMap((block) =>
      weeksOfBlock(reading, block, publicationWeek(reading)),
    );

    // assert
    expect(publicationWeek(reading)).toBe(12);
    expect(weeks).toEqual([]);
  });

  it("gives a block that ended before the publication week no weeks, and the block it falls in its remaining weeks", () => {
    // arrange
    const reading = readingPublishedAt("2027-01-06T12:00:00.000Z");
    const weekNumbers = (block: number) =>
      weeksOfBlock(reading, block, 5).map((week) => week.weekOfPlan);

    // act
    const blocks = [0, 1, 2].map(weekNumbers);

    // assert
    expect(blocks).toEqual([[], [5, 6, 7, 8, 9, 10], [11]]);
  });
});

describe("the days of a week that get a page", () => {
  it("gives a page to a session with a set to log and to a cardio day with a segment, and to no other day", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");

    // act
    const days = trainingDays(weekViewAt(reading, 1));

    // assert
    expect(days.map((day) => [day.weekday, day.plan.kind])).toEqual([
      ["mon", "session"],
      ["wed", "cardio"],
      ["fri", "session"],
    ]);
  });

  it("tells a cardio day from a session day", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");

    // act
    const days = trainingDays(weekViewAt(reading, 1));

    // assert
    expect(days.map(isCardioDay)).toEqual([false, true, false]);
  });

  it("logs only the rows of a session that have an exercise and a set", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");
    const { plan } = mondayOf(weekViewAt(reading, 1));
    const [squat] = plan.session.rows;
    const rows = [squat, { ...squat, exerciseId: "" }, { ...squat, sets: [] }];

    // act
    const logged = loggedRows({ ...plan.session, rows });

    // assert
    expect(logged).toEqual([squat]);
  });

  it("gives no page to a session without a set or a cardio day without a segment", () => {
    // arrange
    const page = examplePublishedPage();
    const [foundation] = page.reading.content.plan.blocks;
    const [monday, friday] = foundation.sessions;
    const emptyMonday = {
      ...monday,
      rows: monday.rows.map((row) => ({ ...row, startSets: [] })),
    };
    const [walk] = foundation.cardioSessions;
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z", {
      foundation: {
        sessions: [emptyMonday, friday],
        cardioSessions: [{ ...walk, segments: [] }],
      },
    });

    // act
    const days = trainingDays(weekViewAt(reading, 1));

    // assert
    expect(days.map((day) => day.weekday)).toEqual(["fri"]);
  });

  it("gives an unwritten block's week no training days", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");

    // act
    const days = trainingDays(weekViewAt(reading, 11));

    // assert
    expect(days).toEqual([]);
  });
});

describe("a day that prints the same sets as an earlier week", () => {
  it("finds the earliest earlier week whose same weekday prints the same sets", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");
    const [first, second, third, fourth] = [1, 2, 3, 4].map((week) =>
      weekViewAt(reading, week),
    );
    const printed = { week: fourth, day: mondayOf(fourth) };

    // act
    const found = samePrintedDay([first, second, third], printed);

    // assert
    expect(found?.week.weekOfPlan).toBe(3);
    expect(found?.day.weekday).toBe("mon");
  });

  it("finds none when no earlier week prints the same sets", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");
    const [first, second] = [1, 2].map((week) => weekViewAt(reading, week));
    const printed = { week: second, day: mondayOf(second) };

    // act
    const found = samePrintedDay([first], printed);

    // assert
    expect(found).toBeNull();
  });

  it.each([
    [
      "reps",
      (set: SetSpec): SetSpec => ({
        ...set,
        reps: { min: set.reps.min + 1, max: set.reps.max },
      }),
    ],
    [
      "RIR",
      (set: SetSpec): SetSpec =>
        set.kind === "working" ? { ...set, rir: set.rir + 1 } : set,
    ],
    ["weight", (set: SetSpec): SetSpec => ({ ...set, weightKg: 100 })],
    [
      "kind",
      (set: SetSpec): SetSpec => ({
        kind: "warm-up",
        reps: set.reps,
        weightKg: set.weightKg,
      }),
    ],
  ])("finds none when a set's %s differs", (_case, change) => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");
    const first = weekViewAt(reading, 1);
    const printed = { week: first, day: mondayOf(first) };
    const differing = withSets(printed, (set, index) =>
      index === 0 ? change(set) : set,
    );

    // act
    const found = samePrintedDay([first], differing);

    // assert
    expect(found).toBeNull();
  });

  it("finds none when one of the weeks is a calibration week", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");
    const first = weekViewAt(reading, 1);
    const calibration = { ...first, calibration: true };
    const printed = { week: first, day: mondayOf(first) };

    // act
    const found = samePrintedDay([calibration], printed);

    // assert
    expect(found).toBeNull();
  });
});

describe("the anchors of a document", () => {
  it("anchors a week as week-5 and a day as week-5-mon", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");
    const week = weekViewAt(reading, 5);

    // act
    const anchors = [weekAnchor(5), dayPageAnchor(week, { weekday: "mon" })];

    // assert
    expect(anchors).toEqual(["week-5", "week-5-mon"]);
  });
});

describe("the first week of a block", () => {
  it("answers the plan week each block starts in, whatever the date", () => {
    // arrange
    const reading = readingPublishedAt("2027-01-06T12:00:00.000Z");

    // act
    const weeks = [0, 1, 2].map((block) => firstWeekOfBlock(reading, block));

    // assert
    expect(weeks).toEqual([1, 5, 11]);
  });
});

function heldTargets(block: Block): Partial<Block> {
  return {
    sessions: block.sessions.map((session) => ({
      ...session,
      rows: session.rows.map((row) => ({
        ...row,
        progression: { kind: "custom", text: "Hold the weight." },
      })),
    })),
  };
}

describe("a later week that prints the same pages", () => {
  it("prints the same pages as the first week when its sessions print the same sets", () => {
    // arrange
    const [foundation] = examplePublishedPage().reading.content.plan.blocks;
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z", {
      foundation: heldTargets(foundation),
    });

    // act
    const same = printsSamePages(
      weekViewAt(reading, 2),
      weekViewAt(reading, 1),
    );

    // assert
    expect(same).toBe(true);
  });

  it("prints other pages when its sessions progress to their own targets", () => {
    // arrange
    const reading = readingPublishedAt("2026-12-04T12:00:00.000Z");

    // act
    const same = printsSamePages(
      weekViewAt(reading, 2),
      weekViewAt(reading, 1),
    );

    // assert
    expect(same).toBe(false);
  });
});
