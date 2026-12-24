import { CalendarDay } from "./calendar-day";

export function utcDayOf(instant: Date): CalendarDay {
  return CalendarDay.of(
    instant.getUTCFullYear(),
    instant.getUTCMonth() + 1,
    instant.getUTCDate(),
  );
}
