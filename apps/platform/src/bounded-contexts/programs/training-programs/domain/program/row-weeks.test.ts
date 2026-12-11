import { describe, expect, it } from "vitest";

import type {
  ExerciseRow,
  PlannedSet,
  SetTargets,
  WeekChanges,
} from "./program-content";
import { RowWeeks } from "./row-weeks";

const WARM_UP: SetTargets = { reps: { min: 8, max: 8 }, rir: 3, weightKg: 20 };
const WORKING: SetTargets = { reps: { min: 6, max: 8 }, rir: 2, weightKg: 70 };

function plannedSet(id: string, kind: PlannedSet["kind"]): PlannedSet {
  return {
    id,
    kind,
    start: structuredClone(kind === "warm-up" ? WARM_UP : WORKING),
  };
}

function warmUps(...ids: string[]): PlannedSet[] {
  return ids.map((id) => plannedSet(id, "warm-up"));
}

function workingSets(...ids: string[]): PlannedSet[] {
  return ids.map((id) => plannedSet(id, "working"));
}

function row(overrides: Partial<ExerciseRow> = {}): ExerciseRow {
  return {
    id: "row-1",
    exerciseId: "squat",
    slot: "A",
    startSets: [
      ...warmUps("w-1", "w-2"),
      ...workingSets("set-1", "set-2", "set-3"),
    ],
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    ...overrides,
  };
}

function changed(
  weekChanges: Partial<Record<number, WeekChanges>>,
  overrides: Partial<ExerciseRow> = {},
): ExerciseRow {
  return row({ weekChanges, ...overrides });
}

function idsAt(target: ExerciseRow, week: number): string[] {
  return RowWeeks.plannedSetsAt(target, week).map((set) => set.id);
}

function workingIdsAt(target: ExerciseRow, week: number): string[] {
  return RowWeeks.plannedSetsAt(target, week)
    .filter((set) => set.kind === "working")
    .map((set) => set.id);
}

function kindOf(target: ExerciseRow, at: { week: number; setId: string }) {
  return RowWeeks.plannedSetsAt(target, at.week).find(
    (set) => set.id === at.setId,
  )?.kind;
}

describe("RowWeeks", () => {
  it("reads a row without changes as its start sets, warm-up sets first", () => {
    // arrange
    const plain = row({
      startSets: [...workingSets("set-1"), ...warmUps("w-1")],
    });

    // act
    const ids = idsAt(plain, 3);

    // assert
    expect(ids).toEqual(["w-1", "set-1"]);
  });

  it("puts a set switched to warm-up after the warm-up sets and one switched to working before the working sets", () => {
    // arrange
    const switched = changed({ 2: { switched: ["set-2", "w-1"] } });

    // act
    const ids = idsAt(switched, 2);

    // assert
    expect(ids).toEqual(["w-2", "set-2", "w-1", "set-1", "set-3"]);
    expect(kindOf(switched, { week: 2, setId: "set-2" })).toBe("warm-up");
    expect(kindOf(switched, { week: 2, setId: "w-1" })).toBe("working");
  });

  it("reads a later week from the first week as she changed it", () => {
    // arrange
    const target = changed({
      1: { added: workingSets("added-1") },
      4: { removed: ["set-3"] },
    });

    // act
    const firstWeek = idsAt(target, 1);
    const fourthWeek = idsAt(target, 4);

    // assert
    expect(fourthWeek).toContain("added-1");
    expect(firstWeek).toContain("set-3");
    expect(fourthWeek).not.toContain("set-3");
  });

  it("gives the first week's sets with what she typed in it", () => {
    // arrange
    const target = changed({
      1: { typed: { "set-1": { reps: { min: 5, max: 5 }, weightKg: 80 } } },
      2: { typed: { "set-2": { weightKg: 90 } } },
    });

    // act
    const sets = RowWeeks.firstWeekSets(target);

    // assert
    expect(sets.find((set) => set.id === "set-1")?.start).toEqual({
      reps: { min: 5, max: 5 },
      rir: 2,
      weightKg: 80,
    });
    expect(sets.find((set) => set.id === "set-2")?.start).toEqual(WORKING);
  });

  it("stores nothing for a week or a row left without a change", () => {
    // act
    const result = RowWeeks.withChanges(row(), 3, {
      typed: { "set-1": {} },
      removed: [],
    });

    // assert
    expect(result).not.toHaveProperty("weekChanges");
  });

  it("copies a row from its first week", () => {
    // arrange
    const source = changed({
      1: { typed: { "set-1": { weightKg: 80 } } },
      2: { removed: ["set-2"] },
      5: { added: workingSets("added-1") },
    });

    // act
    const copy = RowWeeks.fromFirstWeek(source);

    // assert
    expect(copy.weekChanges).toEqual({
      1: { typed: { "set-1": { weightKg: 80 } } },
    });
    expect(copy.weekChanges?.[1]).not.toBe(source.weekChanges?.[1]);
    expect(copy.weekChanges?.[1]?.typed?.["set-1"]).not.toBe(
      source.weekChanges?.[1]?.typed?.["set-1"],
    );
    expect(copy.startSets).toEqual(source.startSets);
    expect(copy.startSets).not.toBe(source.startSets);
    expect(copy.startSets[0]).not.toBe(source.startSets[0]);
    expect(copy.touched).not.toBe(source.touched);
  });
});

