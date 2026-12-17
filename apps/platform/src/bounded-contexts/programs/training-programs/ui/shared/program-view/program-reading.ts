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
  PublishedPlanView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";

import { calendarDayOf, longDayMonthText } from "./calendar-days";

/** A published version's plan on the calendar of one time zone, with no today. */
export type PlanReading = {
  plan: PublishedPlanView;
  content: ProgramContent;
  guideTexts: GuideTexts;
  level: ClientLevel;
  language: ProgramLanguage;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  calendar: PlanCalendar;
};

/** A published version as one viewer reads it: its plan on her calendar, from her own today. */
export type ProgramReading = PlanReading & {
  plan: ProgramPlanView;
  today: CalendarDay;
};

function planCalendarOf(
  plan: PublishedPlanView,
  timeZone: string,
): PlanCalendar {
  return PlanCalendar.of(
    calendarDayOf(plan.dayOne, timeZone),
    plan.blocks.map((block) => block.weeks),
    plan.checkInWeekday,
  );
}

export function datedPlanOf(
  plan: ProgramPlanView,
  timeZone: string,
): { calendar: PlanCalendar; today: CalendarDay } {
  return {
    calendar: planCalendarOf(plan, timeZone),
    today: calendarDayOf(plan.now, timeZone),
  };
}

export function planReadingOf(
  { plan, reading }: { plan: PublishedPlanView; reading: ProgramReadingView },
  timeZone: string,
): PlanReading {
  return {
    plan,
    content: reading.content,
    guideTexts: reading.guideTexts,
    level: reading.level,
    language: reading.language,
    exercisesById: new Map(
      reading.libraryExercises.map((exercise) => [exercise.id, exercise]),
    ),
    calendar: planCalendarOf(plan, timeZone),
  };
}

export function programReadingOf(
  { plan, reading }: { plan: ProgramPlanView; reading: ProgramReadingView },
  timeZone: string,
): ProgramReading {
  return {
    ...planReadingOf({ plan, reading }, timeZone),
    plan,
    today: calendarDayOf(plan.now, timeZone),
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
