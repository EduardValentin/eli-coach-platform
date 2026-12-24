import { daysAfter } from "./paid-clients";

const MIDDAY_UTC_HOUR = 12;
const MONDAY = 1;
const DAYS_PER_WEEK = 7;
const SHORT_MONTH_LENGTH = 3;
// The fixed form days fell on her preferred weekday, the seeded client's
// Monday, at least 14 days after her plan's day 1.
const OLD_FIRST_FORM_DAY_AFTER_DAYS = 14;

/** Midday UTC is the same calendar day in every zone a runner may use. */
export function nextMiddayUtcFrom(instant: Date): Date {
  const midday = new Date(instant);
  midday.setUTCHours(MIDDAY_UTC_HOUR, 0, 0, 0);
  if (midday < instant) midday.setUTCDate(midday.getUTCDate() + 1);

  return midday;
}

/** The Monday the removed rule made her first check-in form day, for a plan published at `publishedAt`, a midday UTC. */
export function oldFirstFormMondayOf(publishedAt: Date): Date {
  const earliest = daysAfter(publishedAt, OLD_FIRST_FORM_DAY_AFTER_DAYS);

  return daysAfter(
    earliest,
    (MONDAY - earliest.getUTCDay() + DAYS_PER_WEEK) % DAYS_PER_WEEK,
  );
}

function partsOf(instant: Date): {
  weekday: string;
  day: string;
  month: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? "";

  return { weekday: part("weekday"), day: part("day"), month: part("month") };
}

/** As a day tab names it, such as "Monday 21 December". */
export function weekdayDayMonthOf(instant: Date): string {
  const { weekday, day, month } = partsOf(instant);

  return `${weekday} ${day} ${month}`;
}

/** As a due day is named, such as "21 December". */
export function dayMonthOf(instant: Date): string {
  const { day, month } = partsOf(instant);

  return `${day} ${month}`;
}

/** As the plan overview's week names it, such as "21 Dec". */
export function shortDayMonthOf(instant: Date): string {
  const { day, month } = partsOf(instant);

  return `${day} ${month.slice(0, SHORT_MONTH_LENGTH)}`;
}
