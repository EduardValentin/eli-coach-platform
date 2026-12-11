import { describe, expect, it } from "vitest";

import type { LibraryExercise, Muscle } from "./library-exercise";
import type {
  Block,
  CalendarEntry,
  CardioSession,
  ExerciseRow,
  Session,
} from "./program-content";
import {
  cardioSession,
  roundsSegment,
  steadySegment,
} from "~test-support/cardio-sessions";

import { PublishWarnings, type PublishWarning } from "./publish-warnings";
import { RowWeeks } from "./row-weeks";
import {
  WEEKDAYS,
  type BlockType,
  type ClientLevel,
  type Weekday,
} from "./vocabulary";

function exercise(
  id: string,
  primaryMuscles: Muscle[],
  secondaryMuscles: Muscle[] = [],
): LibraryExercise {
  return {
    id,
    name: id,
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles,
    secondaryMuscles,
    equipment: [],
    tags: [],
    cues: "",
    videoPath: null,
    archived: false,
  };
}

const library = new Map<string, LibraryExercise>(
  [
    exercise("bench", ["Chest"], ["Triceps"]),
    exercise("fly", ["Chest"]),
    exercise("push-up", ["Chest", "Triceps"]),
    exercise("dip", ["Triceps"], ["Chest"]),
    exercise("row", ["Upper back"]),
    exercise("pulldown", ["Lats"]),
    exercise("curl", ["Biceps"]),
    exercise("squat", ["Quadriceps", "Glutes"]),
    exercise("burpee", ["Full body"]),
  ].map((item) => [item.id, item]),
);

function row(
  exerciseId: string,
  overrides: Partial<ExerciseRow> = {},
): ExerciseRow {
  const slot = overrides.slot ?? "A";

  return {
    id: `${exerciseId}-${slot}`,
    exerciseId,
    slot,
    startSets: [1, 2, 3].map((index) => ({
      id: `set-${index}`,
      kind: "working",
      start: { reps: { min: 8, max: 12 }, rir: 2 },
    })),
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    ...overrides,
  };
}

function session(id: string, rows: ExerciseRow[], name = id): Session {
  return {
    id,
    originId: id,
    name,
    warmUp: { items: [] },
    coolDown: { enabled: false, items: [] },
    rows,
  };
}

function hiit(id: string): CardioSession {
  return cardioSession({
    id,
    originId: id,
    name: id,
    segments: [
      steadySegment({ id: "warm-up", intensity: "easy" }),
      roundsSegment({ id: "rounds", intensity: "hard" }),
      steadySegment({ id: "cool-down", intensity: "easy" }),
    ],
  });
}

type Spec = {
  type?: BlockType;
  weeks?: number;
  targetMinutes?: number;
  sessions?: Session[];
  cardioSessions?: CardioSession[];
  days?: Partial<Record<Weekday, string>>;
};

function entryFor(spec: Spec, id: string | undefined): CalendarEntry {
  if (id === undefined) return { kind: "rest" };
  const isCardio = (spec.cardioSessions ?? []).some((item) => item.id === id);

  return isCardio
    ? { kind: "cardio", cardioId: id }
    : { kind: "session", sessionId: id };
}

function blocks(...specs: Spec[]): Block[] {
  return specs.map((spec, index) => {
    const calendar = Object.fromEntries(
      WEEKDAYS.map((weekday) => [
        weekday,
        entryFor(spec, spec.days?.[weekday]),
      ]),
    );

    return {
      id: `b${index + 1}`,
      originId: `o${index + 1}`,
      type: spec.type ?? "hypertrophy",
      weeks: spec.weeks ?? 4,
      calibrationWeek: false,
      targetMinutes: spec.targetMinutes ?? 60,
      calendar,
      sessions: spec.sessions ?? [],
      cardioSessions: spec.cardioSessions ?? [],
    } as Block;
  });
}

function warningsOf(
  plan: Block[],
  level: ClientLevel = "intermediate",
): PublishWarning[] {
  return PublishWarnings.of(plan, { level, exercisesById: library });
}

function withCode(
  found: PublishWarning[],
  code: PublishWarning["code"],
): PublishWarning[] {
  return found.filter((warning) => warning.code === code);
}

function codesOf(found: PublishWarning[]): string[] {
  return found.map((warning) => warning.code);
}

