import {
  CalendarDay,
  type ZonedDaysPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { instantToWallClock } from "~/shared/clock/wall-clock";

export class WallClockZonedDaysAdapter implements ZonedDaysPort {
  dayOf(instant: Date, timeZone: string): CalendarDay | null {
    try {
      const { year, month, day } = instantToWallClock(instant, timeZone);

      return CalendarDay.of(year, month, day);
    } catch (error) {
      if (error instanceof RangeError) {
        return null;
      }

      throw error;
    }
  }
}
