import {
  PlanCalendar,
  VersionOnDay,
  WEEKDAYS,
  type CalendarDay,
  type ClientLevel,
  type GuideTexts,
  type LibraryExercise,
  type ProgramContent,
  type ProgramLanguage,
  type VersionNutrition,
  type VersionPublishDay,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type {
  ProgramPlanView,
  ProgramReadingView,
  PublishedPlanView,
  VersionNutritionView,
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
  nutritionByVersion: ReadonlyMap<number, VersionNutrition>;
  versionPublishDays: VersionPublishDay[];
};

type PublishedProgram = {
  plan: ProgramPlanView;
  reading: ProgramReadingView;
  versions: readonly { number: number; publishedAt: string | null }[];
  nutrition: readonly VersionNutritionView[];
};

function planCalendarOf(
  plan: PublishedPlanView,
  timeZone: string,
): PlanCalendar {
  return PlanCalendar.of(
    calendarDayOf(plan.dayOne, timeZone),
    plan.blocks.map((block) => block.weeks),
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
  { plan, reading, versions, nutrition }: PublishedProgram,
  timeZone: string,
): ProgramReading {
  return {
    ...planReadingOf({ plan, reading }, timeZone),
    plan,
    today: calendarDayOf(plan.now, timeZone),
    nutritionByVersion: new Map(
      nutrition.map((version) => [version.versionNumber, version.nutrition]),
    ),
    versionPublishDays: versions.flatMap(({ number, publishedAt }) =>
      publishedAt === null
        ? []
        : [{ number, publishDay: calendarDayOf(publishedAt, timeZone) }],
    ),
  };
}

/** The version in force on a day with its nutrition, or null when that version has none. */
export function nutritionOn(
  { nutritionByVersion, versionPublishDays }: ProgramReading,
  day: CalendarDay,
): VersionNutritionView | null {
  const versionNumber = VersionOnDay.of(versionPublishDays, day);
  if (versionNumber === null) return null;
  const nutrition = nutritionByVersion.get(versionNumber);

  return nutrition ? { versionNumber, nutrition } : null;
}

/** Whether the version she reads has nutrition; an older version's does not count. */
export function hasNutrition({
  plan,
  nutritionByVersion,
}: ProgramReading): boolean {
  return nutritionByVersion.has(plan.versionNumber);
}

export function isNotesOnly({ targets, mealWeek }: VersionNutrition): boolean {
  return (
    targets === null &&
    WEEKDAYS.every((weekday) => mealWeek[weekday].length === 0)
  );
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
