import { describe, expect, it } from "vitest";

import type { LibraryExercise } from "./library-exercise";
import type {
  Block,
  ExerciseRow,
  PlannedSet,
  Range,
  SetTargets,
  TypedTargets,
} from "./program-content";
import {
  ProgramProgression,
  type ProgressionContext,
  type ResolvedWeek,
} from "./program-progression";
import { RowWeeks, type SetAt } from "./row-weeks";
import type { ClientLevel } from "./vocabulary";
import { WeekEditing } from "./week-editing";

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

const SET_1 = "set-1";
const WARM_UP = "warm-up-1";
const WARM_UPS: SetTargets[] = [
  { reps: { min: 8, max: 8 }, rir: 3, weightKg: 20 },
  { reps: { min: 5, max: 5 }, rir: 3, weightKg: 40 },
];
const LOADING_RIR = { rir: 3, lastSetRir: 2 };

type WorkingStart = {
  count: number;
  reps: Range;
  rir: number;
  lastSetRir?: number;
  weightKg?: number;
};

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

function row(startSetsOfRow: PlannedSet[]): ExerciseRow {
  return {
    id: "r",
    exerciseId: "squat",
    slot: "A",
    startSets: startSetsOfRow,
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function squatRow(): ExerciseRow {
  return row(
    startSets({
      count: 4,
      reps: { min: 6, max: 8 },
      ...LOADING_RIR,
      weightKg: 70,
    }),
  );
}

function squatRowWithWarmUps(): ExerciseRow {
  return row(
    startSets(
      { count: 3, reps: { min: 6, max: 8 }, rir: 3, weightKg: 70 },
      WARM_UPS,
    ),
  );
}

function warmUpRow(): ExerciseRow {
  return row(
    startSets(
      { count: 2, reps: { min: 6, max: 8 }, ...LOADING_RIR, weightKg: 70 },
      [WARM_UPS[0]],
    ),
  );
}

function context(
  level: ClientLevel,
  block: Partial<Pick<Block, "type" | "weeks" | "calibrationWeek">> = {},
): ProgressionContext {
  return {
    level,
    exercise: squat,
    block: { type: "hypertrophy", weeks: 6, calibrationWeek: false, ...block },
  };
}

const intermediate = context("intermediate");

function editing(): WeekEditing {
  let count = 0;

  return new WeekEditing({
    newId: () => {
      count += 1;
      return `added-${count}`;
    },
  });
}

function typed(
  target: ExerciseRow,
  { week, setId = SET_1 }: { week: number; setId?: string },
  value: TypedTargets,
): ExerciseRow {
  return WeekEditing.withTypedTargets(target, { week, setId }, value);
}

function remove(target: ExerciseRow, at: SetAt): ExerciseRow {
  return WeekEditing.withSetRemoved(target, at);
}

function switchSet(target: ExerciseRow, at: SetAt): ExerciseRow {
  return WeekEditing.withSetSwitched(target, at);
}

function weeksOf(target: ExerciseRow): ResolvedWeek[] {
  return ProgramProgression.resolvedWeeks(target, intermediate);
}

function weekOf(target: ExerciseRow, week: number): ResolvedWeek {
  return ProgramProgression.resolvedWeek(target, week, intermediate);
}

function workingSets(week: ResolvedWeek) {
  return ProgramProgression.workingSetsOf(week);
}

function workingCounts(weeks: ResolvedWeek[]): number[] {
  return weeks.map((week) => workingSets(week).length);
}

function setTable(
  weeks: ResolvedWeek[],
  index: number,
): [number | undefined, number, number][] {
  return weeks.map((week) => {
    const set = workingSets(week)[index];

    return [set.weightKg.value, set.reps.value.min, set.rir.value];
  });
}

function kindsOf(week: ResolvedWeek): string[] {
  return week.sets.map((set) => `${set.kind}:${set.setId}`);
}

function workingIdsOf(target: ExerciseRow, week: number): string[] {
  return workingSets(weekOf(target, week)).map((set) => set.setId);
}

function rirs(week: ResolvedWeek): number[] {
  return workingSets(week).map((set) => set.rir.value);
}

function hasDifferentWorkingSets(week: ResolvedWeek): boolean {
  return ProgramProgression.hasDifferentWorkingSets(week);
}

describe("WeekEditing", () => {
  it("adds a working set to a later week only, as a copy of its last working set", () => {
    // arrange
    const stored = typed(
      squatRow(),
      { week: 4, setId: "set-4" },
      { weightKg: 65 },
    );

    // act
    const weeks = weeksOf(editing().withSetAdded(stored, 4, intermediate));

    // assert
    expect(workingCounts(weeks)).toEqual([4, 4, 4, 5, 4, 4]);
    expect(workingSets(weeks[3])[4]).toMatchObject({
      added: true,
      reps: workingSets(weeks[3])[3].reps,
      weightKg: { value: 65, source: "typed" },
    });
    expect(weeks[3].changed).toBe(true);
  });

  it("adds a working set to the first week, and every later week follows with one more set", () => {
    // act
    const weeks = weeksOf(editing().withSetAdded(squatRow(), 1, intermediate));

    // assert
    expect(workingCounts(weeks)).toEqual([5, 5, 5, 5, 5, 5]);
    expect(setTable(weeks, 4)).toEqual(setTable(weeks, 3));
    expect(workingSets(weeks[0])[4].added).toBe(true);
    expect(workingSets(weeks[3])[4].added).toBe(false);
  });

  it("removes a set from a later week only", () => {
    // act
    const weeks = weeksOf(remove(squatRow(), { week: 2, setId: "set-2" }));

    // assert
    expect(workingCounts(weeks)).toEqual([4, 3, 4, 4, 4, 4]);
    expect(workingSets(weeks[1]).map((set) => set.setId)).toEqual([
      "set-1",
      "set-3",
      "set-4",
    ]);
  });

  it("removes a set from the first week and every later week, forgetting what was typed on it", () => {
    // arrange
    const stored = typed(
      squatRow(),
      { week: 4, setId: "set-4" },
      { weightKg: 90 },
    );

    // act
    const removed = remove(stored, { week: 1, setId: "set-4" });

    // assert
    expect(workingCounts(weeksOf(removed))).toEqual([3, 3, 3, 3, 3, 3]);
    expect(removed.weekChanges).toEqual({ 1: { removed: ["set-4"] } });
  });

  it("takes a set added in a week back out without leaving a trace", () => {
    // arrange
    const added = editing().withSetAdded(squatRow(), 3, intermediate);
    const addedId = added.weekChanges?.[3]?.added?.[0].id ?? "";

    // act
    const removed = remove(added, { week: 3, setId: addedId });

    // assert
    expect(removed).not.toHaveProperty("weekChanges");
  });

  it("never takes away or switches the only working set of a week", () => {
    // arrange
    const single = row(
      startSets({ count: 1, reps: { min: 8, max: 12 }, rir: 2 }),
    );
    const at = { week: 2, setId: SET_1 };

    // act
    const removed = remove(single, at);
    const switched = switchSet(single, at);

    // assert
    expect(WeekEditing.isOnlyWorkingSet(single, at)).toBe(true);
    expect(removed).toBe(single);
    expect(switched).toBe(single);
  });

  it("switches a working set to the end of the warm-up sets and a warm-up set to the start of the working sets, in that week only", () => {
    // arrange
    const stored = squatRowWithWarmUps();

    // act
    const toWarmUp = switchSet(stored, { week: 3, setId: "set-2" });
    const both = switchSet(toWarmUp, { week: 3, setId: WARM_UP });
    const weeks = weeksOf(both);

    // assert
    expect(kindsOf(weeks[2])).toEqual([
      "warm-up:warm-up-2",
      "warm-up:set-2",
      "working:warm-up-1",
      "working:set-1",
      "working:set-3",
    ]);
    expect(kindsOf(weeks[3])).toEqual([
      "warm-up:warm-up-1",
      "warm-up:warm-up-2",
      "working:set-1",
      "working:set-2",
      "working:set-3",
    ]);
    expect(ProgramProgression.rowAtWeek(both, 3, intermediate).sets[1]).toEqual(
      {
        kind: "warm-up",
        reps: { min: 7, max: 8 },
        weightKg: 70,
      },
    );
  });

  it("switches a set back to where it was", () => {
    // arrange
    const at = { week: 3, setId: "set-2" };

    // act
    const back = switchSet(switchSet(squatRowWithWarmUps(), at), at);

    // assert
    expect(back).not.toHaveProperty("weekChanges");
  });

  it("gives every working set of a week the first one's reps and weight and leaves each set's RIR", () => {
    // arrange
    const stored = typed(
      typed(
        squatRow(),
        { week: 3, setId: "set-2" },
        { reps: { min: 10, max: 10 } },
      ),
      { week: 3, setId: SET_1 },
      { weightKg: 80 },
    );

    // act
    const matched = WeekEditing.withWorkingSetsMatched(stored, 3, intermediate);
    const week = weekOf(matched, 3);

    // assert
    expect(hasDifferentWorkingSets(weekOf(stored, 3))).toBe(true);
    expect(hasDifferentWorkingSets(week)).toBe(false);
    expect(workingSets(week).map((set) => set.weightKg)).toEqual(
      Array.from({ length: 4 }, () => ({ value: 80, source: "typed" })),
    );
    expect(workingSets(week).map((set) => set.rir)).toEqual([
      ...Array.from({ length: 3 }, () => ({ value: 3, source: "suggested" })),
      { value: 2, source: "suggested" },
    ]);
    expect(weekOf(matched, 4).changed).toBe(false);
  });

  it("clears the other working sets' weight when the week's first working set has none", () => {
    // arrange
    const stored = typed(
      row(startSets({ count: 4, reps: { min: 6, max: 8 }, ...LOADING_RIR })),
      { week: 3, setId: "set-2" },
      { weightKg: 60 },
    );

    // act
    const week = weekOf(
      WeekEditing.withWorkingSetsMatched(stored, 3, intermediate),
      3,
    );

    // assert
    expect(hasDifferentWorkingSets(weekOf(stored, 3))).toBe(true);
    expect(workingSets(week).map((set) => set.weightKg.value)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(hasDifferentWorkingSets(week)).toBe(false);
  });

  it("offers to match the working sets only while matching would change the week", () => {
    // arrange
    const unweighted = () =>
      row(startSets({ count: 4, reps: { min: 6, max: 8 }, ...LOADING_RIR }));
    const fromFirstWeek = typed(
      unweighted(),
      { week: 1, setId: "set-2" },
      { weightKg: 60 },
    );
    const typedThere = typed(
      unweighted(),
      { week: 3, setId: "set-2" },
      { weightKg: 60 },
    );

    // act
    const offeredFromFirstWeek = WeekEditing.hasWorkingSetsToMatch(
      fromFirstWeek,
      3,
      intermediate,
    );
    const offeredTypedThere = WeekEditing.hasWorkingSetsToMatch(
      typedThere,
      3,
      intermediate,
    );

    // assert
    expect(hasDifferentWorkingSets(weekOf(fromFirstWeek, 3))).toBe(true);
    expect(offeredFromFirstWeek).toBe(false);
    expect(offeredTypedThere).toBe(true);
    expect(
      WeekEditing.hasWorkingSetsToMatch(
        WeekEditing.withWorkingSetsMatched(typedThere, 3, intermediate),
        3,
        intermediate,
      ),
    ).toBe(false);
  });

  it("keeps a typed value on its own set while other sets of the week are added, removed and switched", () => {
    // arrange
    const stored = typed(
      squatRow(),
      { week: 4, setId: "set-3" },
      { weightKg: 90 },
    );

    // act
    const changed = switchSet(
      remove(editing().withSetAdded(stored, 4, intermediate), {
        week: 4,
        setId: SET_1,
      }),
      { week: 4, setId: "set-2" },
    );
    const week = weekOf(changed, 4);

    // assert
    expect(week.sets.find((set) => set.setId === "set-3")?.weightKg).toEqual({
      value: 90,
      source: "typed",
    });
    expect(kindsOf(week).slice(0, 3)).toEqual([
      "warm-up:set-2",
      "working:set-3",
      "working:set-4",
    ]);
  });

  it("regroups from the resolved first week when a first-week set is added or removed", () => {
    // arrange
    const withoutLeader = remove(
      typed(squatRow(), { week: 1, setId: SET_1 }, { weightKg: 80 }),
      { week: 1, setId: SET_1 },
    );

    // act
    const removed = weeksOf(withoutLeader);
    const added = weeksOf(editing().withSetAdded(squatRow(), 1, intermediate));

    // assert
    expect(removed.every((week) => !hasDifferentWorkingSets(week))).toBe(true);
    expect(workingCounts(removed)).toEqual([3, 3, 3, 3, 3, 3]);
    expect(added.every((week) => !hasDifferentWorkingSets(week))).toBe(true);
    expect(rirs(added[0])).toEqual([3, 3, 3, 2, 2]);
  });

  it("stores a typed value by week and set, and merges values typed for the same set", () => {
    // act
    const stored = typed(
      typed(squatRow(), { week: 4 }, { weightKg: 75 }),
      { week: 4 },
      { reps: { min: 7, max: 7 } },
    );

    // assert
    expect(stored.weekChanges).toEqual({
      4: { typed: { [SET_1]: { weightKg: 75, reps: { min: 7, max: 7 } } } },
    });
  });

  it("gives one value back to the suggestion, then drops the week once nothing is changed in it", () => {
    // arrange
    const stored = typed(
      squatRow(),
      { week: 3 },
      { weightKg: 80, reps: { min: 6, max: 6 } },
    );
    const at = { week: 3, setId: SET_1 };

    // act
    const withoutWeight = WeekEditing.withoutTypedTarget(
      stored,
      at,
      "weightKg",
    );
    const withoutAny = WeekEditing.withoutTypedTarget(
      withoutWeight,
      at,
      "reps",
    );

    // assert
    expect(withoutWeight.weekChanges).toEqual({
      3: { typed: { [SET_1]: { reps: { min: 6, max: 6 } } } },
    });
    expect(workingSets(weekOf(withoutWeight, 3))[0].weightKg).toEqual({
      value: 70,
      source: "suggested",
    });
    expect(withoutAny).not.toHaveProperty("weekChanges");
  });

  it("resets one week, sets added and removed included, and leaves the other weeks changed", () => {
    // arrange
    const stored = typed(
      remove(
        editing().withSetAdded(
          typed(squatRow(), { week: 3 }, { weightKg: 80 }),
          3,
          intermediate,
        ),
        { week: 3, setId: "set-2" },
      ),
      { week: 5 },
      { weightKg: 85 },
    );

    // act
    const reset = WeekEditing.withWeekReset(stored, 3);

    // assert
    expect(reset.weekChanges).toEqual({
      5: { typed: { [SET_1]: { weightKg: 85 } } },
    });
  });

  it("resets the first week to the block defaults and lets later weeks forget the sets it added", () => {
    // arrange
    const added = editing().withSetAdded(squatRow(), 1, intermediate);
    const addedId = added.weekChanges?.[1]?.added?.[0].id ?? "";
    const stored = typed(added, { week: 4, setId: addedId }, { weightKg: 90 });

    // act
    const reset = WeekEditing.withWeekReset(stored, 1);

    // assert
    expect(reset).not.toHaveProperty("weekChanges");
    expect(workingCounts(weeksOf(reset))).toEqual([4, 4, 4, 4, 4, 4]);
  });
});

describe("keeps a working set in every week through her edits", () => {
  it("gives a later week back the set it removed when the first week loses the other one", () => {
    // arrange
    const before = remove(
      typed(warmUpRow(), { week: 3, setId: WARM_UP }, { weightKg: 30 }),
      { week: 3, setId: "set-2" },
    );

    // act
    const after = remove(before, { week: 1, setId: SET_1 });

    // assert
    expect(workingIdsOf(after, 3)).toEqual(["set-2"]);
    expect(
      weekOf(after, 3).sets.find((set) => set.setId === WARM_UP)?.weightKg,
    ).toEqual({ value: 30, source: "typed" });
    expect(after.weekChanges?.[3]?.removed).toBeUndefined();
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([3]);
  });

  it("does the same when the first-week set is switched to a warm-up set", () => {
    // arrange
    const before = remove(warmUpRow(), { week: 3, setId: "set-2" });

    // act
    const after = switchSet(before, { week: 1, setId: SET_1 });

    // assert
    expect(workingIdsOf(after, 3)).toEqual(["set-2"]);
  });

  it("does the same when resetting the first week takes away the set a later week kept", () => {
    // arrange
    const single = row(
      startSets({
        count: 1,
        reps: { min: 6, max: 8 },
        ...LOADING_RIR,
        weightKg: 70,
      }),
    );
    const before = remove(editing().withSetAdded(single, 1, intermediate), {
      week: 3,
      setId: SET_1,
    });

    // act
    const after = WeekEditing.withWeekReset(before, 1);

    // assert
    expect(workingIdsOf(after, 3)).toEqual([SET_1]);
  });
});

describe("a week never loses its last working set", () => {
  type Edit = { name: string; apply: (target: ExerciseRow) => ExerciseRow };

  const EDITS: Edit[] = [1, 3].flatMap((week) =>
    [SET_1, "set-2"].flatMap((setId) => [
      {
        name: `remove ${setId} in week ${week}`,
        apply: (target: ExerciseRow) => remove(target, { week, setId }),
      },
      {
        name: `switch ${setId} in week ${week}`,
        apply: (target: ExerciseRow) => switchSet(target, { week, setId }),
      },
    ]),
  );

  function sequencesOf(length: number): Edit[][] {
    if (length === 0) return [[]];

    return sequencesOf(length - 1).flatMap((sequence) =>
      EDITS.map((edit) => [...sequence, edit]),
    );
  }

  it("leaves no week without a working set after any order of removes and switches", () => {
    // arrange
    const fourWeeks = context("intermediate", { weeks: 4 });
    const start = row(
      startSets({
        count: 2,
        reps: { min: 6, max: 8 },
        ...LOADING_RIR,
        weightKg: 70,
      }),
    );
    const sequences = sequencesOf(3);

    // act
    const weekless = sequences.flatMap((sequence) => {
      const edited = sequence.reduce(
        (target, edit) => edit.apply(target),
        start,
      );
      const weeks = ProgramProgression.resolvedWeeks(edited, fourWeeks);

      return weeks
        .filter((week) => workingSets(week).length === 0)
        .map(
          (week) =>
            `${sequence.map((edit) => edit.name).join(", ")}: week ${week.week}`,
        );
    });

    // assert
    expect(sequences).toHaveLength(512);
    expect(weekless).toEqual([]);
  });
});
