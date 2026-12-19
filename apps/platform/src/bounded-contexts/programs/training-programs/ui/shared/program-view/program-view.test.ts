import { describe, expect, it } from "vitest";

import type {
  LibraryExercise,
  SetSpec,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  counted,
  exerciseNameOf,
  formatRange,
  formatRest,
  musclesAndEquipmentText,
  nonEmptyLines,
  repsSuffix,
  repsUnit,
  roundsItemAmount,
  rirSpan,
  setsBreakdown,
  weekRunsText,
} from "./program-view";

const squat: LibraryExercise = {
  id: "squat",
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  pattern: "squat",
  role: "main-compound",
  primaryMuscles: ["Quadriceps", "Glutes"],
  secondaryMuscles: [],
  equipment: ["Barbell", "Squat rack"],
  tags: [],
  cues: "",
  videoPath: null,
  archived: false,
};

function workingSet(
  reps: [number, number],
  rir: number,
  weightKg?: number,
): SetSpec {
  return {
    kind: "working",
    reps: { min: reps[0], max: reps[1] },
    rir,
    ...(weightKg === undefined ? {} : { weightKg }),
  };
}

describe("roundsItemAmount", () => {
  it("reads seconds for a timed item and reps otherwise", () => {
    // arrange
    const timed = { id: "i1", exerciseId: "x", workSeconds: 30 };
    const counted = { id: "i2", exerciseId: "x", reps: 12 };

    // act
    const texts = [timed, counted].map((item) => roundsItemAmount(item));

    // assert
    expect(texts).toEqual(["30 s", "12 reps"]);
  });

  it("reads one rep in the singular and no reps in the plural", () => {
    // arrange
    const one = { id: "i3", exerciseId: "x", reps: 1 };
    const none = { id: "i4", exerciseId: "x" };

    // act
    const texts = [one, none].map((item) => roundsItemAmount(item));

    // assert
    expect(texts).toEqual(["1 rep", "0 reps"]);
  });
});

describe("counted", () => {
  it("pluralises every count but one", () => {
    // arrange
    const counts = [0, 1, 2];

    // act
    const texts = counts.map((count) => counted(count, "set"));

    // assert
    expect(texts).toEqual(["0 sets", "1 set", "2 sets"]);
  });
});

describe("formatRange", () => {
  it("shows one number when both ends agree and an en dash range otherwise", () => {
    // arrange
    const single = { min: 8, max: 8 };
    const range = { min: 6, max: 10 };

    // act
    const texts = [formatRange(single), formatRange(range)];

    // assert
    expect(texts).toEqual(["8", "6–10"]);
  });
});

describe("formatRest", () => {
  it("reads under a minute as seconds and longer as minutes and seconds", () => {
    // arrange
    const seconds = [45, 60, 75, 180];

    // act
    const texts = seconds.map(formatRest);

    // assert
    expect(texts).toEqual(["45 s", "1:00", "1:15", "3:00"]);
  });
});

describe("rirSpan", () => {
  it("spans the lowest to the highest RIR", () => {
    // arrange
    const rirs = [2, 3, 1];

    // act
    const span = rirSpan(rirs);

    // assert
    expect(span).toEqual({ min: 1, max: 3 });
  });
});

describe("setsBreakdown", () => {
  it("reads sets that differ only in RIR as one kind of set, with the lowest to highest RIR", () => {
    // arrange
    const warmUp: SetSpec = { kind: "warm-up", reps: { min: 8, max: 8 } };
    const sets = [
      warmUp,
      workingSet([6, 10], 2),
      workingSet([6, 10], 2),
      workingSet([6, 10], 1),
    ];

    // act
    const breakdown = setsBreakdown(sets, " s");

    // assert
    expect(breakdown).toEqual({
      warmUp: 1,
      working: 3,
      reps: "6–10 s",
      rir: { min: 1, max: 2 },
    });
  });

  it("gives no reps for working sets that differ in reps or in weight", () => {
    // arrange
    const byReps = [workingSet([5, 5], 2), workingSet([8, 10], 2)];
    const byWeight = [workingSet([8, 10], 2, 60), workingSet([8, 10], 2, 50)];

    // act
    const breakdowns = [setsBreakdown(byReps), setsBreakdown(byWeight)];

    // assert
    expect(breakdowns.map((breakdown) => breakdown.reps)).toEqual([null, null]);
  });

  it("has no RIR when there are no working sets", () => {
    // arrange
    const sets: SetSpec[] = [{ kind: "warm-up", reps: { min: 8, max: 8 } }];

    // act
    const breakdown = setsBreakdown(sets);

    // assert
    expect(breakdown).toEqual({ warmUp: 1, working: 0, reps: null, rir: null });
  });
});

describe("exercise wording", () => {
  it("names an exercise the library no longer has", () => {
    // arrange
    // act
    const names = [exerciseNameOf(squat), exerciseNameOf(undefined)];

    // assert
    expect(names).toEqual(["Back squat", "Exercise removed"]);
  });

  it("lists the primary muscles and the equipment", () => {
    // arrange
    const bare = { ...squat, equipment: [] };

    // act
    const texts = [
      musclesAndEquipmentText(squat),
      musclesAndEquipmentText(bare),
      musclesAndEquipmentText(undefined),
    ];

    // assert
    expect(texts).toEqual([
      "Quadriceps, Glutes · Barbell, Squat rack",
      "Quadriceps, Glutes",
      "",
    ]);
  });

  it("sets the unit after a number, per side when the exercise is", () => {
    // arrange
    const lunge = { ...squat, perSide: true };
    const plank = { ...squat, unit: "time" as const };

    // act
    const suffixes = [squat, lunge, plank].map(repsSuffix);

    // assert
    expect(suffixes).toEqual(["", " per side", " s"]);
  });
});

describe("repsUnit", () => {
  it("names the reps column for seconds for a timed exercise", () => {
    // arrange
    const plank = { ...squat, unit: "time" as const };
    const sidePlank = { ...plank, perSide: true };

    // act
    const units = [squat, plank, sidePlank].map((exercise) => [
      repsUnit(exercise, "implied"),
      repsUnit(exercise, "spelled"),
      repsUnit(exercise, "column"),
    ]);

    // assert
    expect(units).toEqual([
      ["", "reps", "Reps"],
      ["s", "s", "Seconds"],
      ["s per side", "s per side", "Seconds per side"],
    ]);
  });
});

describe("weekRunsText", () => {
  it("writes week numbers with a run of three or more as a range", () => {
    // arrange
    const weeks = [2, 3, 5, 6, 7, 8];

    // act
    const text = weekRunsText(weeks);

    // assert
    expect(text).toBe("2, 3, 5–8");
  });
});

describe("nonEmptyLines", () => {
  it("drops blank lines", () => {
    // arrange
    const text = "Brace\n\n  \nBreathe out";

    // act
    const lines = nonEmptyLines(text);

    // assert
    expect(lines).toEqual(["Brace", "Breathe out"]);
  });
});
