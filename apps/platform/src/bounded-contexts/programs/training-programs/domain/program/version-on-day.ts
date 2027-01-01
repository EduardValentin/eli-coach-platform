import { type CalendarDay } from "./calendar-day";

export type VersionPublishDay = { number: number; publishDay: CalendarDay };

/** A version is in force from the calendar day it was published on until the day before the next one was. */
export class VersionOnDay {
  /** Null only when no version is given. */
  static of(
    versions: readonly VersionPublishDay[],
    day: CalendarDay,
  ): number | null {
    const inForce = versions
      .filter((version) => version.publishDay.compareTo(day) <= 0)
      .sort(
        (one, other) =>
          one.publishDay.compareTo(other.publishDay) ||
          one.number - other.number,
      )
      .at(-1);
    if (inForce) {
      return inForce.number;
    }

    return versions.length > 0
      ? Math.min(...versions.map((version) => version.number))
      : null;
  }
}
