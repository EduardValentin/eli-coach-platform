import {
  PlanCalendar,
  type CalendarDay,
  type ClientLevel,
  type GuideTexts,
  type LibraryExercise,
  type ProgramContent,
  type ProgramLanguage,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type {
  ProgramPlanView,
  ProgramReadingView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";

import { calendarDayOf, longDayMonthText } from "./calendar-days";

/** A published version as one viewer reads it: its plan on her calendar, from her own today. */
export type ProgramReading = {
  plan: ProgramPlanView;
  content: ProgramContent;
  guideTexts: GuideTexts;
  level: ClientLevel;
  language: ProgramLanguage;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  calendar: PlanCalendar;
  today: CalendarDay;
};

type PublishedReading = { plan: ProgramPlanView; reading: ProgramReadingView };

export function datedPlanOf(
  plan: ProgramPlanView,
  timeZone: string,
): { calendar: PlanCalendar; today: CalendarDay } {
  return {
    calendar: PlanCalendar.of(
      calendarDayOf(plan.dayOne, timeZone),
      plan.blocks.map((block) => block.weeks),
      plan.checkInWeekday,
    ),
    today: calendarDayOf(plan.now, timeZone),
  };
}

export function programReadingOf(
  { plan, reading }: PublishedReading,
  timeZone: string,
): ProgramReading {
  return {
    plan,
    content: reading.content,
    guideTexts: reading.guideTexts,
    level: reading.level,
    language: reading.language,
    exercisesById: new Map(
      reading.libraryExercises.map((exercise) => [exercise.id, exercise]),
    ),
    ...datedPlanOf(plan, timeZone),
  };
}

/** "Ended 18 February" after the plan, "Starts 4 December" before it, nothing while she is in it. */
export function planStatusText({
  calendar,
  today,
}: ProgramReading): string | null {
  const { status } = calendar.positionOn(today);
  if (status === "ended") {
    return `Ended ${longDayMonthText(calendar.lastDay())}`;
  }

  return status === "before"
    ? `Starts ${longDayMonthText(calendar.blockSpan(0).firstDay)}`
    : null;
}
