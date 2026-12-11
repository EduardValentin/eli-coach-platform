import { describe, expect, it } from "vitest";

import type { LibraryExercise } from "./library-exercise";
import type {
  Block,
  ExerciseRow,
  PlannedSet,
  Range,
  Session,
  SetTargets,
  TypedTargets,
  WeekChanges,
} from "./program-content";
import {
  ProgramProgression,
  type ProgressionContext,
  type ResolvedWeek,
} from "./program-progression";
import { RowWeeks } from "./row-weeks";
import type { ClientLevel } from "./vocabulary";

function exercise(
  id: string,
  overrides: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name: id,
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: "",
    videoPath: null,
    archived: false,
    ...overrides,
  };
}

const squat = exercise("squat", {
  equipment: ["Barbell", "Squat rack"],
  role: "main-compound",
  pattern: "squat",
});
const curl = exercise("curl", {
  equipment: ["Dumbbells"],
  role: "isolation",
  pattern: "isolation",
});
const plank = exercise("plank", {
  unit: "time",
  role: "isolation",
  pattern: "core",
});
const pushUp = exercise("pushUp", {
  role: "secondary-compound",
  pattern: "horizontal-push",
});
const sledPush = exercise("sled", { unit: "distance", equipment: ["Machine"] });

const SET_1 = "set-1";
const WARM_UPS: SetTargets[] = [
  { reps: { min: 8, max: 8 }, rir: 3, weightKg: 20 },
  { reps: { min: 5, max: 5 }, rir: 3, weightKg: 40 },
];

type WorkingStart = {
  count: number;
  reps: Range;
  rir: number;
  lastSetRir?: number;
  weightKg?: number;
};

const LOADING_RIR = { rir: 3, lastSetRir: 2 };

/** The first week's sets: the warm-up sets `warm-up-1`… then `count` working sets `set-1`…, the last at `lastSetRir`. */
function startSets(
  { count, reps, rir, lastSetRir = rir, weightKg }: WorkingStart,
  warmUps: readonly SetTargets[] = [],
): PlannedSet[] {
  const weight = weightKg === undefined ? {} : { weightKg };

  return [
    ...warmUps.map((start, index): PlannedSet => ({
      id: `warm-up-${index + 1}`,
      kind: "warm-up",
      start: { ...start, reps: { ...start.reps } },
    })),
    ...Array.from({ length: count }, (_, index): PlannedSet => ({
      id: `set-${index + 1}`,
      kind: "working",
      start: {
        reps: { ...reps },
        rir: index === count - 1 ? lastSetRir : rir,
        ...weight,
      },
    })),
  ];
}

function row(overrides: Partial<ExerciseRow> = {}): ExerciseRow {
  return {
    id: "r",
    exerciseId: "e",
    slot: "A",
    startSets: startSets({ count: 3, reps: { min: 8, max: 12 }, rir: 2 }),
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    ...overrides,
  };
}

function session(rows: ExerciseRow[]): Session {
  return {
    id: "s",
    originId: "s",
    name: "s",
    warmUp: { items: [] },
    coolDown: { enabled: false, items: [] },
    rows,
  };
}

function squatRow(
  weightKg?: number,
  overrides: Partial<ExerciseRow> = {},
): ExerciseRow {
  return row({
    exerciseId: "squat",
    slot: "A",
    startSets: startSets({
      count: 4,
      reps: { min: 6, max: 8 },
      ...LOADING_RIR,
      weightKg,
    }),
    ...overrides,
  });
}

function curlRow(weightKg: number): ExerciseRow {
  return row({
    exerciseId: "curl",
    slot: "C",
    startSets: startSets({
      count: 3,
      reps: { min: 10, max: 15 },
      ...LOADING_RIR,
      weightKg,
    }),
  });
}

type ContextShape = {
  level: ClientLevel;
  exercise?: LibraryExercise;
  block?: Partial<Pick<Block, "type" | "weeks" | "calibrationWeek">>;
};

function context({
  level,
  exercise: chosen,
  block,
}: ContextShape): ProgressionContext {
  return {
    level,
    exercise: chosen,
    block: { type: "hypertrophy", weeks: 6, calibrationWeek: false, ...block },
  };
}

const intermediate = context({ level: "intermediate", exercise: squat });

/** The note a week shows: the first one any of its sets carries. */
function noteOf(week: ResolvedWeek) {
  return week.sets.find((set) => set.note)?.note;
}

function setTable(
  weeks: ResolvedWeek[],
  index = 0,
): [number | undefined, number, number][] {
  return weeks.map((week) => {
    const set = ProgramProgression.workingSetsOf(week)[index];

    return [set.weightKg.value, set.reps.value.min, set.rir.value];
  });
}

function workingCounts(weeks: ResolvedWeek[]): number[] {
  return weeks.map((week) => ProgramProgression.workingSetsOf(week).length);
}

function kindsOf(week: ResolvedWeek): string[] {
  return week.sets.map((set) => `${set.kind}:${set.setId}`);
}

type At = { week: number; setId?: string };

