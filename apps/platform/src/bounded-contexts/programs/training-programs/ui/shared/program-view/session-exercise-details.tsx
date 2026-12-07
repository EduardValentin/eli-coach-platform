import {
  CardioTiming,
  SessionEditing,
  type CoolDownItem,
  type LibraryExercise,
  type RoundsItem,
  type RoundsSegment,
  type SteadySegment,
  type WarmUpItem,
  type WeekRow,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  exerciseDetailOf,
  type ExerciseDetailContent,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-detail-content";
import {
  counted,
  formatRange,
  perSideUnit,
  repsSuffix,
  roundsItemAmount,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import type { RoutineAmountText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/routine-list";
import { rowTargets } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/targets";

import { IntensityValue } from "./intensity-value";

type FindExercise = (exerciseId: string) => LibraryExercise | undefined;

type RowExerciseDetailInput = {
  session: { rows: readonly Pick<WeekRow, "id" | "slot" | "supersetGroup">[] };
  row: WeekRow;
  progression: string;
  findExercise: FindExercise;
};

function warmUpEach(
  item: WarmUpItem,
  exercise: LibraryExercise | undefined,
): RoutineAmountText {
  if (item.seconds !== undefined) {
    return {
      value: String(item.seconds),
      unit: perSideUnit(exercise, "s"),
    };
  }

  return {
    value: formatRange(item.reps ?? { min: 0, max: 0 }),
    unit: perSideUnit(exercise, ""),
  };
}

/** A warm-up item's sets and each set's amount: "1 × 10" "per side". */
export function warmUpAmount(
  item: WarmUpItem,
  exercise: LibraryExercise | undefined,
): RoutineAmountText {
  const each = warmUpEach(item, exercise);

  return { value: `${item.sets} × ${each.value}`, unit: each.unit };
}

export function coolDownAmount(
  item: CoolDownItem,
  exercise: LibraryExercise | undefined,
): RoutineAmountText {
  return { value: String(item.seconds), unit: perSideUnit(exercise, "s") };
}

function shownSwapsOf(
  row: WeekRow,
  findExercise: FindExercise,
): LibraryExercise[] {
  return row.substitutions.flatMap((id) => {
    const swap = findExercise(id);

    return swap && !swap.archived ? [swap] : [];
  });
}

export function rowExerciseDetail({
  session,
  row,
  progression,
  findExercise,
}: RowExerciseDetailInput): ExerciseDetailContent | null {
  const exercise = findExercise(row.exerciseId);

  return exerciseDetailOf(exercise, {
    swapContext: `Swap for ${SessionEditing.positionLabel(session, row)} · ${exercise?.name ?? ""}`,
    targets: rowTargets(row, repsSuffix(exercise)),
    cues: row.cues,
    swaps: shownSwapsOf(row, findExercise),
    progression,
  });
}

export function warmUpExerciseDetail(
  item: WarmUpItem,
  exercise: LibraryExercise | undefined,
): ExerciseDetailContent | null {
  const each = warmUpEach(item, exercise);

  return exerciseDetailOf(exercise, {
    targets: [
      {
        term: "Warm-up",
        value: [`${counted(item.sets, "set")} × ${each.value}`, each.unit]
          .filter(Boolean)
          .join(" "),
      },
    ],
  });
}

export function coolDownExerciseDetail(
  item: CoolDownItem,
  exercise: LibraryExercise | undefined,
): ExerciseDetailContent | null {
  const { value, unit } = coolDownAmount(item, exercise);

  return exerciseDetailOf(exercise, {
    targets: [{ term: "Hold", value: `${value} ${unit}` }],
  });
}

export function steadyExerciseDetail(
  segment: SteadySegment,
  exercise: LibraryExercise | undefined,
): ExerciseDetailContent | null {
  return exerciseDetailOf(exercise, {
    targets: [
      {
        term: "Duration",
        value: `${CardioTiming.segmentMinutes(segment)} min`,
      },
      {
        term: "Intensity",
        value: <IntensityValue intensity={segment.intensity} />,
      },
    ],
  });
}

export function roundsItemExerciseDetail(
  segment: RoundsSegment,
  item: RoundsItem,
  exercise: LibraryExercise | undefined,
): ExerciseDetailContent | null {
  return exerciseDetailOf(exercise, {
    targets: [
      { term: "Work", value: roundsItemAmount(item) },
      { term: "Rounds", value: segment.rounds },
      {
        term: "Intensity",
        value: <IntensityValue intensity={segment.intensity} />,
      },
    ],
  });
}