describe("PublishWarnings loading weeks without a Deload", () => {
  it.each([
    ["beginner", 10, 6, 4],
    ["intermediate", 6, 4, 2],
    ["advanced", 5, 3, 2],
  ] as const)(
    "lets a %s plan run %s loading weeks",
    (level, _, firstWeeks, secondWeeks) => {
      // arrange
      const plan = blocks(
        { type: "hypertrophy", weeks: firstWeeks },
        { type: "strength", weeks: secondWeeks },
      );

      // act
      const found = warningsOf(plan, level);

      // assert
      expect(withCode(found, "loading-weeks-without-deload")).toEqual([]);
    },
  );

  it.each([
    ["beginner", 10, 6, 5],
    ["intermediate", 6, 4, 3],
    ["advanced", 5, 3, 3],
  ] as const)(
    "warns a %s plan past %s loading weeks on the block that takes it over",
    (level, limit, firstWeeks, secondWeeks) => {
      // arrange
      const plan = blocks(
        { type: "hypertrophy", weeks: firstWeeks },
        { type: "strength", weeks: secondWeeks },
      );

      // act
      const found = warningsOf(plan, level);

      // assert
      expect(withCode(found, "loading-weeks-without-deload")).toEqual([
        {
          code: "loading-weeks-without-deload",
          blockId: "b2",
          limit,
        },
      ]);
    },
  );

  it("adds no weeks for a Foundation block between two loading blocks", () => {
    // arrange
    const plan = blocks(
      { type: "hypertrophy", weeks: 4 },
      { type: "foundation", weeks: 4 },
      { type: "hypertrophy", weeks: 2 },
    );

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "loading-weeks-without-deload")).toEqual([]);
  });

  it("does not start the sum again at a Foundation block between two loading blocks", () => {
    // arrange
    const plan = blocks(
      { type: "hypertrophy", weeks: 4 },
      { type: "foundation", weeks: 2 },
      { type: "hypertrophy", weeks: 3 },
    );

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "loading-weeks-without-deload")).toEqual([
      {
        code: "loading-weeks-without-deload",
        blockId: "b3",
        limit: 6,
      },
    ]);
  });

  it("starts the sum again after a Deload", () => {
    // arrange
    const plan = blocks(
      { type: "hypertrophy", weeks: 4 },
      { type: "deload", weeks: 1 },
      { type: "hypertrophy", weeks: 4 },
    );

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "loading-weeks-without-deload")).toEqual([]);
  });

  it("warns once when two runs go over the limit", () => {
    // arrange
    const plan = blocks(
      { type: "hypertrophy", weeks: 7 },
      { type: "deload", weeks: 1 },
      { type: "hypertrophy", weeks: 7 },
    );

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "loading-weeks-without-deload")).toEqual([
      {
        code: "loading-weeks-without-deload",
        blockId: "b1",
        limit: 6,
      },
    ]);
  });
});

describe("PublishWarnings Strength for a beginner", () => {
  it("warns once for two Strength blocks, opening no block", () => {
    // arrange
    const plan = blocks(
      { type: "strength", weeks: 2 },
      { type: "deload", weeks: 1 },
      { type: "strength", weeks: 2 },
    );

    // act
    const found = warningsOf(plan, "beginner");

    // assert
    expect(withCode(found, "strength-for-beginner")).toStrictEqual([
      { code: "strength-for-beginner" },
    ]);
  });

  it.each(["intermediate", "advanced"] as const)(
    "does not warn at the %s level",
    (level) => {
      // arrange
      const plan = blocks({ type: "strength", weeks: 2 });

      // act
      const found = warningsOf(plan, level);

      // assert
      expect(withCode(found, "strength-for-beginner")).toEqual([]);
    },
  );

  it("does not warn a beginner plan without a Strength block", () => {
    // arrange
    const plan = blocks(
      { type: "foundation", weeks: 4 },
      { type: "hypertrophy", weeks: 4 },
    );

    // act
    const found = warningsOf(plan, "beginner");

    // assert
    expect(withCode(found, "strength-for-beginner")).toEqual([]);
  });
});