/** What the coach typed for one set in one week, merged into what she typed there before. */
function typed(
  stored: ExerciseRow,
  { week, setId = SET_1 }: At,
  value: TypedTargets,
): ExerciseRow {
  const changes = RowWeeks.changesAt(stored, week);
  const before = RowWeeks.typedAt(stored, { week, setId });

  return RowWeeks.withChanges(stored, week, {
    ...changes,
    typed: { ...changes.typed, [setId]: { ...before, ...value } },
  });
}

function changedIn(
  stored: ExerciseRow,
  week: number,
  changes: WeekChanges,
): ExerciseRow {
  return RowWeeks.withChanges(stored, week, {
    ...RowWeeks.changesAt(stored, week),
    ...changes,
  });
}

function addedSet(id: string, start: SetTargets): PlannedSet {
  return { id, kind: "working", start };
}

function setsAtWeek(stored: ExerciseRow, week: number, shape: ContextShape) {
  const { block, level } = context(shape);
  const exercisesById = new Map(
    shape.exercise ? [[stored.exerciseId, shape.exercise]] : [],
  );
  const [read] = ProgramProgression.sessionAtWeek(session([stored]), week, {
    block: block as Block,
    level,
    exercisesById,
  }).rows;

  return read.sets;
}

describe("ProgramProgression worked examples (6-week Hypertrophy block)", () => {
  it.each([
    [
      "beginner",
      40,
      [
        [40, 6, 3],
        [40, 7, 3],
        [40, 8, 3],
        [40, 8, 3],
        [40, 8, 3],
        [45, 6, 3],
      ],
      [
        [40, 6, 2],
        [40, 7, 2],
        [40, 8, 2],
        [40, 8, 2],
        [40, 8, 2],
        [45, 6, 2],
      ],
    ],
    [
      "intermediate",
      70,
      [
        [70, 6, 3],
        [70, 6, 3],
        [70, 7, 3],
        [70, 8, 2],
        [75, 6, 2],
        [75, 7, 1],
      ],
      [
        [70, 6, 2],
        [70, 6, 2],
        [70, 7, 2],
        [70, 8, 2],
        [75, 6, 2],
        [75, 7, 1],
      ],
    ],
    [
      "advanced",
      100,
      [
        [100, 6, 3],
        [100, 6, 3],
        [100, 6, 3],
        [100, 8, 2],
        [100, 8, 2],
        [105, 7, 1],
      ],
      [
        [100, 6, 2],
        [100, 6, 2],
        [100, 6, 2],
        [100, 8, 2],
        [100, 8, 2],
        [105, 7, 1],
      ],
    ],
  ] as const)(
    "progresses a %s back squat from %s kg, every set at the first set’s reps and weight and its own RIR",
    (level, weightKg, firstSets, lastSet) => {
      // act
      const weeks = ProgramProgression.resolvedWeeks(
        squatRow(weightKg),
        context({ level, exercise: squat }),
      );

      // assert
      expect(setTable(weeks)).toEqual(firstSets);
      expect(setTable(weeks, 2)).toEqual(firstSets);
      expect(setTable(weeks, 3)).toEqual(lastSet);
      expect(workingCounts(weeks)).toEqual([4, 4, 4, 4, 4, 4]);
    },
  );

  it.each([
    [
      "beginner",
      6,
      [
        [6, 10, 3],
        [6, 11, 3],
        [6, 12, 3],
        [6, 13, 3],
        [6, 14, 3],
        [6, 15, 3],
      ],
      [
        [6, 10, 2],
        [6, 11, 2],
        [6, 12, 2],
        [6, 13, 2],
        [6, 14, 2],
        [6, 15, 2],
      ],
    ],
    [
      "intermediate",
      10,
      [
        [10, 10, 3],
        [10, 10, 3],
        [10, 11, 3],
        [10, 12, 2],
        [10, 13, 2],
        [10, 14, 1],
      ],
      [
        [10, 10, 2],
        [10, 10, 2],
        [10, 11, 2],
        [10, 12, 2],
        [10, 13, 2],
        [10, 14, 1],
      ],
    ],
    [
      "advanced",
      14,
      [
        [14, 10, 3],
        [14, 10, 3],
        [14, 10, 3],
        [14, 12, 2],
        [14, 12, 2],
        [14, 13, 1],
      ],
      [
        [14, 10, 2],
        [14, 10, 2],
        [14, 10, 2],
        [14, 12, 2],
        [14, 12, 2],
        [14, 13, 1],
      ],
    ],
  ] as const)(
    "progresses a %s dumbbell curl from %s kg, every set at the first set’s reps and weight and its own RIR",
    (level, weightKg, firstSets, lastSet) => {
      // act
      const weeks = ProgramProgression.resolvedWeeks(
        curlRow(weightKg),
        context({ level, exercise: curl }),
      );

      // assert
      expect(setTable(weeks)).toEqual(firstSets);
      expect(setTable(weeks, 2)).toEqual(lastSet);
    },
  );

  it("shows reps as the range from this week up to the top and one RIR per set", () => {
    // act
    const sets = ProgramProgression.workingSetsOf(
      ProgramProgression.resolvedWeek(squatRow(70), 6, intermediate),
    );

    // assert
    expect(sets[0].reps.value).toEqual({ min: 7, max: 8 });
    expect(sets.map((set) => set.rir.value)).toEqual([1, 1, 1, 1]);
  });

  it("holds the load at the top of the range with a note when the next barbell load is too heavy", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(
      squatRow(40),
      context({ level: "beginner", exercise: squat }),
    );

    // assert
    expect(weeks.map(noteOf)).toEqual([
      undefined,
      undefined,
      undefined,
      "step-too-large",
      "step-too-large",
      undefined,
    ]);
    expect(ProgramProgression.workingSetsOf(weeks[3])[0].reps.value).toEqual({
      min: 8,
      max: 8,
    });
  });
});

