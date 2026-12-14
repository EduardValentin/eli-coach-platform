import {
  MOST_RIR,
  type ExerciseRow,
  type PlannedSet,
  type Range,
  type SetTargets,
  type TypedTargets,
  type WeekChanges,
} from "./program-content";
import type { SetKind } from "./vocabulary";

const FIRST_WEEK = 1;
const CHANGE_LISTS = ["added", "removed", "switched"] as const;

export type SetAt = { week: number; setId: string };

export class RowWeeks {
  static changesAt(row: ExerciseRow, week: number): WeekChanges {
    return row.weekChanges?.[week] ?? {};
  }

  static typedAt(row: ExerciseRow, { week, setId }: SetAt): TypedTargets {
    return RowWeeks.changesAt(row, week).typed?.[setId] ?? {};
  }

  static plannedSetsAt(row: ExerciseRow, week: number): PlannedSet[] {
    return RowWeeks.setsAfter(
      RowWeeks.baseSetsOf(row, week),
      RowWeeks.changesAt(row, week),
    );
  }

  static firstWeekSets(row: ExerciseRow): PlannedSet[] {
    return RowWeeks.plannedSetsAt(row, FIRST_WEEK).map((set) => ({
      ...set,
      start: RowWeeks.withTyped(
        set.start,
        RowWeeks.typedAt(row, { week: FIRST_WEEK, setId: set.id }),
      ),
    }));
  }

  static withChanges(
    row: ExerciseRow,
    week: number,
    changes: WeekChanges | undefined,
  ): ExerciseRow {
    const { [week]: _previous, ...others } = row.weekChanges ?? {};
    const kept = changes && RowWeeks.compacted(changes);
    const weekChanges = kept ? { ...others, [week]: kept } : others;
    const rest = RowWeeks.withoutChanges(row);
    return Object.keys(weekChanges).length === 0
      ? rest
      : { ...rest, weekChanges };
  }

  static withoutChanges(row: ExerciseRow): ExerciseRow {
    const { weekChanges: _changes, ...rest } = row;
    return rest;
  }

  static fromFirstWeek(row: ExerciseRow): ExerciseRow {
    const first = row.weekChanges?.[FIRST_WEEK];
    return structuredClone({
      ...RowWeeks.withoutChanges(row),
      ...(first ? { weekChanges: { [FIRST_WEEK]: first } } : {}),
    });
  }

  static settled(row: ExerciseRow): ExerciseRow {
    return RowWeeks.laterWeeksOf(row).reduce(
      (settled, week) => RowWeeks.withLaterWeekSettled(settled, week),
      RowWeeks.withWeekSettled(row, FIRST_WEEK),
    );
  }

  static restoredWeeks(before: ExerciseRow, after: ExerciseRow): number[] {
    const laterWeeks = RowWeeks.laterWeeksOf(before);
    const startChanged =
      JSON.stringify(before.startSets) !== JSON.stringify(after.startSets);
    const weeks = startChanged ? [FIRST_WEEK, ...laterWeeks] : laterWeeks;
    return weeks
      .filter((week) => RowWeeks.hasRestoredSets({ before, after, week }))
      .sort((left, right) => left - right);
  }

  static isWellFormed(row: ExerciseRow): boolean {
    return (
      row.startSets.every((set) => RowWeeks.areAcceptedTargets(set.start)) &&
      [FIRST_WEEK, ...RowWeeks.laterWeeksOf(row)].every((week) =>
        RowWeeks.isWeekWellFormed(row, week),
      )
    );
  }

  private static baseSetsOf(row: ExerciseRow, week: number): PlannedSet[] {
    return week === FIRST_WEEK
      ? row.startSets
      : RowWeeks.plannedSetsAt(row, FIRST_WEEK);
  }

  private static setsAfter(
    sets: readonly PlannedSet[],
    changes: WeekChanges,
  ): PlannedSet[] {
    const removed = new Set(changes.removed ?? []);
    const switched = changes.switched ?? [];
    const kept = [...sets, ...(changes.added ?? [])]
      .filter((set) => !removed.has(set.id))
      .map((set) =>
        switched.includes(set.id)
          ? { ...set, kind: RowWeeks.otherKind(set.kind) }
          : set,
      );
    const order = (set: PlannedSet) => switched.indexOf(set.id);
    const ofKind = (kind: SetKind) => kept.filter((set) => set.kind === kind);
    const warmUps = ofKind("warm-up");
    const working = ofKind("working");
    return [
      ...warmUps.filter((set) => order(set) < 0),
      ...warmUps
        .filter((set) => order(set) >= 0)
        .sort((left, right) => order(left) - order(right)),
      ...working
        .filter((set) => order(set) >= 0)
        .sort((left, right) => order(right) - order(left)),
      ...working.filter((set) => order(set) < 0),
    ];
  }

