import { type Weekday } from "./vocabulary";

const MS_PER_DAY = 86_400_000;
const WEEKDAY_BY_UTC_DAY: readonly Weekday[] = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
];

export class CalendarDay {
  private constructor(private readonly epochMs: number) {}

  static of(year: number, month: number, day: number): CalendarDay {
    const epochMs = Date.UTC(year, month - 1, day);
    const built = new CalendarDay(epochMs);
    const parts = built.parts();
    if (parts.year !== year || parts.month !== month || parts.day !== day) {
      throw new RangeError(`${year}-${month}-${day} is not a calendar day`);
    }

    return built;
  }

  addDays(count: number): CalendarDay {
    return new CalendarDay(this.epochMs + count * MS_PER_DAY);
  }

  daysUntil(other: CalendarDay): number {
    return Math.round((other.epochMs - this.epochMs) / MS_PER_DAY);
  }

  weekday(): Weekday {
    return WEEKDAY_BY_UTC_DAY[new Date(this.epochMs).getUTCDay()];
  }

  compareTo(other: CalendarDay): number {
    return Math.sign(this.epochMs - other.epochMs);
  }

  parts(): { year: number; month: number; day: number } {
    const date = new Date(this.epochMs);

    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
  }
}