describe("ProgramProgression first week and sources", () => {
  it("starts the first week from the block defaults, all suggested until the coach types", () => {
    // act
    const [week] = ProgramProgression.resolvedWeeks(squatRow(70), intermediate);

    // assert
    expect(week.changed).toBe(false);
    expect(ProgramProgression.workingSetsOf(week)[0]).toEqual({
      setId: SET_1,
      kind: "working",
      added: false,
      reps: { value: { min: 6, max: 8 }, source: "suggested" },
      rir: { value: 3, source: "suggested" },
      weightKg: { value: 70, source: "suggested" },
    });
  });

  it("marks only the first-week values the coach typed and suggests the later weeks from them", () => {
    // arrange
    const stored = typed(squatRow(), { week: 1 }, { weightKg: 70 });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(ProgramProgression.workingSetsOf(weeks[0])[0].weightKg).toEqual({
      value: 70,
      source: "typed",
    });
    expect(ProgramProgression.workingSetsOf(weeks[0])[0].reps.source).toBe(
      "suggested",
    );
    expect(weeks[0].changed).toBe(true);
    expect(setTable(weeks)).toEqual(
      setTable(ProgramProgression.resolvedWeeks(squatRow(70), intermediate)),
    );
    expect(ProgramProgression.workingSetsOf(weeks[4])[0].weightKg).toEqual({
      value: 75,
      source: "suggested",
    });
    expect(weeks[4].changed).toBe(false);
  });

  it("takes a reps range typed in the first week as the range later weeks progress in", () => {
    // arrange
    const stored = typed(
      squatRow(70),
      { week: 1 },
      { reps: { min: 8, max: 10 } },
    );

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(
      weeks.map(
        (week) => ProgramProgression.workingSetsOf(week)[0].reps.value.max,
      ),
    ).toEqual([10, 10, 10, 10, 10, 10]);
    expect(ProgramProgression.workingSetsOf(weeks[0])[0].reps).toEqual({
      value: { min: 8, max: 10 },
      source: "typed",
    });
  });

  it("progresses each set of the first week on its own", () => {
    // arrange
    const stored = typed(
      squatRow(70),
      { week: 1 },
      { reps: { min: 5, max: 5 }, weightKg: 85 },
    );

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(
      weeks.map((week) => ProgramProgression.workingSetsOf(week)[0].reps.value),
    ).toEqual(weeks.map(() => ({ min: 5, max: 5 })));
    expect(
      ProgramProgression.workingSetsOf(weeks[5])[0].weightKg.value,
    ).toBeGreaterThan(85);
    expect(setTable(weeks, 1)).toEqual(
      setTable(ProgramProgression.resolvedWeeks(squatRow(70), intermediate)),
    );
    expect(ProgramProgression.hasDifferentWorkingSets(weeks[2])).toBe(true);
  });
});

describe("ProgramProgression RIR taper", () => {
  it("keeps RIR flat in a Foundation block", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(
      squatRow(70),
      context({
        level: "advanced",
        exercise: squat,
        block: { type: "foundation" },
      }),
    );

    // assert
    expect(
      weeks.map((week) =>
        ProgramProgression.workingSetsOf(week).map((set) => set.rir.value),
      ),
    ).toEqual(weeks.map(() => [3, 3, 3, 2]));
  });

  it("tapers a Strength block toward RIR 2", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(
      squatRow(70),
      context({
        level: "intermediate",
        exercise: squat,
        block: { type: "strength", weeks: 4 },
      }),
    );

    // assert
    expect(
      weeks.map((week) => ProgramProgression.workingSetsOf(week)[0].rir.value),
    ).toEqual([3, 3, 3, 2]);
    expect(
      weeks.map((week) => ProgramProgression.workingSetsOf(week)[3].rir.value),
    ).toEqual([2, 2, 2, 2]);
  });

  it("keeps RIR flat when the first week already sits at the floor", () => {
    // arrange
    const atFloor = row({
      exerciseId: "squat",
      startSets: startSets({
        count: 1,
        reps: { min: 6, max: 8 },
        rir: 1,
        weightKg: 70,
      }),
    });

    // act
    const weeks = ProgramProgression.resolvedWeeks(atFloor, intermediate);

    // assert
    expect(
      weeks.map((week) => ProgramProgression.workingSetsOf(week)[0].rir.value),
    ).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

describe("ProgramProgression short blocks", () => {
  it("returns the first week only for a one-week block", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(
      squatRow(70),
      context({ level: "intermediate", exercise: squat, block: { weeks: 1 } }),
    );

    // assert
    expect(setTable(weeks)).toEqual([[70, 6, 3]]);
  });

  it("gives a two-week block one week of capacity gain and no RIR taper", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(
      squatRow(100),
      context({ level: "beginner", exercise: squat, block: { weeks: 2 } }),
    );

    // assert
    expect(setTable(weeks)).toEqual([
      [100, 6, 3],
      [100, 7, 3],
    ]);
  });

  it("keeps RIR flat in a two-week block for an advanced client", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(
      squatRow(100),
      context({ level: "advanced", exercise: squat, block: { weeks: 2 } }),
    );

    // assert
    expect(
      weeks.map((week) => ProgramProgression.workingSetsOf(week)[0].rir.value),
    ).toEqual([3, 3]);
  });
});

