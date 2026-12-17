import {
  CalendarDay,
  WEEKDAY_LABELS,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { instantToWallClock } from "~/shared/clock/wall-clock";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function calendarDayOf(instant: string, timeZone: string): CalendarDay {
  const { year, month, day } = instantToWallClock(new Date(instant), timeZone);

  return CalendarDay.of(year, month, day);
}

export function dayMonthText(day: CalendarDay): string {
  return `${day.parts().day} ${shortMonthText(day)}`;
}

export function shortMonthText(day: CalendarDay): string {
  return shortMonthName(day.parts().month);
}

export function longDayMonthText(day: CalendarDay): string {
  const { day: date, month } = day.parts();

  return `${date} ${MONTH_NAMES[month - 1]}`;
}

export function weekdayDayMonthText(day: CalendarDay): string {
  return `${WEEKDAY_LABELS[day.weekday()].slice(0, 3)} ${dayMonthText(day)}`;
}

export function dayRangeText(first: CalendarDay, last: CalendarDay): string {
  const start = first.parts();
  const end = last.parts();
  const sameMonth = start.year === end.year && start.month === end.month;

  return sameMonth
    ? `${start.day}–${dayMonthText(last)}`
    : `${dayMonthText(first)}–${dayMonthText(last)}`;
}

const NO_BREAK = "\u00a0";

function longDayMonthJoined(day: CalendarDay): string {
  const { day: date, month } = day.parts();

  return `${date}${NO_BREAK}${MONTH_NAMES[month - 1]}`;
}

/** Breaks, if at all, only after the dash, so no line starts with "–". */
export function longRangeText(first: CalendarDay, last: CalendarDay): string {
  const start = first.parts();
  const end = last.parts();
  if (start.year === end.year && start.month === end.month) {
    return `${start.day}–${longDayMonthJoined(last)}`;
  }

  return `${longDayMonthJoined(first)}${NO_BREAK}– ${longDayMonthJoined(last)}`;
}

export function spokenRangeText(first: CalendarDay, last: CalendarDay): string {
  return `${dayMonthText(first)} to ${dayMonthText(last)}`;
}

function shortMonthName(month: number): string {
  return MONTH_NAMES[month - 1].slice(0, 3);
}
