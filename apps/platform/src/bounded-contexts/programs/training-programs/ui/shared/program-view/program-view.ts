import type {
  LibraryExercise,
  RoundsItem,
  SetSpec,
  SetTargets,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { countedInEnglish } from "~/bounded-contexts/programs/training-programs/public/document-wording-grammar";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

export type Range = SetTargets["reps"];

type WorkingSet = Extract<SetSpec, { kind: "working" }>;

type SetKind = SetSpec["kind"];

type SetsBreakdown = {
  warmUp: number;
  working: number;
  reps: string | null;
  rir: Range | null;
};

const SECONDS_PER_MINUTE = 60;

export const counted = countedInEnglish;

export function roundsItemAmount(
  item: RoundsItem,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  return item.workSeconds === undefined
    ? sheet.counted.reps(item.reps ?? 0)
    : `${item.workSeconds} s`;
}

export function nonEmptyLines(text: string): string[] {
  return text.split("\n").filter((line) => line.trim() !== "");
}

export function exerciseNameOf(
  exercise: LibraryExercise | undefined,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  return exercise?.name ?? sheet.strengthDay.exerciseRemoved;
}

export function musclesAndEquipmentText(
  exercise: LibraryExercise | undefined,
): string {
  if (!exercise) return "";

  return [exercise.primaryMuscles.join(", "), exercise.equipment.join(", ")]
    .filter(Boolean)
    .join(" · ");
}

export function perSideUnit(
  exercise: LibraryExercise | undefined,
  unit: string,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  return [unit, exercise?.perSide ? sheet.strengthDay.perSide : ""]
    .filter(Boolean)
    .join(" ");
}

/** How the reps unit reads: `implied` after a number where reps go without saying, `spelled` after a number, `column` as a column name. */
type RepsWording = "implied" | "spelled" | "column";

const REPS_WORDS: Record<RepsWording, { reps: string; time: string }> = {
  implied: { reps: "", time: "s" },
  spelled: { reps: "reps", time: "s" },
  column: { reps: "Reps", time: "Seconds" },
};

export function repsUnit(
  exercise: LibraryExercise | undefined,
  wording: RepsWording = "implied",
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  const words = REPS_WORDS[wording];

  return perSideUnit(
    exercise,
    exercise?.unit === "time" ? words.time : words.reps,
    sheet,
  );
}

export function repsSuffix(exercise: LibraryExercise | undefined): string {
  const unit = repsUnit(exercise);

  return unit && ` ${unit}`;
}

const SHORTEST_WEEK_RANGE = 3;

/** Week numbers with a run of three or more neighbouring weeks as a range, ["2", "3", "5–8"], since a range of two saves nothing. */
export function weekRuns(weeks: readonly number[]): string[] {
  const runs = weeks.reduce<number[][]>((found, week) => {
    const last = found.at(-1);
    if (last && last.at(-1) === week - 1) {
      return [...found.slice(0, -1), [...last, week]];
    }

    return [...found, [week]];
  }, []);

  return runs.flatMap((run) =>
    run.length >= SHORTEST_WEEK_RANGE
      ? [`${run[0]}–${run.at(-1)}`]
      : run.map(String),
  );
}

export function weekRunsText(weeks: readonly number[]): string {
  return weekRuns(weeks).join(", ");
}

export function formatRange({ min, max }: Range): string {
  return min === max ? String(min) : `${min}–${max}`;
}

/** The lowest to the highest RIR of several sets, one number when they agree. */
export function rirSpan(rirs: readonly number[]): Range {
  return { min: Math.min(...rirs), max: Math.max(...rirs) };
}

export function formatRest(seconds: number): string {
  if (seconds < SECONDS_PER_MINUTE) return `${seconds} s`;
  const rest = seconds % SECONDS_PER_MINUTE;

  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(rest).padStart(2, "0")}`;
}

/** Each set with its number among the sets of its kind: warm-up sets and working sets count apart. */
export function numberedSets<KindedSet extends { kind: SetKind }>(
  sets: readonly KindedSet[],
): { set: KindedSet; number: number }[] {
  const counts: Record<SetKind, number> = { working: 0, "warm-up": 0 };

  return sets.map((set) => {
    counts[set.kind] += 1;

    return { set, number: counts[set.kind] };
  });
}

function isWorkingSet(set: SetSpec): set is WorkingSet {
  return set.kind === "working";
}

/** What makes two working sets different kinds of set; RIR steps down across a week's sets by design. */
function isSameKindOfSet(left: WorkingSet, right: WorkingSet): boolean {
  return (
    left.reps.min === right.reps.min &&
    left.reps.max === right.reps.max &&
    left.weightKg === right.weightKg
  );
}

/** `reps` only when every working set is the same kind of set, so the reps speak for all of them. */
export function setsBreakdown(
  sets: readonly SetSpec[],
  suffix = "",
): SetsBreakdown {
  const working = sets.filter(isWorkingSet);
  const [first] = working;
  const uniform =
    first !== undefined && working.every((set) => isSameKindOfSet(first, set));

  return {
    warmUp: sets.length - working.length,
    working: working.length,
    reps: uniform ? `${formatRange(first.reps)}${suffix}` : null,
    rir: first === undefined ? null : rirSpan(working.map((set) => set.rir)),
  };
}
