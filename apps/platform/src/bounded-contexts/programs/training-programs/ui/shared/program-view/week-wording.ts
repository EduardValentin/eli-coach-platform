import {
  BLOCK_TYPE_LABELS,
  CardioTiming,
  SessionTiming,
  WEEKDAY_LABELS,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { longDayMonthText } from "./calendar-days";
import type { DayPlan, WeekDay, WeekView } from "./week-view";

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

/** `long` "Foundation block, week 1 of 4"; `short` "Foundation, week 1 of 4"; `heading` "Foundation · week 1 of 4". A one-week block drops the week of block: "Deload block", "Deload", "Deload week". */
type WeekOfBlockStyle = "long" | "short" | "heading";

export function weekOfPlanText(week: WeekOfPlan): string {
  return `Week ${week.weekOfPlan} of ${week.totalWeeks}`;
}

export function weekOfBlockText(
  week: WeekOfBlock,
  style: WeekOfBlockStyle,
): string {
  const name = blockName(week.block);
  if (week.block.weeks === 1) {
    return { long: `${name} block`, short: name, heading: `${name} week` }[
      style
    ];
  }
  const part = `week ${week.weekOfBlock} of ${week.block.weeks}`;
  if (style === "long") return `${name} block, ${part}`;

  return style === "short" ? `${name}, ${part}` : `${name} · ${part}`;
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
