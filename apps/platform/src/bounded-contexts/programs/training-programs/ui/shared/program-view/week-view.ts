import {
  BlockCalendar,
  BlockFilling,
  ProgramProgression,
  SessionTiming,
  type Block,
  type CalendarDay,
  type CardioSession,
  type PlannedTraining,
  type WeekContext,
  type WeekSession,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { PlanReading, ProgramReading } from "./program-reading";

export type DayPlan =
  | { kind: "session"; session: WeekSession; minutes: number }
  | { kind: "cardio"; cardio: CardioSession }
  | { kind: "rest" };

/** A day of a week; a week of the plan dates it, while the builder's week of a block has no dates. */
export type WeekDay = {
  weekday: Weekday;
  plan: DayPlan;
  date?: CalendarDay;
  checkIn?: boolean;
  isToday?: boolean;
};

type DatedWeekDay = WeekDay & { date: CalendarDay; checkIn: boolean };

export type WeekView = {
  weekOfPlan: number;
  totalWeeks: number;
  block: Block;
  blockIndex: number;
  weekOfBlock: number;
  blockStart: CalendarDay;
  calibration: boolean;
  isWritten: boolean;
  days: DatedWeekDay[];
};

export type WeekTiming = Omit<WeekContext, "block">;

const DAYS_PER_WEEK = 7;

function sessionPlan(session: WeekSession, timing: WeekTiming): DayPlan {
  return {
    kind: "session",
    session,
    minutes: SessionTiming.estimatedMinutes(session, timing.exercisesById),
  };
}

/** A day of a block as the builder plans it: a session read at its longest week. */
export function planOn(
  block: Block,
  weekday: Weekday,
  timing: WeekTiming,
): DayPlan {
  const plan = BlockCalendar.planOn(block, weekday);
  if (plan === undefined) return { kind: "rest" };
  if (plan.kind !== "session") return plan;

  return sessionPlan(
    SessionTiming.longestWeekOf(plan.session, { block, ...timing }),
    timing,
  );
}

type WeekOfBlockPlace = { block: Block; weekOfBlock: number };

export function planAtWeek(
  plan: PlannedTraining | undefined,
  { block, weekOfBlock }: WeekOfBlockPlace,
  reading: WeekTiming,
): DayPlan {
  if (plan === undefined) return { kind: "rest" };
  if (plan.kind !== "session") return plan;
  const timing = { level: reading.level, exercisesById: reading.exercisesById };

  return sessionPlan(
    ProgramProgression.sessionAtWeek(plan.session, weekOfBlock, {
      block,
      ...timing,
    }),
    timing,
  );
}

export function currentWeekOfPlan({ calendar, today }: ProgramReading): number {
  const position = calendar.positionOn(today);
  if (position.status === "in-plan") return position.weekOfPlan;

  return position.status === "ended" ? calendar.totalWeeks() : 1;
}

export function clampedWeekOfPlan(
  reading: ProgramReading,
  requested: number | null,
): number {
  if (requested === null || !Number.isInteger(requested)) {
    return currentWeekOfPlan(reading);
  }

  return Math.min(Math.max(requested, 1), reading.calendar.totalWeeks());
}

/** A week of the plan as the plan dates it, with no day marked today. */
export function planWeekAt(reading: PlanReading, weekOfPlan: number): WeekView {
  const { calendar } = reading;
  const week = calendar.weeks()[weekOfPlan - 1];
  const block = reading.content.plan.blocks[week.blockIndex];
  const place = { block, weekOfBlock: week.weekOfBlock };

  return {
    weekOfPlan,
    totalWeeks: calendar.totalWeeks(),
    block,
    blockIndex: week.blockIndex,
    weekOfBlock: week.weekOfBlock,
    blockStart: calendar.blockSpan(week.blockIndex).firstDay,
    calibration: ProgramProgression.isCalibrationWeek(block, week.weekOfBlock),
    isWritten: BlockFilling.isWritten(block),
    days: Array.from({ length: DAYS_PER_WEEK }, (_, offset) => {
      const date = week.firstDay.addDays(offset);
      const weekday = date.weekday();

      return {
        weekday,
        date,
        checkIn: week.formDay?.compareTo(date) === 0,
        plan: planAtWeek(BlockCalendar.planOn(block, weekday), place, reading),
      };
    }),
  };
}

export function weekViewAt(
  reading: ProgramReading,
  weekOfPlan: number,
): WeekView {
  const { calendar, today } = reading;
  const week = planWeekAt(reading, weekOfPlan);
  const inPlan = calendar.positionOn(today).status === "in-plan";

  return {
    ...week,
    days: week.days.map((day) => ({
      ...day,
      isToday: inPlan && day.date.compareTo(today) === 0,
    })),
  };
}

function isTrainingDay(day: WeekDay): boolean {
  return day.plan.kind !== "rest";
}

/** Today when she trains today, else the nearest training day after it, else the latest one before it; the first training day of a week without today. */
export function defaultWeekday(week: WeekView): Weekday | null {
  const from = Math.max(
    week.days.findIndex((day) => day.isToday),
    0,
  );
  const upcoming = week.days.slice(from).find(isTrainingDay);
  const earlier = week.days.slice(0, from).reverse().find(isTrainingDay);

  return (upcoming ?? earlier)?.weekday ?? null;
}
