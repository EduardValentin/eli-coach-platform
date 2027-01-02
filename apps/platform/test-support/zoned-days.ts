import { CalendarDay } from "~/bounded-contexts/programs/training-programs/public/program-editing";

const MS_PER_HOUR = 3_600_000;

const HOURS_AHEAD_OF_UTC: Record<string, number> = {
  UTC: 0,
  "Pacific/Auckland": 13,
};

/** Calendar days in UTC and in Auckland's summer time; no day in any other zone. */
export const zonedDaysPort = {
  dayOf(instant: Date, timeZone: string): CalendarDay | null {
    if (!(timeZone in HOURS_AHEAD_OF_UTC)) {
      return null;
    }
    const shifted = new Date(
      instant.getTime() + HOURS_AHEAD_OF_UTC[timeZone] * MS_PER_HOUR,
    );

    return CalendarDay.fromIso(shifted.toISOString().slice(0, 10));
  },
};
