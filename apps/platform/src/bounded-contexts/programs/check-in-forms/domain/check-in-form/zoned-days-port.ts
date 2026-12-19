import type { CalendarDay } from "./calendar-day";

export interface ZonedDaysPort {
  dayOf(instant: Date, timeZone: string): CalendarDay | null;
}