describe("ProgramProgression without a load to step", () => {
  it("progresses reps and RIR when there is no starting weight", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(
      squatRow(undefined),
      intermediate,
    );

    // assert
    expect(setTable(weeks)).toEqual([
      [undefined, 6, 3],
      [undefined, 6, 3],
      [undefined, 7, 3],
      [undefined, 8, 2],
      [undefined, 8, 2],
      [undefined, 8, 1],
    ]);
  });

  it("adds five seconds a week to a timed row, holds RIR and notes the hold at the top", () => {
    // arrange
    const timed = row({
      exerciseId: "plank",
      startSets: startSets({ count: 2, reps: { min: 30, max: 45 }, rir: 3 }),
    });

    // act
    const weeks = ProgramProgression.resolvedWeeks(
      timed,
      context({ level: "intermediate", exercise: plank }),
    );

    // assert
    expect(setTable(weeks)).toEqual([
      [undefined, 30, 3],
      [undefined, 35, 3],
      [undefined, 40, 3],
      [undefined, 45, 3],
      [undefined, 45, 3],
      [undefined, 45, 3],
    ]);
    expect(weeks.map(noteOf)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      "progress-the-variation",
      "progress-the-variation",
    ]);
  });

  it("adds five seconds every second week for an advanced client", () => {
    // arrange
    const timed = row({
      exerciseId: "plank",
      startSets: startSets({ count: 1, reps: { min: 30, max: 60 }, rir: 3 }),
    });

    // act
    const weeks = ProgramProgression.resolvedWeeks(
      timed,
      context({ level: "advanced", exercise: plank }),
    );

    // assert
    expect(
      weeks.map(
        (week) => ProgramProgression.workingSetsOf(week)[0].reps.value.min,
      ),
    ).toEqual([30, 30, 35, 35, 40, 40]);
  });

  it("progresses only reps on a bodyweight row and asks for a harder variation at the top", () => {
    // arrange
    const bodyweight = row({
      exerciseId: "pushUp",
      slot: "B",
      startSets: startSets({ count: 3, reps: { min: 8, max: 12 }, rir: 3 }),
    });

    // act
    const weeks = ProgramProgression.resolvedWeeks(
      bodyweight,
      context({ level: "beginner", exercise: pushUp }),
    );

    // assert
    expect(
      weeks.map(
        (week) => ProgramProgression.workingSetsOf(week)[0].reps.value.min,
      ),
    ).toEqual([8, 9, 10, 11, 12, 12]);
    expect(noteOf(weeks[5])).toBe("harder-variation-or-add-load");
    expect(
      weeks.every(
        (week) =>
          ProgramProgression.workingSetsOf(week)[0].weightKg.value ===
          undefined,
      ),
    ).toBe(true);
  });

  it.each([
    [
      "a custom progression rule",
      squatRow(70, {
        progression: { kind: "custom", text: "Add a rep when it feels easy" },
      }),
      squat,
      "hypertrophy",
    ],
    [
      "a distance row",
      row({
        exerciseId: "sled",
        startSets: startSets({
          count: 2,
          reps: { min: 20, max: 20 },
          rir: 3,
          weightKg: 70,
        }),
      }),
      sledPush,
      "hypertrophy",
    ],
    ["a Deload block", squatRow(70), squat, "deload"],
  ] as const)(
    "repeats the first week every week for %s",
    (_, held, chosen, type) => {
      // act
      const shape = {
        level: "intermediate",
        exercise: chosen,
        block: { type },
      } as const;
      const weeks = ProgramProgression.resolvedWeeks(held, context(shape));

      // assert
      const sets = weeks.map((week) => setsAtWeek(held, week.week, shape));
      expect(sets).toEqual(weeks.map(() => sets[0]));
      expect(weeks.every((week) => noteOf(week) === undefined)).toBe(true);
    },
  );
});

