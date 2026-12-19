import { Fragment, type ReactNode } from "react";

import {
  LAST_SET_TECHNIQUE_LABELS,
  ProgramProgression,
  type ExerciseRow,
  type ProgressionContext,
  type ResolvedWeek,
  type WeekRow,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

import {
  counted,
  formatRange,
  formatRest,
  repsUnit,
  rirSpan,
  setsBreakdown,
  weekRunsText,
} from "./program-view";
import { RirValue } from "./rir-value";

export type Target = { term: string; value: ReactNode };

/** A superset states its rest once, after its last exercise. */
export type RowPlace = "alone" | "in-superset";

export const TARGET_TERMS = {
  warmUp: "Warm-up",
  working: "Working",
  rir: "RIR",
  weight: "Weight",
  progression: "Progression",
} as const;

function noSets(sheet: DocumentWording): Target {
  return { term: sheet.strengthDay.sets, value: sheet.strengthDay.noneYet };
}

function restOf(row: WeekRow, sheet: DocumentWording): Target {
  return { term: sheet.strengthDay.rest, value: formatRest(row.restSeconds) };
}

/** "4 sets × 6–10 s", breaking only around the ×, so a unit never ends up alone on a line. */
export function workingValue(count: number, reps: string): ReactNode {
  return (
    <span>
      <span className="whitespace-nowrap">{counted(count, "set")}</span> ×{" "}
      <span className="whitespace-nowrap">{reps}</span>
    </span>
  );
}

export function WeightValue({ weightKg }: { weightKg: number }) {
  return (
    <span className="whitespace-nowrap">
      {weightKg} <span className="font-normal text-text-secondary">kg</span>
    </span>
  );
}

function workingTarget(working: number, reps: string | null): Target {
  return {
    term: TARGET_TERMS.working,
    value: reps
      ? workingValue(working, reps)
      : `${counted(working, "set")}, varied`,
  };
}

export function rowTargets(row: WeekRow, repsSuffix: string): Target[] {
  const { warmUp, working, reps, rir } = setsBreakdown(row.sets, repsSuffix);
  if (warmUp + working === 0) return [noSets(ENGLISH_DOCUMENT_WORDING)];

  return [
    ...(warmUp > 0
      ? [{ term: TARGET_TERMS.warmUp, value: counted(warmUp, "set") }]
      : []),
    ...(working > 0 ? [workingTarget(working, reps)] : []),
    ...(rir ? [{ term: TARGET_TERMS.rir, value: <RirValue rir={rir} /> }] : []),
    restOf(row, ENGLISH_DOCUMENT_WORDING),
  ];
}

/** What reads beside a row's set table: its rest, unless a superset states it, its tempo and its last-set technique. */
export function rowRestAndTechnique(
  row: WeekRow,
  place: RowPlace,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): Target[] {
  if (row.sets.length === 0) return [noSets(sheet)];

  return [
    ...(place === "in-superset" ? [] : [restOf(row, sheet)]),
    ...(row.tempo ? [{ term: "Tempo", value: row.tempo }] : []),
    ...(row.lastSetTechnique === "none"
      ? []
      : [
          {
            term: sheet.strengthDay.lastSet,
            value: LAST_SET_TECHNIQUE_LABELS[row.lastSetTechnique],
          },
        ]),
  ];
}

type Change = { from: string; to: string };

function goesBothWays(values: readonly number[]): boolean {
  const steps = values
    .slice(1)
    .map((value, index) => Math.sign(value - values[index]));

  return steps.includes(1) && steps.includes(-1);
}

function countChange(counts: readonly number[]): Change[] {
  const [from] = counts;
  const to = counts[counts.length - 1];

  return from === to ? [] : [{ from: String(from), to: `${to} sets` }];
}

function weekRir(week: ResolvedWeek): string {
  return formatRange(
    rirSpan(ProgramProgression.workingSetsOf(week).map((set) => set.rir.value)),
  );
}

/** Between two weeks whose working sets are each one kind of set, so the first set speaks for the weight and reps and the RIR spans every set. */
function targetChanges(
  startWeek: ResolvedWeek,
  lastWeek: ResolvedWeek,
  context: ProgressionContext,
): Change[] {
  const [start] = ProgramProgression.workingSetsOf(startWeek);
  const [last] = ProgramProgression.workingSetsOf(lastWeek);
  const from = start.weightKg.value;
  const to = last.weightKg.value;
  const weight =
    from !== undefined && to !== undefined && from !== to
      ? [{ from: String(from), to: `${to} kg` }]
      : [];
  const rir =
    weekRir(startWeek) === weekRir(lastWeek)
      ? []
      : [{ from: `RIR ${weekRir(startWeek)}`, to: weekRir(lastWeek) }];
  if (weight.length + rir.length > 0) return [...weight, ...rir];

  return start.reps.value.min === last.reps.value.min
    ? []
    : [
        {
          from: String(start.reps.value.min),
          to: `${last.reps.value.min} ${repsUnit(context.exercise, "spelled")}`,
        },
      ];
}

function changeValue(
  changes: readonly Change[],
  notes: readonly string[] = [],
): ReactNode {
  const visual = [
    ...changes.map(({ from, to }) => `${from} → ${to}`),
    ...notes,
  ];

  return (
    <>
      <span aria-hidden="true">
        {visual.map((text, index) => (
          <Fragment key={text}>
            {index > 0 && " · "}
            <span className="whitespace-nowrap">{text}</span>
          </Fragment>
        ))}
      </span>
      <span className="sr-only">
        {[...changes.map(({ from, to }) => `${from} to ${to}`), ...notes].join(
          ", ",
        )}
      </span>
    </>
  );
}

function differingWeeksNote(planWeeks: readonly number[]): string {
  return `${planWeeks.length === 1 ? "week" : "weeks"} ${weekRunsText(planWeeks)} ${planWeeks.length === 1 ? "differs" : "differ"}`;
}

function workingCountsOf(weeks: readonly ResolvedWeek[]): number[] {
  return weeks.map((week) => ProgramProgression.workingSetsOf(week).length);
}

function evenProgressionValue(
  weeks: readonly ResolvedWeek[],
  context: ProgressionContext,
): ReactNode | null {
  const changes = [
    ...countChange(workingCountsOf(weeks)),
    ...targetChanges(weeks[0], weeks[weeks.length - 1], context),
  ];

  return changes.length === 0 ? null : changeValue(changes);
}

function differingWeeksValue(
  weeks: readonly ResolvedWeek[],
  context: ProgressionContext,
  firstPlanWeek: number,
): ReactNode {
  const [firstCount] = workingCountsOf(weeks);
  const isUniform = (week: ResolvedWeek) =>
    !ProgramProgression.hasDifferentWorkingSets(week) &&
    ProgramProgression.workingSetsOf(week).length === firstCount;
  const uniform = weeks.filter(isUniform);
  const differing = weeks.flatMap((week, index) =>
    isUniform(week) ? [] : [firstPlanWeek + index],
  );
  if (uniform.length === 0) return "every week differs";
  const changes =
    uniform.length >= 2
      ? targetChanges(uniform[0], uniform[uniform.length - 1], context)
      : [];

  return changeValue(changes, [differingWeeksNote(differing)]);
}

function weeksValue(
  weeks: readonly ResolvedWeek[],
  context: ProgressionContext,
  firstPlanWeek: number,
): ReactNode | null {
  const progressesEvenly =
    !weeks.some(ProgramProgression.hasDifferentWorkingSets) &&
    !goesBothWays(workingCountsOf(weeks));

  return progressesEvenly
    ? evenProgressionValue(weeks, context)
    : differingWeeksValue(weeks, context, firstPlanWeek);
}

/** How the row's targets move across the block's weeks, read from its first loading week (the calibration week has no weight). */
export function weekRangeTargets(
  row: ExerciseRow,
  context: ProgressionContext,
  firstPlanWeek: number,
): Target[] {
  const { block } = context;
  const startIndex = ProgramProgression.firstLoadingWeek(block) - 1;
  if (block.weeks - startIndex < 2) return [];
  const value = weeksValue(
    ProgramProgression.resolvedWeeks(row, context).slice(startIndex),
    context,
    firstPlanWeek + startIndex,
  );
  if (value === null) return [];

  return [{ term: TARGET_TERMS.progression, value }];
}
