import { CalendarDay } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { instantToWallClock } from "~/shared/clock/wall-clock";

type DateWording = DocumentWording["dates"];

const ENGLISH_DATES = ENGLISH_DOCUMENT_WORDING.dates;

export function calendarDayOf(instant: string, timeZone: string): CalendarDay {
  const { year, month, day } = instantToWallClock(new Date(instant), timeZone);

  return CalendarDay.of(year, month, day);
}

export function dayMonthText(
  day: CalendarDay,
  dates: DateWording = ENGLISH_DATES,
): string {
  return `${day.parts().day} ${shortMonthText(day, dates)}`;
}

export function shortMonthText(
  day: CalendarDay,
  dates: DateWording = ENGLISH_DATES,
): string {
  return dates.shortMonths[day.parts().month - 1];
}

export function longDayMonthText(
  day: CalendarDay,
  dates: DateWording = ENGLISH_DATES,
): string {
  const { day: date, month } = day.parts();

  return `${date} ${dates.months[month - 1]}`;
}

export function dayRangeText(
  first: CalendarDay,
  last: CalendarDay,
  dates: DateWording = ENGLISH_DATES,
): string {
  const start = first.parts();
  const end = last.parts();
  const sameMonth = start.year === end.year && start.month === end.month;

  return sameMonth
    ? `${start.day}–${dayMonthText(last, dates)}`
    : `${dayMonthText(first, dates)}–${dayMonthText(last, dates)}`;
}

const NO_BREAK = "\u00a0";

function longDayMonthJoined(day: CalendarDay, dates: DateWording): string {
  const { day: date, month } = day.parts();

  return `${date}${NO_BREAK}${dates.months[month - 1]}`;
}

/** Breaks, if at all, only after the dash, so no line starts with "–". */
export function longRangeText(
  first: CalendarDay,
  last: CalendarDay,
  dates: DateWording = ENGLISH_DATES,
): string {
  const start = first.parts();
  const end = last.parts();
  if (start.year === end.year && start.month === end.month) {
    return `${start.day}–${longDayMonthJoined(last, dates)}`;
  }

  return `${longDayMonthJoined(first, dates)}${NO_BREAK}– ${longDayMonthJoined(last, dates)}`;
}

function datedDayJoined(day: CalendarDay): string {
  return [day.parts().day, shortMonthText(day), day.parts().year].join(
    NO_BREAK,
  );
}

/** A range with its year, breaking only after the dash like `longRangeText`. */
export function datedRangeText(first: CalendarDay, last: CalendarDay): string {
  const start = first.parts();
  const end = last.parts();
  if (start.year !== end.year) {
    return `${datedDayJoined(first)}${NO_BREAK}– ${datedDayJoined(last)}`;
  }
  if (start.month !== end.month) {
    return `${start.day}${NO_BREAK}${shortMonthText(first)}${NO_BREAK}– ${datedDayJoined(last)}`;
  }

  return `${start.day}–${datedDayJoined(last)}`;
}

export function spokenRangeText(
  first: CalendarDay,
  last: CalendarDay,
  dates: DateWording = ENGLISH_DATES,
): string {
  return dates.spokenRange(
    dayMonthText(first, dates),
    dayMonthText(last, dates),
  );
}