describe("ProgramProgression a change in a later week stays in that week", () => {
  it("keeps a weight typed in week 3 to week 3 and leaves every other week as suggested", () => {
    // arrange
    const plain = ProgramProgression.resolvedWeeks(squatRow(70), intermediate);
    const stored = typed(squatRow(70), { week: 3 }, { weightKg: 80 });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(ProgramProgression.workingSetsOf(weeks[2])[0].weightKg).toEqual({
      value: 80,
      source: "typed",
    });
    expect(ProgramProgression.workingSetsOf(weeks[2])[0].reps).toEqual(
      ProgramProgression.workingSetsOf(plain[2])[0].reps,
    );
    const otherWeeks = (table: ReturnType<typeof setTable>) =>
      table.filter((_, index) => index !== 2);
    expect(otherWeeks(setTable(weeks))).toEqual(otherWeeks(setTable(plain)));
    expect(setTable(weeks, 1)).toEqual(setTable(plain, 1));
    expect(weeks.map((week) => week.changed)).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
    ]);
  });

  it("starts no weight suggestions from a weight typed in a later week", () => {
    // arrange
    const stored = typed(squatRow(undefined), { week: 3 }, { weightKg: 70 });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(
      weeks.map(
        (week) => ProgramProgression.workingSetsOf(week)[0].weightKg.value,
      ),
    ).toEqual([undefined, undefined, 70, undefined, undefined, undefined]);
  });

  it("lets a first-week change flow into the values a later week left alone, and keeps what that week typed", () => {
    // arrange
    const stored = typed(
      squatRow(70),
      { week: 5 },
      { reps: { min: 6, max: 6 } },
    );

    // act
    const weeks = ProgramProgression.resolvedWeeks(
      typed(stored, { week: 1 }, { weightKg: 100 }),
      intermediate,
    );

    // assert
    const fromHundred = ProgramProgression.workingSetsOf(
      ProgramProgression.resolvedWeek(squatRow(100), 5, intermediate),
    )[0].weightKg.value;
    expect(ProgramProgression.workingSetsOf(weeks[4])[0].reps).toEqual({
      value: { min: 6, max: 6 },
      source: "typed",
    });
    expect(ProgramProgression.workingSetsOf(weeks[4])[0].weightKg).toEqual({
      value: fromHundred,
      source: "suggested",
    });
    expect(
      ProgramProgression.workingSetsOf(weeks[4])[0].weightKg.value,
    ).toBeGreaterThanOrEqual(100);
  });

  it("repeats the first week under a custom rule and keeps a value typed later to its own week", () => {
    // arrange
    const custom = squatRow(70, {
      progression: { kind: "custom", text: "Coach decides" },
    });
    const stored = typed(
      custom,
      { week: 3 },
      { weightKg: 80, reps: { min: 5, max: 5 } },
    );

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(
      weeks.map(
        (week) => ProgramProgression.workingSetsOf(week)[0].weightKg.value,
      ),
    ).toEqual([70, 70, 80, 70, 70, 70]);
    expect(ProgramProgression.workingSetsOf(weeks[3])[0].reps.value).toEqual({
      min: 6,
      max: 8,
    });
  });

  it("drops the progression note of a set whose reps or weight the coach typed that week", () => {
    // arrange
    const stored = typed(squatRow(40), { week: 4 }, { weightKg: 42.5 });

    // act
    const week = ProgramProgression.resolvedWeek(
      stored,
      4,
      context({ level: "beginner", exercise: squat }),
    );

    // assert
    expect(ProgramProgression.workingSetsOf(week)[0].note).toBeUndefined();
    expect(ProgramProgression.workingSetsOf(week)[1].note).toBe(
      "step-too-large",
    );
    expect(noteOf(week)).toBe("step-too-large");
  });
});

