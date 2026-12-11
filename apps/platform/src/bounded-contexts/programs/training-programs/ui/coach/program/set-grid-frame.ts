import { cn } from "~/shared/design-system/lib";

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

/** The lead track holds a set's mark in its line and a week's label in its row, so both start their columns at the same place. */
export const LEAD_TRACK = "[--set-lead-track:7rem]";

/**
 * Below the set-line container width a set is its lead and warm-up switch over its fields and Remove;
 * from it, one table line with the columns Set, Warm-up, Reps, RIR, Weight and Remove. The empty track before Remove keeps it on the chevron's axis.
 */
const COLUMNS_WITH_WEIGHT =
  "grid-cols-[repeat(3,minmax(0,1fr))_auto] @set-line:grid-cols-[var(--set-lead-track)_5rem_5rem_4rem_5rem_minmax(0,1fr)_auto]";
const COLUMNS_WITHOUT_WEIGHT =
  "grid-cols-[repeat(2,minmax(0,1fr))_auto] @set-line:grid-cols-[var(--set-lead-track)_5rem_5rem_4rem_minmax(0,1fr)_auto]";

/**
 * A closed week's columns, with the gap the columns list keeps between them. Below the set-line width the short columns take what their content needs
 * and Working takes the rest; from it they are shares of the row. Either way the row is equally wide in every week, so reading down a column follows it
 * through the block, and a column the block lacks leaves its track at the end.
 */
export const SUMMARY_COLUMNS_WITH_WARM_UP =
  "gap-x-6 grid-cols-[max-content_minmax(min-content,1fr)_max-content_max-content] @set-line:grid-cols-[minmax(0,2fr)_minmax(0,4fr)_minmax(0,1.5fr)_minmax(0,3fr)]";
export const SUMMARY_COLUMNS_WITHOUT_WARM_UP =
  "gap-x-6 grid-cols-[minmax(min-content,1fr)_max-content_max-content_max-content] @set-line:grid-cols-[minmax(0,4fr)_minmax(0,1.5fr)_minmax(0,3fr)_minmax(0,2fr)]";

/** Reset and the chevron take the two tracks at the end of a week row; the chevron's sits on the axis of the sets' Remove buttons. */
export const WEEK_ROW_TRACKS = cn(
  "[--week-gap:1rem] [--week-reset-track:2rem] [--week-chevron-track:3rem]",
  "[--week-actions:calc(var(--week-reset-track)_+_var(--week-chevron-track)_+_2_*_var(--week-gap))]",
  "grid-cols-[minmax(0,1fr)_var(--week-reset-track)_var(--week-chevron-track)] gap-x-(--week-gap)",
);

export type SetGridProps = {
  row: ExerciseRow;
  exercise: LibraryExercise | undefined;
  schedule: BlockSchedule;
  exerciseName: string;
  rowResets: number;
  onChange: (row: ExerciseRow) => void;
};

export type Frame = {
  row: ExerciseRow;
  context: ProgressionContext;
  weeks: ResolvedWeek[];
  firstPlanWeek: number;
  blockStart: CalendarDay | null;
  columns: string;
  showsWeight: boolean;
  showsWarmUps: boolean;
  repsName: string;
  repsSuffix: string;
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

export function frameOf({
  row,
  exercise,
  schedule,
  onChange,
}: SetGridProps): Frame {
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
    columns: showsWeight ? COLUMNS_WITH_WEIGHT : COLUMNS_WITHOUT_WEIGHT,
    showsWeight,
    showsWarmUps,
    repsName: repsUnit(exercise, "column"),
    repsSuffix: repsSuffix(exercise),
    progresses: ProgramProgression.isProgressing(row, context),
    onChange,
  };
}

export function planWeekOf(frame: Frame, week: number): number {
  return frame.firstPlanWeek + week - 1;
}

export function weekValue(week: number): string {
  return `week-${week}`;
}

export function noteText(note: ProgressionNote, set: ResolvedSet): string {
  if (note === "step-too-large") {
    return `Next step too large · stays at ${set.weightKg.value} kg`;
  }
  if (note === "progress-the-variation") {
    return `At ${set.reps.value.max} s · progress the variation`;
  }

  return `At ${set.reps.value.max} reps · harder variation or add load`;
}

export function weekDate(frame: Frame, week: number): CalendarDay | null {
  return frame.blockStart ? frame.blockStart.addDays((week - 1) * 7) : null;
}

export function showsCalibration(frame: Frame, week: number): boolean {
  return (
    frame.showsWeight &&
    ProgramProgression.isCalibrationWeek(frame.context.block, week)
  );
}

export function warmUpCountOf(week: ResolvedWeek): number {
  return week.sets.length - ProgramProgression.workingSetsOf(week).length;
}

export function weekName(planWeek: number, date: CalendarDay | null): string {
  return date
    ? `Week ${planWeek}, from ${longDayMonthText(date)}`
    : `Week ${planWeek}`;
}