  private static otherKind(kind: SetKind): SetKind {
    return kind === "warm-up" ? "working" : "warm-up";
  }

  private static withTyped(start: SetTargets, typed: TypedTargets): SetTargets {
    const weightKg = typed.weightKg ?? start.weightKg;
    return {
      reps: { ...(typed.reps ?? start.reps) },
      rir: typed.rir ?? start.rir,
      ...(weightKg === undefined ? {} : { weightKg }),
    };
  }

  private static compacted(changes: WeekChanges): WeekChanges | undefined {
    const typed = Object.entries(changes.typed ?? {}).filter(
      ([, targets]) => targets && Object.keys(targets).length > 0,
    );
    const lists = CHANGE_LISTS.filter((key) => (changes[key]?.length ?? 0) > 0);
    const kept: WeekChanges = {
      ...(typed.length > 0 ? { typed: Object.fromEntries(typed) } : {}),
      ...Object.fromEntries(lists.map((key) => [key, changes[key]])),
    };
    return Object.keys(kept).length === 0 ? undefined : kept;
  }

  private static laterWeeksOf(row: ExerciseRow): number[] {
    return Object.keys(row.weekChanges ?? {})
      .map(Number)
      .filter((week) => week !== FIRST_WEEK);
  }

  private static hasWorkingSet(row: ExerciseRow, week: number): boolean {
    return RowWeeks.plannedSetsAt(row, week).some(
      (set) => set.kind === "working",
    );
  }

  private static withWeekSettled(row: ExerciseRow, week: number): ExerciseRow {
    if (RowWeeks.hasWorkingSet(row, week)) return row;
    const {
      removed: _removed,
      switched: _switched,
      ...kept
    } = RowWeeks.changesAt(row, week);
    return RowWeeks.withChanges(row, week, kept);
  }

  private static withLaterWeekSettled(
    row: ExerciseRow,
    week: number,
  ): ExerciseRow {
    const changes = RowWeeks.changesAt(row, week);
    const firstIds = new Set(
      RowWeeks.plannedSetsAt(row, FIRST_WEEK).map((set) => set.id),
    );
    const known = new Set([
      ...firstIds,
      ...(changes.added ?? []).map((set) => set.id),
    ]);
    const pruned = RowWeeks.withChanges(row, week, {
      ...changes,
      typed: Object.fromEntries(
        Object.entries(changes.typed ?? {}).filter(([setId]) =>
          known.has(setId),
        ),
      ),
      removed: changes.removed?.filter((setId) => firstIds.has(setId)),
      switched: changes.switched?.filter((setId) => known.has(setId)),
    });
    return RowWeeks.withWeekSettled(pruned, week);
  }

  private static heldIdsOf(row: ExerciseRow, week: number): Set<string> {
    const { removed = [], switched = [] } = RowWeeks.changesAt(row, week);
    return new Set([...removed, ...switched]);
  }

  private static hasRestoredSets({
    before,
    after,
    week,
  }: {
    before: ExerciseRow;
    after: ExerciseRow;
    week: number;
  }): boolean {
    const held = RowWeeks.heldIdsOf(after, week);
    const planned = new Set(
      RowWeeks.plannedSetsAt(after, week).map((set) => set.id),
    );
    return [...RowWeeks.heldIdsOf(before, week)].some(
      (setId) => !held.has(setId) && planned.has(setId),
    );
  }

  private static isWeekWellFormed(row: ExerciseRow, week: number): boolean {
    const changes = RowWeeks.changesAt(row, week);
    const typed = Object.values(changes.typed ?? {});
    const added = changes.added ?? [];
    const otherIds = RowWeeks.baseSetsOf(row, week).map((set) => set.id);
    const isUniquelyAdded = (set: PlannedSet, index: number) =>
      !otherIds.includes(set.id) &&
      added.findIndex((other) => other.id === set.id) === index;
    return (
      RowWeeks.hasWorkingSet(row, week) &&
      typed.every(
        (targets) =>
          targets === undefined || RowWeeks.areAcceptedTargets(targets),
      ) &&
      added.every(
        (set, index) =>
          set.kind === "working" &&
          RowWeeks.areAcceptedTargets(set.start) &&
          isUniquelyAdded(set, index),
      )
    );
  }

  private static areAcceptedTargets({
    reps,
    rir,
    weightKg,
  }: TypedTargets): boolean {
    return (
      (reps === undefined || RowWeeks.areAcceptedReps(reps)) &&
      (rir === undefined ||
        (Number.isInteger(rir) && rir >= 0 && rir <= MOST_RIR)) &&
      (weightKg === undefined || (Number.isFinite(weightKg) && weightKg > 0))
    );
  }

  private static areAcceptedReps({ min, max }: Range): boolean {
    return (
      Number.isInteger(min) && Number.isInteger(max) && min >= 0 && min <= max
    );
  }
}