describe("ProgramProgression working sets of one kind", () => {
  const repsAndWeight = (week: ResolvedWeek) =>
    ProgramProgression.workingSetsOf(week).map((set) => [
      set.reps.value.min,
      set.weightKg.value,
    ]);
  const rirsOf = (week: ResolvedWeek) =>
    ProgramProgression.workingSetsOf(week).map((set) => set.rir.value);

  it.each([
    ["intermediate", "hypertrophy"],
    ["advanced", "hypertrophy"],
    ["intermediate", "strength"],
    ["advanced", "strength"],
  ] as const)(
    "keeps a default %s %s exercise on one kind of set every week",
    (level, type) => {
      // act
      const weeks = ProgramProgression.resolvedWeeks(
        squatRow(70),
        context({ level, exercise: squat, block: { type } }),
      );

      // assert
      const rirs = (week: ResolvedWeek) =>
        ProgramProgression.workingSetsOf(week).map((set) => set.rir.value);
      expect(
        weeks.every(
          (week) => !ProgramProgression.hasDifferentWorkingSets(week),
        ),
      ).toBe(true);
      expect(weeks.every((week) => rirs(week)[3] <= rirs(week)[0])).toBe(true);
    },
  );

  it("keeps later weeks of one kind when one set’s first-week RIR is typed", () => {
    // arrange
    const stored = typed(squatRow(70), { week: 1, setId: "set-3" }, { rir: 1 });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(
      weeks.every((week) => !ProgramProgression.hasDifferentWorkingSets(week)),
    ).toBe(true);
    expect(weeks.map((week) => rirsOf(week)[2])).toEqual([1, 1, 1, 1, 1, 1]);
    expect(weeks.map(repsAndWeight)).toEqual(
      ProgramProgression.resolvedWeeks(squatRow(70), intermediate).map(
        repsAndWeight,
      ),
    );
  });

  it("moves the whole group when the first set’s first-week RIR is typed, since its chain leads the group", () => {
    // arrange
    const stored = typed(squatRow(70), { week: 1 }, { rir: 1 });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(
      weeks.every((week) => !ProgramProgression.hasDifferentWorkingSets(week)),
    ).toBe(true);
    expect(weeks.map(repsAndWeight)).not.toEqual(
      ProgramProgression.resolvedWeeks(squatRow(70), intermediate).map(
        repsAndWeight,
      ),
    );
    expect(rirsOf(weeks[5])).toEqual([1, 1, 1, 1]);
  });

  it("keeps a value typed on one set in a later week to that set and week", () => {
    // arrange
    const stored = typed(
      squatRow(70),
      { week: 4, setId: "set-2" },
      { reps: { min: 10, max: 10 } },
    );

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(ProgramProgression.workingSetsOf(weeks[3])[1].reps).toEqual({
      value: { min: 10, max: 10 },
      source: "typed",
    });
    expect(
      weeks
        .filter((_, index) => index !== 3)
        .every((week) => !ProgramProgression.hasDifferentWorkingSets(week)),
    ).toBe(true);
  });

  it("gives a set made a different kind in the first week its own chain, and takes it back once it matches again", () => {
    // arrange
    const heavier = typed(squatRow(70), { week: 1 }, { weightKg: 80 });
    const plain = ProgramProgression.resolvedWeeks(squatRow(70), intermediate);
    const followers = (week: ResolvedWeek) => repsAndWeight(week).slice(1);

    // act
    const split = ProgramProgression.resolvedWeeks(heavier, intermediate);
    const rejoined = ProgramProgression.resolvedWeeks(
      typed(heavier, { week: 1 }, { weightKg: 70 }),
      intermediate,
    );

    // assert
    expect(
      split.every((week) => ProgramProgression.hasDifferentWorkingSets(week)),
    ).toBe(true);
    expect(split.map(followers)).toEqual(plain.map(followers));
    expect(rejoined.map(repsAndWeight)).toEqual(plain.map(repsAndWeight));
  });

  it("carries the group’s progression note to every set of the group", () => {
    // act
    const week = ProgramProgression.resolvedWeek(
      squatRow(40),
      4,
      context({ level: "beginner", exercise: squat }),
    );

    // assert
    expect(
      ProgramProgression.workingSetsOf(week).map((set) => set.note),
    ).toEqual([
      "step-too-large",
      "step-too-large",
      "step-too-large",
      "step-too-large",
    ]);
    expect(noteOf(week)).toBe("step-too-large");
  });
});

