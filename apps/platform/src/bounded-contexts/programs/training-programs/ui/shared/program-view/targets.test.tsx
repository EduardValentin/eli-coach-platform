// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  WeekEditing,
  type ExerciseRow,
  type LibraryExercise,
  type ProgressionContext,
  type SetSpec,
  type WeekRow,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { rowTargets, weekRangeTargets } from "./targets";
import { TargetsSummary } from "./targets-summary";

afterEach(cleanup);

function rowOf(sets: SetSpec[], restSeconds = 90): WeekRow {
  return {
    id: "row-1",
    exerciseId: "squat",
    slot: "A",
    restSeconds,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    sets,
  };
}

function working(reps: [number, number], rir: number): SetSpec {
  return { kind: "working", reps: { min: reps[0], max: reps[1] }, rir };
}

function readTargets(row: WeekRow, repsSuffix = ""): Record<string, string> {
  const { container } = render(
    <TargetsSummary items={rowTargets(row, repsSuffix)} size="sm" />,
  );
  const terms = [...container.querySelectorAll("dt")].map(
    (term) => term.textContent ?? "",
  );
  const values = [...container.querySelectorAll("dd")].map(
    (value) => value.textContent ?? "",
  );

  return Object.fromEntries(terms.map((term, index) => [term, values[index]]));
}

describe("rowTargets", () => {
  it("reads warm-up sets, working sets, RIR and rest", () => {
    // arrange
    const warmUp: SetSpec = { kind: "warm-up", reps: { min: 8, max: 8 } };
    const row = rowOf([
      warmUp,
      working([6, 10], 2),
      working([6, 10], 2),
      working([6, 10], 1),
    ]);

    // act
    const targets = readTargets(row, " s");

    // assert
    expect(targets).toEqual({
      "Warm-up": "1 set",
      Working: "3 sets × 6–10 s",
      RIR: "1–2",
      Rest: "1:30",
    });
  });

  it("says a row without sets has none yet", () => {
    // arrange
    const row = rowOf([]);

    // act
    const targets = readTargets(row);

    // assert
    expect(targets).toEqual({ Sets: "None yet" });
  });

  it("calls working sets of different kinds varied", () => {
    // arrange
    const row = rowOf([working([5, 5], 2), working([8, 10], 2)]);

    // act
    const targets = readTargets(row);

    // assert
    expect(targets).toEqual({
      Working: "2 sets, varied",
      RIR: "2",
      Rest: "1:30",
    });
  });
});

const squat: LibraryExercise = {
  id: "squat",
  name: "squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  pattern: "squat",
  role: "main-compound",
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: ["Barbell", "Squat rack"],
  tags: [],
  cues: "",
  videoPath: null,
  archived: false,
};
const FIRST_PLAN_WEEK = 5;
const TRAJECTORY = "60 → 65 kg · RIR 3 → 1";
const TRAJECTORY_SPOKEN = "60 to 65 kg, RIR 3 to 1";

type BlockOfContext = ProgressionContext["block"];
type WorkingStart = { rir: number; lastSetRir?: number };

function context(block: Partial<BlockOfContext> = {}): ProgressionContext {
  return {
    level: "intermediate",
    exercise: squat,
    block: { type: "hypertrophy", weeks: 6, calibrationWeek: false, ...block },
  };
}