describe("a week always keeps a working set", () => {
  function warmUpRow(weekChanges: Partial<Record<number, WeekChanges>> = {}) {
    return changed(weekChanges, {
      startSets: [...warmUps("w-1"), ...workingSets("set-1", "set-2")],
    });
  }

  it("gives a later week back the set it removed when the first week loses the other one", () => {
    // arrange
    const before = warmUpRow({
      3: { typed: { "w-1": { weightKg: 30 } }, removed: ["set-2"] },
    });
    const edited = RowWeeks.withChanges(before, 1, { removed: ["set-1"] });

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(workingIdsAt(after, 3)).toEqual(["set-2"]);
    expect(RowWeeks.typedAt(after, { week: 3, setId: "w-1" })).toEqual({
      weightKg: 30,
    });
    expect(after.weekChanges?.[3]?.removed).toBeUndefined();
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([3]);
  });

  it("does the same when the first-week set is switched to a warm-up set", () => {
    // arrange
    const before = warmUpRow({ 3: { removed: ["set-2"] } });
    const edited = RowWeeks.withChanges(before, 1, { switched: ["set-1"] });

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(workingIdsAt(after, 3)).toEqual(["set-2"]);
  });

  it("does the same when resetting the first week takes away the set a later week kept", () => {
    // arrange
    const before = changed(
      { 1: { added: workingSets("added-1") }, 3: { removed: ["set-1"] } },
      { startSets: workingSets("set-1") },
    );
    const edited = RowWeeks.withChanges(before, 1, undefined);

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(workingIdsAt(after, 3)).toEqual(["set-1"]);
  });

  it("keeps the sets a later week added and the values it typed", () => {
    // arrange
    const before = warmUpRow({
      3: {
        typed: { "added-1": { weightKg: 75 } },
        added: workingSets("added-1"),
        removed: ["set-1", "set-2"],
      },
    });
    const edited = RowWeeks.withChanges(before, 1, { removed: ["set-1"] });

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(workingIdsAt(after, 3)).toEqual(["added-1"]);
    expect(RowWeeks.typedAt(after, { week: 3, setId: "added-1" })).toEqual({
      weightKg: 75,
    });
    expect(after.weekChanges?.[3]?.removed).toEqual(["set-2"]);
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([]);
  });

  it("only forgets a set the first week removed, without calling the week restored", () => {
    // arrange
    const before = warmUpRow({ 3: { removed: ["set-2"] } });
    const edited = RowWeeks.withChanges(before, 1, { removed: ["set-2"] });

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(after.weekChanges).not.toHaveProperty("3");
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([]);
  });

  it("settles the weeks a shortened block is not showing", () => {
    // arrange
    const before = warmUpRow({ 9: { removed: ["set-2"] } });
    const edited = RowWeeks.withChanges(before, 1, { removed: ["set-1"] });

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(after.weekChanges?.[9]?.removed).toBeUndefined();
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([9]);
  });

  it("does not call the first week restored when resetting it brings back a set it removed", () => {
    // arrange
    const before = warmUpRow({ 1: { removed: ["set-1"] } });
    const edited = RowWeeks.withChanges(before, 1, undefined);

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(workingIdsAt(after, 1)).toEqual(["set-1", "set-2"]);
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([]);
  });

  it("does not call the first week restored when a first-week set is switched back", () => {
    // arrange
    const before = warmUpRow({ 1: { switched: ["set-1"] } });
    const edited = RowWeeks.withChanges(before, 1, { switched: [] });

    // act
    const after = RowWeeks.settled(edited);

    // assert
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([]);
  });

  it("gives the first week back its removed sets when new defaults leave it without a working set", () => {
    // arrange
    const before = changed(
      { 1: { removed: ["set-1", "set-2", "set-3"] } },
      { startSets: workingSets("set-1", "set-2", "set-3", "set-4") },
    );
    const defaulted = {
      ...before,
      startSets: workingSets("set-1", "set-2", "set-3"),
    };

    // act
    const after = RowWeeks.settled(defaulted);

    // assert
    expect(workingIdsAt(after, 1)).toHaveLength(3);
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([1]);
  });

  it("gives a later week back its removed sets when new defaults leave it without a working set", () => {
    // arrange
    const before = changed(
      { 3: { removed: ["set-1", "set-2", "set-3"] } },
      { startSets: workingSets("set-1", "set-2", "set-3", "set-4") },
    );
    const defaulted = {
      ...before,
      startSets: workingSets("set-1", "set-2", "set-3"),
    };

    // act
    const after = RowWeeks.settled(defaulted);

    // assert
    expect(workingIdsAt(after, 3)).toHaveLength(3);
    expect(RowWeeks.restoredWeeks(before, after)).toEqual([3]);
  });
});

