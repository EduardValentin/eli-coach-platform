import {
  CardioTiming,
  SessionTiming,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

import { longDayMonthText } from "./calendar-days";
import type { DayPlan, WeekDay, WeekView } from "./week-view";

export function dayPlanName(
  plan: DayPlan,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  if (plan.kind === "session") return plan.session.name;

  return plan.kind === "cardio" ? plan.cardio.name : sheet.weeks.restDay;
}

/** "Monday 21 December" on a dated day, the weekday alone on an undated one. */
export function dayDateText(
  { weekday, date }: WeekDay,
  dates: DocumentWording["dates"] = ENGLISH_DOCUMENT_WORDING.dates,
): string {
  const label = dates.weekdays[weekday];

  return date ? `${label} ${longDayMonthText(date, dates)}` : label;
}

export function blockName(
  block: Pick<Block, "type">,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  return sheet.blocks.names[block.type];
}

type WeekOfPlan = Pick<WeekView, "weekOfPlan" | "totalWeeks">;
type WeekOfBlock = {
  block: Pick<Block, "type" | "weeks">;
  weekOfBlock: number;
};

/** `long` "Foundation block, week 1 of 4"; `short` "Foundation, week 1 of 4"; `heading` "Foundation · week 1 of 4". A one-week block drops the week of block: "Deload block", "Deload", "Deload week". Only the viewer shows `short`, so it reads English alone. */
type WeekOfBlockStyle = "long" | "short" | "heading";

export function weekOfPlanText(
  week: WeekOfPlan,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  return sheet.glance.weekOfPlan(week.weekOfPlan, week.totalWeeks);
}

export function planWeekText(week: WeekOfPlan): string {
  return `Plan week ${week.weekOfPlan} of ${week.totalWeeks}`;
}

export function weekOfBlockText(
  week: WeekOfBlock,
  style: WeekOfBlockStyle,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  const blockWeek = {
    blockType: week.block.type,
    blockWeeks: week.block.weeks,
    weekOfBlock: week.weekOfBlock,
  };
  if (style === "long") return sheet.blocks.weekOfBlockLong(blockWeek);
  if (style === "heading") return sheet.blocks.weekOfBlockHeading(blockWeek);
  const name = blockName(week.block);

  return week.block.weeks === 1
    ? name
    : `${name}, week ${week.weekOfBlock} of ${week.block.weeks}`;
}

type DayLength = { shown: string; spoken: string };

export function dayLengthOf(
  plan: DayPlan,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): DayLength | null {
  if (plan.kind === "session") {
    return {
      shown: SessionTiming.estimatedDuration(plan.minutes),
      spoken: sheet.weeks.aboutMinutes(plan.minutes),
    };
  }
  if (plan.kind === "rest" || plan.cardio.segments.length === 0) return null;
  const minutes = `${CardioTiming.sessionMinutes(plan.cardio)} min`;

  return { shown: minutes, spoken: minutes };
}