function squatRow(
  { rir, lastSetRir = rir }: WorkingStart = { rir: 3 },
): ExerciseRow {
  return {
    id: "r",
    exerciseId: "squat",
    slot: "A",
    startSets: [1, 2, 3].map((number) => ({
      id: `set-${number}`,
      kind: "working" as const,
      start: {
        reps: { min: 6, max: 8 },
        rir: number === 3 ? lastSetRir : rir,
        weightKg: 60,
      },
    })),
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function withExtraSetIn(
  row: ExerciseRow,
  weeks: number[],
  blockContext: ProgressionContext,
): ExerciseRow {
  const editing = new WeekEditing({ newId: () => crypto.randomUUID() });

  return weeks.reduce(
    (current, week) => editing.withSetAdded(current, week, blockContext),
    row,
  );
}

function summary(
  row: ExerciseRow,
  blockContext: ProgressionContext,
): { term: string; shown: string; spoken: string } {
  const [{ term, value }] = weekRangeTargets(
    row,
    blockContext,
    FIRST_PLAN_WEEK,
  );
  const { container } = render(<>{value}</>);

  return {
    term,
    shown:
      container.querySelector("[aria-hidden]")?.textContent ??
      container.textContent ??
      "",
    spoken:
      container.querySelector(".sr-only")?.textContent ??
      container.textContent ??
      "",
  };
}

function differingIn(weeks: number[], blockContext = context()) {
  return summary(withExtraSetIn(squatRow(), weeks, blockContext), blockContext);
}

describe("weekRangeTargets when weeks differ", () => {
  it("names the one week that differs, after the change among the other weeks", () => {
    // arrange
    const weeks = [5];

    // act
    const result = differingIn(weeks);

    // assert
    expect(result).toEqual({
      term: "Progression",
      shown: `${TRAJECTORY} · week 9 differs`,
      spoken: `${TRAJECTORY_SPOKEN}, week 9 differs`,
    });
  });

  it("lists two weeks that are not adjacent", () => {
    // arrange
    const weeks = [2, 5];

    // act
    const result = differingIn(weeks);

    // assert
    expect(result.shown).toBe(`${TRAJECTORY} · weeks 6, 9 differ`);
    expect(result.spoken).toBe(`${TRAJECTORY_SPOKEN}, weeks 6, 9 differ`);
  });

  it("collapses a run of three weeks into a range", () => {
    // arrange
    const weeks = [2, 3, 4];

    // act
    const result = differingIn(weeks);

    // assert
    expect(result.shown).toBe(`${TRAJECTORY} · weeks 6–8 differ`);
  });

  it("keeps two adjacent weeks listed one by one", () => {
    // arrange
    const weeks = [3, 4];

    // act
    const result = differingIn(weeks);

    // assert
    expect(result.shown).toBe(`${TRAJECTORY} · weeks 7, 8 differ`);
  });

  it("shows only the differing week when fewer than two weeks are uniform", () => {
    // arrange
    const blockContext = context({ weeks: 2 });
    const row = WeekEditing.withTypedTargets(
      squatRow(),
      { week: 2, setId: "set-3" },
      { weightKg: 50 },
    );

    // act
    const result = summary(row, blockContext);

    // assert
    expect(result.shown).toBe("week 6 differs");
    expect(result.spoken).toBe("week 6 differs");
  });

  it("says every week differs when no loading week matches the first", () => {
    // arrange
    const blockContext = context({ weeks: 3 });
    const row = WeekEditing.withTypedTargets(
      squatRow(),
      { week: 1, setId: "set-3" },
      { weightKg: 50 },
    );

    // act
    const result = summary(row, blockContext);

    // assert
    expect(result.shown).toBe("every week differs");
  });

  it("still names plan weeks in the note when the block has a calibration week", () => {
    // arrange
    const blockContext = context({ calibrationWeek: true });

    // act
    const result = differingIn([5], blockContext);

    // assert
    expect(result.term).toBe("Progression");
    expect(result.shown).toMatch(/ · week 9 differs$/);
  });
});

describe("weekRangeTargets when no week differs", () => {
  it("shows the count change when the counts only rise", () => {
    // arrange
    const weeks = [6];

    // act
    const result = differingIn(weeks);

    // assert
    expect(result.shown).toBe(`3 → 4 sets · ${TRAJECTORY}`);
  });

  it("compares the lowest to highest RIR of the first week with that of the last when the sets step down", () => {
    // arrange
    const blockContext = context({ weeks: 2 });
    const row = [2, 2, 1].reduce(
      (typed, rir, index) =>
        WeekEditing.withTypedTargets(
          typed,
          { week: 2, setId: `set-${index + 1}` },
          { rir },
        ),
      squatRow({ rir: 3, lastSetRir: 2 }),
    );

    // act
    const result = summary(row, blockContext);

    // assert
    expect(result).toEqual({
      term: "Progression",
      shown: "RIR 2–3 → 1–2",
      spoken: "RIR 2–3 to 1–2",
    });
  });

  it("shows the trajectory alone when the weeks are uniform", () => {
    // arrange
    const row = squatRow();

    // act
    const result = summary(row, context());

    // assert
    expect(result.shown).toBe(TRAJECTORY);
  });

  it("shows no Progression item for a one-week block or when nothing moves or differs", () => {
    // arrange
    const held: ExerciseRow = {
      ...squatRow(),
      progression: { kind: "custom", text: "Coach decides" },
    };

    // act
    const targets = [
      weekRangeTargets(squatRow(), context({ weeks: 1 }), FIRST_PLAN_WEEK),
      weekRangeTargets(
        squatRow(),
        context({ weeks: 2, calibrationWeek: true }),
        FIRST_PLAN_WEEK,
      ),
      weekRangeTargets(held, context(), FIRST_PLAN_WEEK),
    ];

    // assert
    expect(targets).toEqual([[], [], []]);
  });
});