describe("PublishWarnings a large muscle group on one day", () => {
  it("warns about a group trained on one day, opening the block", () => {
    // arrange
    const plan = blocks({
      sessions: [session("s1", [row("bench")])],
      days: { mon: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).toContainEqual({
      code: "large-muscle-on-one-day",
      blockId: "b1",
      muscleGroup: "Chest",
    });
  });

  it("does not warn about a group trained on two days", () => {
    // arrange
    const plan = blocks({
      sessions: [session("s1", [row("bench")]), session("s2", [row("fly")])],
      days: { mon: "s1", thu: "s2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).not.toContainEqual({
      code: "large-muscle-on-one-day",
      blockId: "b1",
      muscleGroup: "Chest",
    });
  });

  it("does not warn about a group trained on no day", () => {
    // arrange
    const plan = blocks({
      sessions: [session("s1", [row("curl")])],
      days: { mon: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "large-muscle-on-one-day")).toEqual([]);
  });

  it("does not count a group the exercise works only as a secondary muscle", () => {
    // arrange
    const plan = blocks({
      sessions: [session("s1", [row("bench")]), session("s2", [row("dip")])],
      days: { mon: "s1", thu: "s2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).toContainEqual({
      code: "large-muscle-on-one-day",
      blockId: "b1",
      muscleGroup: "Chest",
    });
  });

  it("counts upper back on one day and lats on another as Back on two days", () => {
    // arrange
    const plan = blocks({
      sessions: [session("s1", [row("row")]), session("s2", [row("pulldown")])],
      days: { mon: "s1", thu: "s2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "large-muscle-on-one-day")).toEqual([]);
  });

  it("does not count a session that is on no day of the week", () => {
    // arrange
    const plan = blocks({
      sessions: [session("s1", [row("bench")]), session("s2", [row("fly")])],
      days: { mon: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).toContainEqual({
      code: "large-muscle-on-one-day",
      blockId: "b1",
      muscleGroup: "Chest",
    });
  });

  it("counts an exercise the library does not hold as working no muscle", () => {
    // arrange
    const plan = blocks({
      sessions: [session("s1", [row("archived-press")])],
      days: { mon: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).toEqual([]);
  });
});

describe("PublishWarnings two hard days in a row", () => {
  const curls = (id: string) => session(id, [row("curl")]);

  it("warns about sessions on Monday and Tuesday, naming the days", () => {
    // arrange
    const plan = blocks({
      sessions: [curls("s1"), curls("s2")],
      days: { mon: "s1", tue: "s2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "hard-days-in-a-row")).toEqual([
      {
        code: "hard-days-in-a-row",
        blockId: "b1",
        days: ["mon", "tue"],
      },
    ]);
  });

  it("does not warn with a rest day between two sessions", () => {
    // arrange
    const plan = blocks({
      sessions: [curls("s1"), curls("s2")],
      days: { mon: "s1", wed: "s2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "hard-days-in-a-row")).toEqual([]);
  });

  it("does not warn with easy steady cardio between two sessions", () => {
    // arrange
    const plan = blocks({
      sessions: [curls("s1"), curls("s2")],
      cardioSessions: [
        cardioSession({
          id: "c1",
          originId: "c1",
          name: "c1",
          segments: [steadySegment({ intensity: "easy" })],
        }),
      ],
      days: { mon: "s1", tue: "c1", wed: "s2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "hard-days-in-a-row")).toEqual([]);
  });

  it.each([
    [
      "moderate steady cardio",
      cardioSession({
        id: "c1",
        originId: "c1",
        name: "c1",
        segments: [steadySegment({ intensity: "moderate" })],
      }),
    ],
    [
      "rounds at easy intensity",
      cardioSession({
        id: "c1",
        originId: "c1",
        name: "c1",
        segments: [roundsSegment({ intensity: "easy" })],
      }),
    ],
  ])("warns about %s the day after a session", (_, cardioDay) => {
    // arrange
    const plan = blocks({
      sessions: [curls("s1")],
      cardioSessions: [cardioDay],
      days: { mon: "s1", tue: "c1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).toContainEqual({
      code: "hard-days-in-a-row",
      blockId: "b1",
      days: ["mon", "tue"],
    });
  });

  it("warns about Sunday and Monday, because the week repeats", () => {
    // arrange
    const plan = blocks({
      sessions: [curls("s1"), curls("s2")],
      days: { mon: "s1", sun: "s2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "hard-days-in-a-row")).toEqual([
      { code: "hard-days-in-a-row", blockId: "b1", days: ["sun", "mon"] },
    ]);
  });
});

describe("PublishWarnings hard rounds the day before heavy legs", () => {
  const legs = session("s1", [row("squat")], "Lower A");

  it("warns about hard rounds the day before a squat in the main lift, naming the session", () => {
    // arrange
    const plan = blocks({
      sessions: [legs],
      cardioSessions: [hiit("c1")],
      days: { tue: "c1", wed: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "hard-rounds-before-heavy-legs")).toEqual([
      {
        code: "hard-rounds-before-heavy-legs",
        blockId: "b1",
        sessionName: "Lower A",
      },
    ]);
  });

  it.each([
    [
      "rounds at moderate intensity",
      cardioSession({
        id: "c1",
        originId: "c1",
        name: "c1",
        segments: [roundsSegment({ intensity: "moderate" })],
      }),
    ],
    [
      "steady cardio at hard intensity",
      cardioSession({
        id: "c1",
        originId: "c1",
        name: "c1",
        segments: [steadySegment({ intensity: "hard" })],
      }),
    ],
  ])("does not warn about %s", (_, cardioDay) => {
    // arrange
    const plan = blocks({
      sessions: [legs],
      cardioSessions: [cardioDay],
      days: { tue: "c1", wed: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "hard-rounds-before-heavy-legs")).toEqual([]);
  });

  it("does not warn when the leg exercise sits outside the main lift", () => {
    // arrange
    const upper = session(
      "s1",
      [row("bench"), row("squat", { slot: "B" })],
      "Full A",
    );
    const plan = blocks({
      sessions: [upper],
      cardioSessions: [hiit("c1")],
      days: { tue: "c1", wed: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "hard-rounds-before-heavy-legs")).toEqual([]);
  });

  it("warns about hard rounds on Sunday before legs on Monday", () => {
    // arrange
    const plan = blocks({
      sessions: [legs],
      cardioSessions: [hiit("c1")],
      days: { sun: "c1", mon: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).toContainEqual({
      code: "hard-rounds-before-heavy-legs",
      blockId: "b1",
      sessionName: "Lower A",
    });
  });
});

describe("PublishWarnings more than two cardio sessions with hard rounds", () => {
  it("warns about three, opening the block", () => {
    // arrange
    const plan = blocks({
      cardioSessions: [hiit("c1"), hiit("c2"), hiit("c3")],
      days: { mon: "c1", wed: "c2", fri: "c3" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "too-many-hard-rounds")).toEqual([
      {
        code: "too-many-hard-rounds",
        blockId: "b1",
        limit: 2,
      },
    ]);
  });

  it("does not warn about two", () => {
    // arrange
    const plan = blocks({
      cardioSessions: [
        hiit("c1"),
        hiit("c2"),
        cardioSession({
          id: "c3",
          originId: "c3",
          name: "c3",
          segments: [steadySegment({ intensity: "moderate" })],
        }),
      ],
      days: { mon: "c1", wed: "c2", fri: "c3" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "too-many-hard-rounds")).toEqual([]);
  });

  it("counts a finisher of hard rounds", () => {
    // arrange
    const plan = blocks({
      cardioSessions: [
        hiit("c1"),
        hiit("c2"),
        cardioSession({
          id: "c3",
          originId: "c3",
          name: "c3",
          segments: [roundsSegment({ intensity: "hard" })],
        }),
      ],
      days: { mon: "c1", wed: "c2", fri: "c3" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(codesOf(found)).toContain("too-many-hard-rounds");
  });

  it("does not count a finisher of rounds at a lower intensity", () => {
    // arrange
    const plan = blocks({
      cardioSessions: [
        hiit("c1"),
        hiit("c2"),
        cardioSession({
          id: "c3",
          originId: "c3",
          name: "c3",
          segments: [roundsSegment({ intensity: "moderate" })],
        }),
      ],
      days: { mon: "c1", wed: "c2", fri: "c3" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(codesOf(found)).not.toContain("too-many-hard-rounds");
  });

  it("does not count a cardio session with hard rounds that is on no day", () => {
    // arrange
    const plan = blocks({
      cardioSessions: [hiit("c1"), hiit("c2"), hiit("c3")],
      days: { mon: "c1", wed: "c2" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(codesOf(found)).not.toContain("too-many-hard-rounds");
  });

  it("counts a cardio session placed on two days once", () => {
    // arrange
    const plan = blocks({
      cardioSessions: [hiit("c1"), hiit("c2")],
      days: { mon: "c1", wed: "c2", fri: "c1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(codesOf(found)).not.toContain("too-many-hard-rounds");
  });
});

describe("PublishWarnings a superset on the same muscle", () => {
  it("warns once for a session whose superset shares a primary muscle, opening the session", () => {
    // arrange
    const chestSuperset = session(
      "s1",
      ["bench", "fly", "push-up"].map((exerciseId) =>
        row(exerciseId, { slot: "C", supersetGroup: "g1" }),
      ),
      "Upper A",
    );
    const plan = blocks({ sessions: [chestSuperset], days: { mon: "s1" } });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "superset-same-muscle")).toEqual([
      {
        code: "superset-same-muscle",
        blockId: "b1",
        sessionId: "s1",
        sessionName: "Upper A",
      },
    ]);
  });

  it("does not warn about a superset with no shared primary muscle", () => {
    // arrange
    const mixed = session("s1", [
      row("bench", { slot: "C", supersetGroup: "g1" }),
      row("curl", { slot: "C", supersetGroup: "g1" }),
    ]);
    const plan = blocks({ sessions: [mixed], days: { mon: "s1" } });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "superset-same-muscle")).toEqual([]);
  });

  it("does not warn about two rows on one muscle outside a superset", () => {
    // arrange
    const straightSets = session("s1", [
      row("bench", { slot: "C" }),
      row("fly", { slot: "D" }),
    ]);
    const plan = blocks({ sessions: [straightSets], days: { mon: "s1" } });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "superset-same-muscle")).toEqual([]);
  });
});

describe("PublishWarnings a session over its block's target", () => {
  const twelveMinutes = session(
    "s1",
    [
      row("squat", { restSeconds: 90 }),
      row("squat", { slot: "B", restSeconds: 90 }),
    ],
    "Lower A",
  );

  it("warns about a session more than ten minutes over, naming its minutes and opening it", () => {
    // arrange
    const plan = blocks({
      weeks: 1,
      targetMinutes: 1,
      sessions: [twelveMinutes],
      days: { mon: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "session-over-target")).toEqual([
      {
        code: "session-over-target",
        blockId: "b1",
        sessionId: "s1",
        sessionName: "Lower A",
        minutes: 12,
      },
    ]);
  });

  it("warns that a session is longer than its target when only one week she changed is", () => {
    // arrange
    const held = { progression: { kind: "custom", text: "" } } as const;
    const squatA = row("squat", { restSeconds: 90, ...held });
    const squatB = row("squat", { slot: "B", restSeconds: 90, ...held });
    const twoAddedInWeek3 = RowWeeks.withChanges(squatA, 3, {
      added: ["added-1", "added-2"].map((id) => ({
        id,
        kind: "working",
        start: { reps: { min: 8, max: 12 }, rir: 2 },
      })),
    });
    const planWith = (first: ExerciseRow) =>
      blocks({
        weeks: 4,
        targetMinutes: 2,
        sessions: [session("s1", [first, squatB], "Lower A")],
        days: { mon: "s1" },
      });

    // act
    const unchanged = warningsOf(planWith(squatA));
    const changed = warningsOf(planWith(twoAddedInWeek3));

    // assert
    expect(withCode(unchanged, "session-over-target")).toEqual([]);
    expect(withCode(changed, "session-over-target")).toEqual([
      {
        code: "session-over-target",
        blockId: "b1",
        sessionId: "s1",
        sessionName: "Lower A",
        minutes: 16,
      },
    ]);
  });

  it("does not warn about a session exactly ten minutes over", () => {
    // arrange
    const plan = blocks({
      weeks: 1,
      targetMinutes: 2,
      sessions: [twelveMinutes],
      days: { mon: "s1" },
    });

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "session-over-target")).toEqual([]);
  });
});

describe("PublishWarnings listing", () => {
  it("lists one entry for the same text in two blocks, opening the first block", () => {
    // arrange
    const chestOnMonday = {
      weeks: 3,
      sessions: [session("s1", [row("bench")])],
      days: { mon: "s1" },
    };
    const plan = blocks(chestOnMonday, chestOnMonday);

    // act
    const found = warningsOf(plan);

    // assert
    expect(found).toEqual([
      { code: "large-muscle-on-one-day", blockId: "b1", muscleGroup: "Chest" },
    ]);
  });

  it("lists one entry for the same session name in two blocks, opening the first block", () => {
    // arrange
    const supersetInBlock = (id: string) => ({
      sessions: [
        session(
          id,
          [
            row("bench", { slot: "C", supersetGroup: "g1" }),
            row("fly", { slot: "C", supersetGroup: "g1" }),
          ],
          "Upper A",
        ),
      ],
      days: { mon: id },
    });
    const plan = blocks(supersetInBlock("s1"), supersetInBlock("s2"));

    // act
    const found = warningsOf(plan);

    // assert
    expect(withCode(found, "superset-same-muscle")).toEqual([
      {
        code: "superset-same-muscle",
        blockId: "b1",
        sessionId: "s1",
        sessionName: "Upper A",
      },
    ]);
  });

  it("lists the warnings in the order the coach reads the plan", () => {
    // arrange
    const upper = session(
      "s1",
      [
        row("bench", { slot: "C", supersetGroup: "g1" }),
        row("fly", { slot: "C", supersetGroup: "g1" }),
      ],
      "Upper A",
    );
    const lower = session(
      "s2",
      [
        row("squat", { restSeconds: 90 }),
        row("squat", { slot: "B", restSeconds: 90 }),
      ],
      "Lower A",
    );
    const plan = blocks(
      { type: "strength", weeks: 10 },
      {
        type: "hypertrophy",
        weeks: 1,
        targetMinutes: 1,
        sessions: [upper, lower],
        cardioSessions: [hiit("c1"), hiit("c2"), hiit("c3")],
        days: { mon: "s1", tue: "c1", wed: "s2", fri: "c2", sat: "c3" },
      },
    );

    // act
    const found = warningsOf(plan, "beginner");

    // assert
    expect(found).toEqual([
      { code: "loading-weeks-without-deload", blockId: "b2", limit: 10 },
      { code: "strength-for-beginner" },
      { code: "large-muscle-on-one-day", blockId: "b2", muscleGroup: "Chest" },
      { code: "large-muscle-on-one-day", blockId: "b2", muscleGroup: "Glutes" },
      {
        code: "large-muscle-on-one-day",
        blockId: "b2",
        muscleGroup: "Quadriceps",
      },
      { code: "hard-days-in-a-row", blockId: "b2", days: ["mon", "tue"] },
      { code: "hard-days-in-a-row", blockId: "b2", days: ["tue", "wed"] },
      {
        code: "hard-rounds-before-heavy-legs",
        blockId: "b2",
        sessionName: "Lower A",
      },
      { code: "hard-days-in-a-row", blockId: "b2", days: ["fri", "sat"] },
      { code: "too-many-hard-rounds", blockId: "b2", limit: 2 },
      {
        code: "superset-same-muscle",
        blockId: "b2",
        sessionId: "s1",
        sessionName: "Upper A",
      },
      {
        code: "session-over-target",
        blockId: "b2",
        sessionId: "s2",
        sessionName: "Lower A",
        minutes: 12,
      },
    ]);
  });
});

describe("PublishWarnings identityOf", () => {
  it("shares an identity between warnings that differ only in where they open", () => {
    // arrange
    const first: PublishWarning = {
      code: "session-over-target",
      blockId: "b1",
      sessionId: "s1",
      sessionName: "Lower A",
      minutes: 12,
    };
    const second: PublishWarning = {
      ...first,
      blockId: "b2",
      sessionId: "s2",
    };

    // act
    const identities = [
      PublishWarnings.identityOf(first),
      PublishWarnings.identityOf(second),
    ];

    // assert
    expect(identities[0]).toBe(identities[1]);
  });

  it("tells apart two hard-days warnings with different days", () => {
    // arrange
    const monTue: PublishWarning = {
      code: "hard-days-in-a-row",
      blockId: "b1",
      days: ["mon", "tue"],
    };
    const tueWed: PublishWarning = { ...monTue, days: ["tue", "wed"] };

    // act
    const identities = [
      PublishWarnings.identityOf(monTue),
      PublishWarnings.identityOf(tueWed),
    ];

    // assert
    expect(identities[0]).not.toBe(identities[1]);
  });
});