describe("ProgramProgression the sets of a week", () => {
  it("lists the warm-up sets before the working sets as the client reads them", () => {
    // arrange
    const warmedUp = squatRow(70, {
      startSets: startSets(
        { count: 2, reps: { min: 6, max: 8 }, rir: 3, weightKg: 70 },
        WARM_UPS.slice(0, 1),
      ),
    });

    // act
    const sets = setsAtWeek(warmedUp, 2, {
      level: "intermediate",
      exercise: squat,
    });

    // assert
    expect(sets).toEqual([
      { kind: "warm-up", reps: { min: 8, max: 8 }, weightKg: 20 },
      { kind: "working", reps: { min: 6, max: 8 }, rir: 3, weightKg: 70 },
      { kind: "working", reps: { min: 6, max: 8 }, rir: 3, weightKg: 70 },
    ]);
  });

  it("reads working sets that differ only in RIR as the same kind of set", () => {
    // act
    const week = ProgramProgression.resolvedWeek(squatRow(70), 1, intermediate);

    // assert
    expect(
      ProgramProgression.workingSetsOf(week).map((set) => set.rir.value),
    ).toEqual([3, 3, 3, 2]);
    expect(ProgramProgression.hasDifferentWorkingSets(week)).toBe(false);
  });
  it("carries a set switched in the first week into every later week, where it progresses as a working set", () => {
    // arrange
    const stored = squatRow(70, {
      startSets: startSets(
        { count: 3, reps: { min: 6, max: 8 }, rir: 3, weightKg: 70 },
        WARM_UPS,
      ),
    });

    // act
    const weeks = ProgramProgression.resolvedWeeks(
      changedIn(stored, 1, { switched: ["warm-up-2"] }),
      intermediate,
    );

    // assert
    expect(
      weeks.every(
        (week) =>
          week.sets[1].setId === "warm-up-2" && week.sets[1].kind === "working",
      ),
    ).toBe(true);
    expect(workingCounts(weeks)).toEqual([4, 4, 4, 4, 4, 4]);
    expect(weeks.map((week) => week.sets[1].reps.value.min)).toEqual([
      5, 5, 5, 5, 5, 5,
    ]);
    expect(weeks.map((week) => week.changed)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("resolves only the weeks the block has, and finds a later week’s changes again when it grows back", () => {
    // arrange
    const withFifth = changedIn(squatRow(70), 6, {
      added: [
        addedSet("set-5", { reps: { min: 7, max: 8 }, rir: 1, weightKg: 75 }),
      ],
    });
    const stored = typed(withFifth, { week: 6 }, { weightKg: 90 });
    const shorter = context({
      level: "intermediate",
      exercise: squat,
      block: { weeks: 4 },
    });

    // act
    const short = ProgramProgression.resolvedWeeks(stored, shorter);
    const full = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(workingCounts(short)).toEqual([4, 4, 4, 4]);
    expect(workingCounts(full)).toEqual([4, 4, 4, 4, 4, 5]);
    expect(ProgramProgression.workingSetsOf(full[5])[0].weightKg).toEqual({
      value: 90,
      source: "typed",
    });
  });
});

describe("ProgramProgression workingSetRuns", () => {
  it("runs neighbouring sets of one kind together in the order they are performed, each run with its RIR span", () => {
    // arrange
    const stored = typed(
      typed(
        squatRow(70),
        { week: 2, setId: "set-2" },
        { reps: { min: 5, max: 5 } },
      ),
      { week: 2, setId: "set-4" },
      { rir: 1 },
    );

    // act
    const runs = ProgramProgression.workingSetRuns(
      ProgramProgression.resolvedWeek(stored, 2, intermediate),
    );

    // assert
    expect(runs.map((run) => [run.set.setId, run.count, run.rir])).toEqual([
      ["set-1", 1, { min: 3, max: 3 }],
      ["set-2", 1, { min: 3, max: 3 }],
      ["set-3", 2, { min: 1, max: 3 }],
    ]);
  });
});

describe("ProgramProgression progression facts of a block", () => {
  it("tells the calibration week and the first loading week apart", () => {
    // arrange
    const calibrating = { calibrationWeek: true };
    const loading = { calibrationWeek: false };

    // act
    const facts = [
      ProgramProgression.isCalibrationWeek(calibrating, 1),
      ProgramProgression.isCalibrationWeek(calibrating, 2),
      ProgramProgression.isCalibrationWeek(loading, 1),
      ProgramProgression.firstLoadingWeek(calibrating),
      ProgramProgression.firstLoadingWeek(loading),
    ];

    // assert
    expect(facts).toEqual([true, false, false, 2, 1]);
  });

  it("progresses a double-progression row and holds a custom rule, a Deload block and a distance row", () => {
    // act
    const answers = [
      ProgramProgression.isProgressing(squatRow(70), intermediate),
      ProgramProgression.isProgressing(
        squatRow(70, { progression: { kind: "custom", text: "" } }),
        intermediate,
      ),
      ProgramProgression.isProgressing(
        squatRow(70),
        context({
          level: "intermediate",
          exercise: squat,
          block: { type: "deload" },
        }),
      ),
      ProgramProgression.isProgressing(
        squatRow(70),
        context({ level: "intermediate", exercise: sledPush }),
      ),
    ];

    // assert
    expect(answers).toEqual([true, false, false, false]);
  });
});

describe("ProgramProgression calibration week", () => {
  const calibration = context({
    level: "intermediate",
    exercise: squat,
    block: { calibrationWeek: true },
  });

  it("leaves the first week without a weight and progresses from the weight typed in the second", () => {
    // arrange
    const calibrating = squatRow(undefined, {
      startSets: startSets(
        { count: 4, reps: { min: 6, max: 8 }, rir: 3 },
        WARM_UPS,
      ),
    });
    const stored = typed(calibrating, { week: 2 }, { weightKg: 70 });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, calibration);

    // assert
    expect(setTable(weeks)).toEqual([
      [undefined, 6, 3],
      [70, 6, 3],
      [70, 6, 3],
      [70, 8, 2],
      [70, 8, 2],
      [75, 7, 1],
    ]);
    expect(setTable(weeks, 1).map(([weight]) => weight)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(
      ProgramProgression.rowAtWeek(stored, 1, calibration).sets.slice(0, 2),
    ).toEqual([
      { kind: "warm-up", reps: { min: 8, max: 8 } },
      { kind: "warm-up", reps: { min: 5, max: 5 } },
    ]);
  });

  it("starts no weight suggestions from a weight typed in the calibration week when the set starts without one", () => {
    // arrange
    const stored = typed(squatRow(undefined), { week: 1 }, { weightKg: 60 });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, calibration);

    // assert
    expect(setTable(weeks).map(([weight]) => weight)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("carries the sets, reps and RIR of the calibration week into the second week and keeps second-week reps there", () => {
    // arrange
    const withFifth = changedIn(
      typed(squatRow(70), { week: 1 }, { rir: 4, weightKg: 60 }),
      1,
      {
        added: [addedSet("set-5", { reps: { min: 6, max: 8 }, rir: 2 })],
      },
    );
    const stored = typed(withFifth, { week: 2 }, { reps: { min: 5, max: 5 } });

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, calibration);

    // assert
    expect(ProgramProgression.workingSetsOf(weeks[0])[0]).toMatchObject({
      rir: { value: 4, source: "typed" },
      weightKg: { value: undefined, source: "suggested" },
    });
    expect(ProgramProgression.workingSetsOf(weeks[1])[0]).toMatchObject({
      rir: { value: 4 },
      weightKg: { value: 70 },
      reps: { value: { min: 5, max: 5 }, source: "typed" },
    });
    expect(ProgramProgression.workingSetsOf(weeks[2])[0].reps.source).toBe(
      "suggested",
    );
    expect(workingCounts(weeks)).toEqual([5, 5, 5, 5, 5, 5]);
  });

  it("ignores a weight typed in the first week while the block has a calibration week and reads it again once it has none", () => {
    // arrange
    const stored = typed(squatRow(70), { week: 1 }, { weightKg: 60 });

    // act
    const calibrating = ProgramProgression.resolvedWeek(stored, 1, calibration);
    const loading = ProgramProgression.resolvedWeek(stored, 1, intermediate);

    // assert
    expect(RowWeeks.typedAt(stored, { week: 1, setId: SET_1 })).toEqual({
      weightKg: 60,
    });
    expect(ProgramProgression.workingSetsOf(calibrating)[0].weightKg).toEqual({
      value: undefined,
      source: "suggested",
    });
    expect(ProgramProgression.workingSetsOf(loading)[0].weightKg).toEqual({
      value: 60,
      source: "typed",
    });
  });
});

describe("ProgramProgression calibration warm-up weights", () => {
  const calibration = context({
    level: "intermediate",
    exercise: squat,
    block: { calibrationWeek: true },
  });
  const warmUpStartingAt = (weightKg: number) =>
    squatRow(70, {
      startSets: startSets(
        { count: 2, reps: { min: 6, max: 8 }, rir: 3, weightKg: 70 },
        [WARM_UPS[0], { ...WARM_UPS[1], weightKg }],
      ),
    });
  const warmUpWeights = (stored: ExerciseRow) =>
    ProgramProgression.resolvedWeeks(stored, calibration)
      .slice(1)
      .map((week) => week.sets[1].weightKg.value);

  it("ignores a warm-up weight typed in the calibration week", () => {
    // arrange
    const stored = typed(
      warmUpStartingAt(40),
      { week: 1, setId: "warm-up-2" },
      { weightKg: 55 },
    );

    // act
    const weights = warmUpWeights(stored);

    // assert
    expect(weights).toEqual(warmUpWeights(warmUpStartingAt(40)));
  });

  it("starts later warm-up weights from the one typed in the second week", () => {
    // arrange
    const stored = typed(
      warmUpStartingAt(40),
      { week: 2, setId: "warm-up-2" },
      { weightKg: 50 },
    );

    // act
    const weights = warmUpWeights(stored);

    // assert
    expect(weights).toEqual(warmUpWeights(warmUpStartingAt(50)));
  });
});

describe("ProgramProgression warm-up weights", () => {
  const warmedUp = squatRow(70, {
    startSets: startSets(
      { count: 2, reps: { min: 6, max: 8 }, rir: 3, weightKg: 70 },
      WARM_UPS,
    ),
  });

  it("scales warm-up weights with the week’s heaviest working set, rounded to the step", () => {
    // act
    const weeks = ProgramProgression.resolvedWeeks(warmedUp, intermediate);

    // assert
    expect(weeks[0].sets.slice(0, 2).map((set) => set.weightKg.value)).toEqual([
      20, 40,
    ]);
    expect(weeks[4].sets.slice(0, 2).map((set) => set.weightKg.value)).toEqual([
      20, 45,
    ]);
  });

  it("follows a heavier set typed in a later week in that week only", () => {
    // arrange
    const stored = typed(
      warmedUp,
      { week: 2, setId: "set-2" },
      { weightKg: 140 },
    );

    // act
    const weeks = ProgramProgression.resolvedWeeks(stored, intermediate);

    // assert
    expect(weeks[1].sets.slice(0, 2).map((set) => set.weightKg)).toEqual([
      { value: 40, source: "suggested" },
      { value: 80, source: "suggested" },
    ]);
    expect(weeks[2].sets.slice(0, 2).map((set) => set.weightKg.value)).toEqual([
      20, 40,
    ]);
  });

  it("keeps a warm-up weight typed in a week as typed", () => {
    // arrange
    const stored = typed(
      warmedUp,
      { week: 5, setId: "warm-up-2" },
      { weightKg: 50 },
    );

    // act
    const week = ProgramProgression.resolvedWeek(stored, 5, intermediate);

    // assert
    expect(week.sets[1].weightKg).toEqual({ value: 50, source: "typed" });
  });
});

describe("ProgramProgression rowAtWeek", () => {
  it("reads as the week’s flat list of sets for the client", () => {
    // arrange
    const stored = typed(
      changedIn(squatRow(70), 2, { removed: ["set-2", "set-3", "set-4"] }),
      { week: 2 },
      { weightKg: 75 },
    );

    // act
    const week = ProgramProgression.rowAtWeek(stored, 2, intermediate);

    // assert
    expect(week).not.toHaveProperty("startSets");
    expect(week).not.toHaveProperty("weekChanges");
    expect(week.sets).toEqual([
      { kind: "working", reps: { min: 6, max: 8 }, rir: 3, weightKg: 75 },
    ]);
  });
});