/** "2 warm-up sets; 3 sets of 8–10, RIR 2–3, 60 kg", each run of equal working sets spoken on its own when they differ. */
export function spokenWeek(frame: Frame, week: ResolvedWeek): string {
  const warmUps = warmUpCountOf(week);
  const runs = ProgramProgression.workingSetRuns(week);
  const rirOf = (run: SetRun) => `RIR ${formatRange(run.rir)}`;
  const sharedRir =
    runs.length > 1 && runs.every((run) => rirOf(run) === rirOf(runs[0]));
  const parts = runs.map((run) => {
    const { count, set } = run;
    const reps = `${formatRange(set.reps.value)}${frame.repsSuffix}`;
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

export function weekToggleName(frame: Frame, week: ResolvedWeek): string {
  const planWeek = planWeekOf(frame, week.week);
  const note = weekNoteText(week);
  const facts = [
    `${weekName(planWeek, weekDate(frame, week.week))}: ${spokenWeek(frame, week)}.`,
    showsCalibration(frame, week.week) ? "Calibration week." : null,
    note ? `${note}.` : null,
    week.changed ? "Changed by you." : null,
  ];

  return facts.filter(Boolean).join(" ");
}

export function legendOf(frame: Frame): string {
  const typed = "Set by you.";
  if (frame.weeks.length === 1) return typed;
  const loadingWeek = ProgramProgression.firstLoadingWeek(frame.context.block);
  const weights =
    loadingWeek === FIRST_WEEK
      ? ""
      : ` (weights: week ${planWeekOf(frame, loadingWeek)})`;
  const warmUps = frame.weeks.some((week) =>
    week.sets.some(
      (set) => set.kind === "warm-up" && set.weightKg.value !== undefined,
    ),
  )
    ? " Warm-up weights follow the heaviest set."
    : "";

  return `${typed} Later weeks ${frame.progresses ? "follow" : "repeat"} week ${frame.firstPlanWeek}${weights} and keep their own changes.${warmUps}`;
}

export function setNameOf({
  set,
  number,
}: Pick<SetInWeek, "set" | "number">): string {
  return set.kind === "warm-up" ? `warm-up set ${number}` : `set ${number}`;
}

export function weekSetName(frame: Frame, inWeek: SetInWeek): string {
  return `Week ${planWeekOf(frame, inWeek.week.week)} ${setNameOf(inWeek)}`;
}

export function sourceText(
  frame: Frame,
  { week, set }: SetInWeek,
  target: SetTarget,
): string {
  if (set[target].source === "typed") return "Set by you.";
  if (set.added) return "Copied when added.";
  if (week.week === FIRST_WEEK) return "Block default.";
  if (set.kind === "warm-up" && target === "weightKg") {
    return "Follows the working weight.";
  }
  if (!frame.progresses || set.kind === "warm-up") {
    return `Same as week ${frame.firstPlanWeek}.`;
  }

  return "Suggested.";
}

function notedTarget(note: ProgressionNote): SetTarget {
  return note === "step-too-large" ? "weightKg" : "reps";
}

export function descriptionOf(
  frame: Frame,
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

  return `${sourceText(frame, inWeek, target)}${noted}${byRir}`;
}

export function formatWeight(weight: number | undefined): string {
  return weight === undefined ? "" : String(weight);
}

/** An empty field gives the value back to its suggestion, so it reads as no value rather than as text it refuses. */
export function parseOptional<Value>(
  parse: (text: string) => Value | null,
): (text: string) => Value | undefined | null {
  return (text) => (text.trim() === "" ? undefined : parse(text));
}

export type TypedValue = { value: TypedTargets; spoken: string };

export function typedValue<Value>(
  value: Value | undefined,
  typed: (value: Value) => TypedValue,
): TypedValue | undefined {
  return value === undefined ? undefined : typed(value);
}

export function typedReps(reps: Range): TypedValue {
  return { value: { reps }, spoken: formatRange(reps) };
}

export function typedRir(rir: number): TypedValue {
  return { value: { rir }, spoken: String(rir) };
}

export function typedWeight(weightKg: number): TypedValue {
  return { value: { weightKg }, spoken: `${weightKg} kg` };
}

export type HeaderShown = "always" | "wide" | "never";

export type HeaderLabel = {
  key: "set" | "warm-up" | "reps" | "rir" | "weight" | "actions";
  text: string;
  suffix?: string;
  shown: HeaderShown;
};

export function headerLabels(frame: Frame): HeaderLabel[] {
  return [
    { key: "set", text: "Set", shown: "wide" },
    { key: "warm-up", text: "Warm-up", shown: "wide" },
    {
      key: "reps",
      text: frame.repsName,
      suffix: REPS_FORMAT,
      shown: "always",
    },
    { key: "rir", text: "RIR", shown: "always" },
    ...(frame.showsWeight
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
export function restoredPlanWeeks(frame: Frame, next: ExerciseRow): number[] {
  const shown = new Set(frame.weeks.map((week) => week.week));

  return RowWeeks.restoredWeeks(frame.row, next)
    .filter((week) => shown.has(week))
    .map((week) => planWeekOf(frame, week));
}
