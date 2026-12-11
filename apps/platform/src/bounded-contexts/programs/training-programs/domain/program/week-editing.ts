import type {
  ExerciseRow,
  SetTarget,
  SetTargets,
  TypedTargets,
  WeekChanges,
} from "./program-content";
import {
  ProgramProgression,
  type ProgressionContext,
  type ResolvedSet,
} from "./program-progression";
import { RowWeeks, type SetAt } from "./row-weeks";

const FIRST_WEEK = 1;
const SET_TARGETS: readonly SetTarget[] = ["reps", "rir", "weightKg"];
const SET_KIND_TARGETS = ["reps", "weightKg"] as const;

type SetKindTarget = (typeof SET_KIND_TARGETS)[number];
type WeekEditingOptions = { newId: () => string };

export class WeekEditing {
  constructor(private readonly options: WeekEditingOptions) {}

  static withTypedTargets(
    row: ExerciseRow,
    at: SetAt,
    typed: TypedTargets,
  ): ExerciseRow {
    return WeekEditing.changedWeek(row, at.week, (changes) =>
      WeekEditing.withTypedSet(changes, at.setId, {
        ...changes.typed?.[at.setId],
        ...typed,
      }),
    );
  }

  static withoutTypedTarget(
    row: ExerciseRow,
    at: SetAt,
    target: SetTarget,
  ): ExerciseRow {
    return WeekEditing.changedWeek(row, at.week, (changes) => {
      const { [target]: _cleared, ...rest } = changes.typed?.[at.setId] ?? {};

      return WeekEditing.withTypedSet(changes, at.setId, rest);
    });
  }

  /** A new working set copies the week's last working set, so three equal sets are one filled in and two added. */
  withSetAdded(
    row: ExerciseRow,
    week: number,
    context: ProgressionContext,
  ): ExerciseRow {
    const source = ProgramProgression.workingSetsOf(
      ProgramProgression.resolvedWeek(row, week, context),
    ).at(-1);
    if (!source) return row;
    const added = {
      id: this.options.newId(),
      kind: "working" as const,
      start: ProgramProgression.targetsOf(source),
    };

    return WeekEditing.changedWeek(row, week, (changes) =>
      WeekEditing.withTypedSet(
        { ...changes, added: [...(changes.added ?? []), added] },
        added.id,
        WeekEditing.typedCopy(source),
      ),
    );
  }

  static isOnlyWorkingSet(row: ExerciseRow, { week, setId }: SetAt): boolean {
    const working = RowWeeks.plannedSetsAt(row, week).filter(
      (set) => set.kind === "working",
    );

    return working.length === 1 && working[0].id === setId;
  }

  static withSetRemoved(row: ExerciseRow, at: SetAt): ExerciseRow {
    if (WeekEditing.isOnlyWorkingSet(row, at)) return row;
    const { week, setId } = at;
    const removed = WeekEditing.changedWeek(row, week, (changes) => {
      const { [setId]: _typed, ...typed } = changes.typed ?? {};
      const wasAdded = changes.added?.some((set) => set.id === setId) ?? false;

      return {
        ...changes,
        typed,
        added: changes.added?.filter((set) => set.id !== setId),
        switched: changes.switched?.filter((id) => id !== setId),
        removed: wasAdded
          ? changes.removed
          : [...(changes.removed ?? []), setId],
      };
    });

    return WeekEditing.settledAfterEditIn(removed, week);
  }

  static withSetSwitched(row: ExerciseRow, at: SetAt): ExerciseRow {
    if (WeekEditing.isOnlyWorkingSet(row, at)) return row;
    const switched = WeekEditing.changedWeek(row, at.week, (changes) => {
      const kinds = changes.switched ?? [];

      return {
        ...changes,
        switched: kinds.includes(at.setId)
          ? kinds.filter((id) => id !== at.setId)
          : [...kinds, at.setId],
      };
    });

    return WeekEditing.settledAfterEditIn(switched, at.week);
  }

  /** Every working set of the week takes the first one's reps and weight; each keeps its own RIR. */
  static withWorkingSetsMatched(
    row: ExerciseRow,
    week: number,
    context: ProgressionContext,
  ): ExerciseRow {
    const [first, ...others] = ProgramProgression.workingSetsOf(
      ProgramProgression.resolvedWeek(row, week, context),
    );
    if (!first) return row;
    const model = ProgramProgression.targetsOf(first);

    return others.reduce((next, other) => {
      const otherTargets = ProgramProgression.targetsOf(other);
      const differing = SET_KIND_TARGETS.filter(
        (target) =>
          model[target] !== undefined &&
          !WeekEditing.hasSameTarget(target, model, otherTargets),
      );
      const typed: TypedTargets = Object.fromEntries(
        differing.map((target) => [target, structuredClone(model[target])]),
      );

      return differing.length === 0
        ? next
        : WeekEditing.withTypedTargets(
            next,
            { week, setId: other.setId },
            typed,
          );
    }, row);
  }

  static withWeekReset(row: ExerciseRow, week: number): ExerciseRow {
    return WeekEditing.settledAfterEditIn(
      RowWeeks.withChanges(row, week, undefined),
      week,
    );
  }

  private static changedWeek(
    row: ExerciseRow,
    week: number,
    change: (changes: WeekChanges) => WeekChanges,
  ): ExerciseRow {
    return RowWeeks.withChanges(
      row,
      week,
      change(RowWeeks.changesAt(row, week)),
    );
  }

  private static withTypedSet(
    changes: WeekChanges,
    setId: string,
    typed: TypedTargets,
  ): WeekChanges {
    const kept = Object.fromEntries(
      Object.entries(typed).filter(([, value]) => value !== undefined),
    );

    return { ...changes, typed: { ...changes.typed, [setId]: kept } };
  }

  private static typedCopy(set: ResolvedSet): TypedTargets {
    return Object.fromEntries(
      SET_TARGETS.filter((target) => set[target].source === "typed").map(
        (target) => [target, structuredClone(set[target].value)],
      ),
    );
  }

  /** A change to the first week's sets reaches every later week, so each is settled against it. */
  private static settledAfterEditIn(
    row: ExerciseRow,
    week: number,
  ): ExerciseRow {
    return week === FIRST_WEEK ? RowWeeks.settled(row) : row;
  }

  private static hasSameTarget(
    target: SetKindTarget,
    left: SetTargets,
    right: SetTargets,
  ): boolean {
    if (target === "reps") {
      return (
        left.reps.min === right.reps.min && left.reps.max === right.reps.max
      );
    }

    return left[target] === right[target];
  }
}
