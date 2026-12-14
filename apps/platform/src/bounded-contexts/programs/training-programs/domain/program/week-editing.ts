import type {
  ExerciseRow,
  SetTarget,
  SetTargets,
  TypedTargets,
  WeekChanges,
} from "./program-content";
import {
  ProgramProgression,
  SET_KIND_TARGETS,
  type ProgressionContext,
  type ResolvedSet,
} from "./program-progression";
import { RowWeeks, type SetAt } from "./row-weeks";

const FIRST_WEEK = 1;
const SET_TARGETS: readonly SetTarget[] = ["reps", "rir", "weightKg"];
type WeekEditingOptions = { newId: () => string };
type MatchedSet = { week: number; set: ResolvedSet };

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
      const switchedIds = changes.switched ?? [];

      return {
        ...changes,
        switched: switchedIds.includes(at.setId)
          ? switchedIds.filter((id) => id !== at.setId)
          : [...switchedIds, at.setId],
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

    return others.reduce(
      (next, set) => WeekEditing.withSetMatched(next, { week, set }, model),
      row,
    );
  }

  /** Matching is offered only while it would change the week: a weight set 1 lacks that is not typed in the week cannot be cleared there. */
  static hasWorkingSetsToMatch(
    row: ExerciseRow,
    week: number,
    context: ProgressionContext,
  ): boolean {
    const matched = WeekEditing.withWorkingSetsMatched(row, week, context);

    return (
      WeekEditing.workingTargetsAt(matched, week, context) !==
      WeekEditing.workingTargetsAt(row, week, context)
    );
  }

  static withWeekReset(row: ExerciseRow, week: number): ExerciseRow {
    return WeekEditing.settledAfterEditIn(
      RowWeeks.withChanges(row, week, undefined),
      week,
    );
  }

  private static withSetMatched(
    row: ExerciseRow,
    { week, set }: MatchedSet,
    model: SetTargets,
  ): ExerciseRow {
    const at = { week, setId: set.setId };
    const differing = SET_KIND_TARGETS.filter(
      (target) =>
        !ProgramProgression.hasSameTarget(
          target,
          model,
          ProgramProgression.targetsOf(set),
        ),
    );

    return differing.reduce(
      (matched, target) =>
        model[target] === undefined
          ? WeekEditing.withoutTypedTarget(matched, at, target)
          : WeekEditing.withTypedTargets(matched, at, {
              [target]: structuredClone(model[target]),
            }),
      row,
    );
  }

  private static workingTargetsAt(
    row: ExerciseRow,
    week: number,
    context: ProgressionContext,
  ): string {
    return JSON.stringify(
      ProgramProgression.workingSetsOf(
        ProgramProgression.resolvedWeek(row, week, context),
      ).map(ProgramProgression.targetsOf),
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
}