describe("RowWeeks.isWellFormed", () => {
  it.each([
    ["a row without changes", row(), true],
    [
      "typed reps of none",
      changed({ 2: { typed: { "set-1": { reps: { min: 0, max: 0 } } } } }),
      true,
    ],
    [
      "a typed RIR of 0",
      changed({ 2: { typed: { "set-1": { rir: 0 } } } }),
      true,
    ],
    [
      "a typed weight of half a kilogram",
      changed({ 2: { typed: { "set-1": { weightKg: 0.5 } } } }),
      true,
    ],
    [
      "changes in week 9 that keep a working set",
      changed({
        9: {
          removed: ["set-1", "set-2"],
          added: workingSets("added-1"),
          switched: ["w-1"],
        },
      }),
      true,
    ],
    [
      "a week whose working sets are all removed",
      changed({ 4: { removed: ["set-1", "set-2", "set-3"] } }),
      false,
    ],
    [
      "a typed weight of 0",
      changed({ 1: { typed: { "set-1": { weightKg: 0 } } } }),
      false,
    ],
    [
      "a typed RIR of 1.5",
      changed({ 2: { typed: { "set-1": { rir: 1.5 } } } }),
      false,
    ],
    [
      "typed reps whose least is above their most",
      changed({ 2: { typed: { "set-1": { reps: { min: 10, max: 8 } } } } }),
      false,
    ],
    [
      "an added warm-up set",
      changed({ 2: { added: warmUps("added-1") } }),
      false,
    ],
    [
      "an added set with the id of another set",
      changed({ 2: { added: workingSets("set-1") } }),
      false,
    ],
  ])(
    "accepts a row the builder can write and refuses one it cannot: %s",
    (_shape, target, expected) => {
      // act
      const wellFormed = RowWeeks.isWellFormed(target);

      // assert
      expect(wellFormed).toBe(expected);
    },
  );
});
