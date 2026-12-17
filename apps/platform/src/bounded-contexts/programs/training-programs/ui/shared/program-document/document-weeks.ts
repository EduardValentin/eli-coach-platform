import type {
  SetSpec,
  WeekRow,
  WeekSession,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { blockSpan } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import {
  planWeekAt,
  type DayPlan,
  type WeekDay,
  type WeekView,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";

import type { DocumentReading } from "./document-reading";

type DatedDay = WeekView["days"][number];
export type SessionDay = DatedDay & {
  plan: Extract<DayPlan, { kind: "session" }>;
};
export type CardioDay = DatedDay & {
  plan: Extract<DayPlan, { kind: "cardio" }>;
};
export type PrintedDay = { week: WeekView; day: SessionDay };

/** The week the version was published in: a document reprinted mid-plan starts there, not at week 1. A version published after the plan's last day answers the plan's week count plus 1, so no block has pages. */
export function publicationWeek({
  calendar,
  publishedOn,
}: DocumentReading): number {
  const position = calendar.positionOn(publishedOn);
  if (position.status === "before") return 1;

  return position.status === "ended"
    ? calendar.totalWeeks() + 1
    : position.weekOfPlan;
}

export function weeksOfBlock(
  reading: DocumentReading,
  blockIndex: number,
  from: number,
): WeekView[] {
  const { startWeek, endWeek } = blockSpan(
    reading.content.plan.blocks,
    blockIndex,
  );
  const first = Math.max(startWeek, from);

  return Array.from({ length: Math.max(endWeek - first + 1, 0) }, (_, offset) =>
    planWeekAt(reading, first + offset),
  );
}

export function firstWeekOfBlock(
  reading: DocumentReading,
  blockIndex: number,
): number {
  return blockSpan(reading.content.plan.blocks, blockIndex).startWeek;
}

export const GLANCE_ANCHOR = "program-at-a-glance";

export function weekAnchor(weekOfPlan: number): string {
  return `week-${weekOfPlan}`;
}

export function dayPageAnchor(
  week: Pick<WeekView, "weekOfPlan">,
  day: Pick<WeekDay, "weekday">,
): string {
  return `${weekAnchor(week.weekOfPlan)}-${day.weekday}`;
}

export function loggedRows(session: WeekSession): WeekRow[] {
  return session.rows.filter(
    (row) => row.exerciseId !== "" && row.sets.length > 0,
  );
}

function hasPage(day: DatedDay): day is SessionDay | CardioDay {
  if (day.plan.kind === "session") {
    return loggedRows(day.plan.session).length > 0;
  }

  return day.plan.kind === "cardio" && day.plan.cardio.segments.length > 0;
}

export function isCardioDay(day: SessionDay | CardioDay): day is CardioDay {
  return day.plan.kind === "cardio";
}

export function trainingDays(week: WeekView): (SessionDay | CardioDay)[] {
  return week.isWritten ? week.days.filter(hasPage) : [];
}

function strengthDayOf(
  week: WeekView,
  weekday: WeekDay["weekday"],
): SessionDay | undefined {
  return trainingDays(week).find(
    (day): day is SessionDay =>
      day.weekday === weekday && day.plan.kind === "session",
  );
}

/** A warm-up set prints no RIR. */
function printedRir(set: SetSpec): number | null {
  return set.kind === "working" ? set.rir : null;
}

function samePrintedSet(a: SetSpec, b: SetSpec): boolean {
  return (
    a.kind === b.kind &&
    a.reps.min === b.reps.min &&
    a.reps.max === b.reps.max &&
    a.weightKg === b.weightKg &&
    printedRir(a) === printedRir(b)
  );
}

function samePrintedRows(
  a: readonly WeekRow[],
  b: readonly WeekRow[],
): boolean {
  return (
    a.length === b.length &&
    a.every(
      (row, index) =>
        row.sets.length === b[index].sets.length &&
        row.sets.every((set, at) => samePrintedSet(set, b[index].sets[at])),
    )
  );
}

function printsSameSets(a: PrintedDay, b: PrintedDay): boolean {
  return (
    a.week.calibration === b.week.calibration &&
    samePrintedRows(
      loggedRows(a.day.plan.session),
      loggedRows(b.day.plan.session),
    )
  );
}

/** The earliest match: its page is always printed in full, so a link to it never lands on another "same sets" note. */
export function samePrintedDay(
  earlier: readonly WeekView[],
  printed: PrintedDay,
): PrintedDay | null {
  for (const week of earlier) {
    const day = strengthDayOf(week, printed.day.weekday);
    if (day && printsSameSets({ week, day }, printed)) return { week, day };
  }

  return null;
}

export function printsSamePages(week: WeekView, first: WeekView): boolean {
  return trainingDays(week).every(
    (day) =>
      isCardioDay(day) || samePrintedDay([first], { week, day }) !== null,
  );
}
