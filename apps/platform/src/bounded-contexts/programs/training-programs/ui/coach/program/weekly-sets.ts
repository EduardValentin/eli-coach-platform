import {
  ProgramProgression,
  RowWeeks,
  WeightSteps,
  type CalendarDay,
  type ExerciseRow,
  type LibraryExercise,
  type ProgressionContext,
  type ProgressionNote,
  type ResolvedSet,
  type ResolvedWeek,
  type SetRun,
  type SetTarget,
  type TypedTargets,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import {
  counted,
  formatRange,
  repsSuffix,
  repsUnit,
  type Range,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";

import { progressionContextOf, type BlockSchedule } from "./block-schedule";

export const FIRST_WEEK = 1;
export const NO_WEIGHT = "by RIR";
const REPS_FORMAT = "8 or 8–10";
const SECONDS_FORMAT = "20 or 20–30";

export type SetGridProps = {
  row: ExerciseRow;
  exercise: LibraryExercise | undefined;
  schedule: BlockSchedule;
  exerciseName: string;
  rowResets: number;
  onChange: (row: ExerciseRow) => void;
};

/** An exercise's weeks of sets as the Sets panel reads them, with what the panel shows across every week. */
export type WeeklySets = {
  row: ExerciseRow;
  context: ProgressionContext;
  weeks: ResolvedWeek[];
  firstPlanWeek: number;
  blockStart: CalendarDay | null;
  showsWeight: boolean;
  showsWarmUps: boolean;
  repsName: string;
  repsSuffix: string;
  repsFormat: string;
  progresses: boolean;
  onChange: (row: ExerciseRow) => void;
};

/** One set as it reads in one week, numbered among the sets of its kind. */
export type SetInWeek = {
  week: ResolvedWeek;
  set: ResolvedSet;
  number: number;
};

export type SetActions = {
  onSwitch: (inWeek: SetInWeek) => void;
  onRemove: (inWeek: SetInWeek) => void;
};

export type WeekActions = SetActions & {
  onAddSet: () => void;
  onMatch: () => void;
};

export function weeklySetsOf({
  row,
  exercise,
  schedule,
  onChange,
}: SetGridProps): WeeklySets {
  const context = progressionContextOf(schedule, exercise);
  const weeks = ProgramProgression.resolvedWeeks(row, context);
  const hasWeight = weeks.some((week) =>
    week.sets.some((set) => set.weightKg.value !== undefined),
  );
  const showsWeight =
    hasWeight || !exercise || WeightSteps.takesLoad(exercise.equipment);
  const showsWarmUps = weeks.some((week) =>
    week.sets.some((set) => set.kind === "warm-up"),
  );

  return {
    row,
    context,
    weeks,
    firstPlanWeek: schedule.firstPlanWeek,
    blockStart: schedule.firstDay,
    showsWeight,
    showsWarmUps,
    repsName: repsUnit(exercise, "column"),
    repsSuffix: repsSuffix(exercise),
    repsFormat: exercise?.unit === "time" ? SECONDS_FORMAT : REPS_FORMAT,
    progresses: ProgramProgression.isProgressing(row, context),
    onChange,
  };
}

export function planWeekOf(weeklySets: WeeklySets, week: number): number {
  return weeklySets.firstPlanWeek + week - 1;
}

export function weekValue(week: number): string {
  return `week-${week}`;
}

function noteText(note: ProgressionNote, set: ResolvedSet): string {
  if (note === "step-too-large") {
    return `Next step too large · stays at ${set.weightKg.value} kg`;
  }
  if (note === "progress-the-variation") {
    return `At ${set.reps.value.max} s · progress the variation`;
  }

  return `At ${set.reps.value.max} reps · harder variation or add load`;
}

export function weekDate(
  weeklySets: WeeklySets,
  week: number,
): CalendarDay | null {
  return weeklySets.blockStart
    ? weeklySets.blockStart.addDays((week - 1) * 7)
    : null;
}

export function showsCalibration(
  weeklySets: WeeklySets,
  week: number,
): boolean {
  return (
    weeklySets.showsWeight &&
    ProgramProgression.isCalibrationWeek(weeklySets.context.block, week)
  );
}

export function warmUpCountOf(week: ResolvedWeek): number {
  return week.sets.length - ProgramProgression.workingSetsOf(week).length;
}

export function weekName(planWeek: number): string {
  return `Week ${planWeek}`;
}

function datedWeekName(planWeek: number, date: CalendarDay): string {
  return `${weekName(planWeek)}, from ${longDayMonthText(date)}`;
}

/** "2 warm-up sets; 3 sets of 8–10, RIR 2–3, 60 kg", each run of equal working sets spoken on its own when they differ. */
function spokenWeek(weeklySets: WeeklySets, week: ResolvedWeek): string {
  const warmUps = warmUpCountOf(week);
  const runs = ProgramProgression.workingSetRuns(week);
  const rirOf = (run: SetRun) => `RIR ${formatRange(run.rir)}`;
  const sharedRir =
    runs.length > 1 && runs.every((run) => rirOf(run) === rirOf(runs[0]));
  const parts = runs.map((run) => {
    const { count, set } = run;
    const reps = `${formatRange(set.reps.value)}${weeklySets.repsSuffix}`;
    const weight =
      set.weightKg.value === undefined ? null : `${set.weightKg.value} kg`;

    return [
      `${counted(count, "set")} of ${reps}`,
      sharedRir ? null : rirOf(run),
      weight,
    ]
      .filter(Boolean)
      .join(", ");
  });

  return [
    ...(warmUps > 0 ? [counted(warmUps, "warm-up set")] : []),
    ...parts,
    ...(sharedRir ? [rirOf(runs[0])] : []),
  ].join("; ");
}

export function weekNoteText(week: ResolvedWeek): string | null {
  const noted = week.sets.find((set) => set.note);

  return noted?.note ? noteText(noted.note, noted) : null;
}

export function weekToggleName(
  weeklySets: WeeklySets,
  week: ResolvedWeek,
): string {
  const planWeek = planWeekOf(weeklySets, week.week);
  const date = weekDate(weeklySets, week.week);
  const note = weekNoteText(week);
  const facts = [
    `${date ? datedWeekName(planWeek, date) : weekName(planWeek)}: ${spokenWeek(weeklySets, week)}.`,
    showsCalibration(weeklySets, week.week) ? "Calibration week." : null,
    note ? `${note}.` : null,
    week.changed ? "Changed by you." : null,
  ];

  return facts.filter(Boolean).join(" ");
}

export function legendOf(weeklySets: WeeklySets): string {
  const typed = "Set by you.";
  if (weeklySets.weeks.length === 1) return typed;
  const loadingWeek = ProgramProgression.firstLoadingWeek(
    weeklySets.context.block,
  );
  const weights =
    loadingWeek === FIRST_WEEK
      ? ""
      : ` (weights: week ${planWeekOf(weeklySets, loadingWeek)})`;
  const warmUps = weeklySets.weeks.some((week) =>
    week.sets.some(
      (set) => set.kind === "warm-up" && set.weightKg.value !== undefined,
    ),
  )
    ? " Warm-up weights follow the heaviest set."
    : "";

  return `${typed} Later weeks ${weeklySets.progresses ? "follow" : "repeat"} week ${weeklySets.firstPlanWeek}${weights} and keep their own changes.${warmUps}`;
}

export function setNameOf({
  set,
  number,
}: Pick<SetInWeek, "set" | "number">): string {
  return set.kind === "warm-up" ? `warm-up set ${number}` : `set ${number}`;
}

export function weekSetName(weeklySets: WeeklySets, inWeek: SetInWeek): string {
  return `Week ${planWeekOf(weeklySets, inWeek.week.week)} ${setNameOf(inWeek)}`;
}

function sourceText(
  weeklySets: WeeklySets,
  { week, set }: SetInWeek,
  target: SetTarget,
): string {
  if (set[target].source === "typed") return "Set by you.";
  if (set.added) return "Copied when added.";
  if (week.week === FIRST_WEEK) return "Block default.";
  if (set.kind === "warm-up" && target === "weightKg") {
    return "Follows the working weight.";
  }
  if (!weeklySets.progresses || set.kind === "warm-up") {
    return `Same as week ${weeklySets.firstPlanWeek}.`;
  }

  return "Suggested.";
}

function notedTarget(note: ProgressionNote): SetTarget {
  return note === "step-too-large" ? "weightKg" : "reps";
}

export function descriptionOf(
  weeklySets: WeeklySets,
  inWeek: SetInWeek,
  target: SetTarget,
): string {
  const { note } = inWeek.set;
  const noted =
    note && notedTarget(note) === target
      ? ` ${noteText(note, inWeek.set)}.`
      : "";
  const byRir =
    target === "weightKg" && inWeek.set.weightKg.value === undefined
      ? " No weight: the client finds it by RIR."
      : "";

  return `${sourceText(weeklySets, inWeek, target)}${noted}${byRir}`;
}

export function formatWeight(weight: number | undefined): string {
  return weight === undefined ? "" : String(weight);
}

/** What a committed field types into its set, and how the change is announced. */
export type TypedEntry = { targets: TypedTargets; spoken: string };

export function typedEntryOf<Value>(
  value: Value | undefined,
  entry: (value: Value) => TypedEntry,
): TypedEntry | undefined {
  return value === undefined ? undefined : entry(value);
}

export function typedReps(reps: Range): TypedEntry {
  return { targets: { reps }, spoken: formatRange(reps) };
}

export function typedRir(rir: number): TypedEntry {
  return { targets: { rir }, spoken: String(rir) };
}

export function typedWeight(weightKg: number): TypedEntry {
  return { targets: { weightKg }, spoken: `${weightKg} kg` };
}

export type HeaderShown = "always" | "wide" | "never";

export type HeaderLabel = {
  key: "set" | "warm-up" | "reps" | "rir" | "weight" | "actions";
  text: string;
  suffix?: string;
  shown: HeaderShown;
};

export function headerLabels(weeklySets: WeeklySets): HeaderLabel[] {
  return [
    { key: "set", text: "Set", shown: "wide" },
    { key: "warm-up", text: "Warm-up", shown: "wide" },
    {
      key: "reps",
      text: weeklySets.repsName,
      suffix: weeklySets.repsFormat,
      shown: "always",
    },
    { key: "rir", text: "RIR", shown: "always" },
    ...(weeklySets.showsWeight
      ? [
          {
            key: "weight" as const,
            text: "Weight",
            suffix: "kg",
            shown: "always" as const,
          },
        ]
      : []),
    { key: "actions", text: "Remove", shown: "never" },
  ];
}

/** The plan weeks of the block that a change to its first week took back to that week's sets; weeks beyond the block are settled silently. */
export function restoredPlanWeeks(
  weeklySets: WeeklySets,
  next: ExerciseRow,
): number[] {
  const shown = new Set(weeklySets.weeks.map((week) => week.week));

  return RowWeeks.restoredWeeks(weeklySets.row, next)
    .filter((week) => shown.has(week))
    .map((week) => planWeekOf(weeklySets, week));
}
