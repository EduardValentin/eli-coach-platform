import {
  BLOCK_TYPE_LABELS,
  BlockFilling,
  CardioTiming,
  ProgramProgression,
  SessionTiming,
  WEEKDAY_LABELS,
  type Block,
  type CalendarDay,
  type CardioSession,
  type Session,
  type WeekContext,
  type WeekSession,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { longDayMonthText } from "./calendar-days";
import type { PlacedTexts } from "./program-text-placement";
import type { ProgramReading } from "./program-reading";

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

type DatedWeekDay = Required<WeekDay>;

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

export type DayContext = {
  reading: ProgramReading;
  week: WeekView;
  texts: PlacedTexts;
};

export type WeekTiming = Omit<WeekContext, "block">;

type StoredDayPlan =
  | { kind: "session"; session: Session }
  | { kind: "cardio"; cardio: CardioSession }
  | { kind: "rest" };

const DAYS_PER_WEEK = 7;

function storedPlanOn(block: Block, weekday: Weekday): StoredDayPlan {
  const entry = block.calendar[weekday];
  const session =
    entry.kind === "session"
      ? block.sessions.find((candidate) => candidate.id === entry.sessionId)
      : undefined;
  if (session) return { kind: "session", session };
  const cardio =
    entry.kind === "cardio"
      ? block.cardioSessions.find(
          (candidate) => candidate.id === entry.cardioId,
        )
      : undefined;

  return cardio ? { kind: "cardio", cardio } : { kind: "rest" };
}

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
  const plan = storedPlanOn(block, weekday);
  if (plan.kind !== "session") return plan;

  return sessionPlan(
    SessionTiming.longestWeekOf(plan.session, { block, ...timing }),
    timing,
  );
}

type WeekOfBlockPlace = { block: Block; weekOfBlock: number };

function planAtWeek(
  plan: StoredDayPlan,
  { block, weekOfBlock }: WeekOfBlockPlace,
  reading: ProgramReading,
): DayPlan {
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

export function weekViewAt(
  reading: ProgramReading,
  weekOfPlan: number,
): WeekView {
  const { calendar, today } = reading;
  const week = calendar.weeks()[weekOfPlan - 1];
  const block = reading.content.plan.blocks[week.blockIndex];
  const inPlan = calendar.positionOn(today).status === "in-plan";
  const place = { block, weekOfBlock: week.weekOfBlock };

  return {
    weekOfPlan,
    totalWeeks: calendar.totalWeeks(),
    block,
    blockIndex: week.blockIndex,
    weekOfBlock: week.weekOfBlock,
    blockStart: calendar.blockSpan(week.blockIndex).firstDay,
    calibration: block.calibrationWeek && week.weekOfBlock === 1,
    isWritten: BlockFilling.isWritten(block),
    days: Array.from({ length: DAYS_PER_WEEK }, (_, offset) => {
      const date = week.firstDay.addDays(offset);
      const weekday = date.weekday();

      return {
        weekday,
        date,
        checkIn: week.formDay?.compareTo(date) === 0,
        isToday: inPlan && date.compareTo(today) === 0,
        plan: planAtWeek(storedPlanOn(block, weekday), place, reading),
      };
    }),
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

export function dayPlanName(plan: DayPlan): string {
  if (plan.kind === "session") return plan.session.name;

  return plan.kind === "cardio" ? plan.cardio.name : "Rest";
}

/** "Monday 21 December" on a dated day, the weekday alone on an undated one. */
export function dayDateText({ weekday, date }: WeekDay): string {
  const label = WEEKDAY_LABELS[weekday];

  return date ? `${label} ${longDayMonthText(date)}` : label;
}

export function blockName(block: Pick<Block, "type">): string {
  return BLOCK_TYPE_LABELS[block.type];
}

type WeekOfPlan = Pick<WeekView, "weekOfPlan" | "totalWeeks">;
type WeekOfBlock = {
  block: Pick<Block, "type" | "weeks">;
  weekOfBlock: number;
};

/** `long` "Foundation block, week 1 of 4"; `short` "Foundation, week 1 of 4". A one-week block drops the week of block: "Deload block", "Deload". */
type WeekOfBlockStyle = "long" | "short";

export function weekOfPlanText(week: WeekOfPlan): string {
  return `Week ${week.weekOfPlan} of ${week.totalWeeks}`;
}

export function weekOfBlockText(
  week: WeekOfBlock,
  style: WeekOfBlockStyle,
): string {
  const name = blockName(week.block);
  if (week.block.weeks === 1) {
    return style === "long" ? `${name} block` : name;
  }
  const part = `week ${week.weekOfBlock} of ${week.block.weeks}`;

  return style === "long" ? `${name} block, ${part}` : `${name}, ${part}`;
}

type DayLength = { shown: string; spoken: string };

export function dayLengthOf(plan: DayPlan): DayLength | null {
  if (plan.kind === "session") {
    return {
      shown: SessionTiming.estimatedDuration(plan.minutes),
      spoken: `about ${plan.minutes} min`,
    };
  }
  if (plan.kind === "rest" || plan.cardio.segments.length === 0) return null;
  const minutes = `${CardioTiming.sessionMinutes(plan.cardio)} min`;

  return { shown: minutes, spoken: minutes };
}

export function weekdayAbbreviation(weekday: Weekday): string {
  return WEEKDAY_LABELS[weekday].slice(0, 3);
}
