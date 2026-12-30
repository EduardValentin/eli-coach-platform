import { type Weekday } from "./vocabulary";

const MS_PER_DAY = 86_400_000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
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
    const built = CalendarDay.onCalendar(year, month, day);
    if (!built) {
      throw new RangeError(`${year}-${month}-${day} is not a calendar day`);
    }

    return built;
  }

  static fromIso(text: string): CalendarDay | null {
    const match = ISO_DAY.exec(text);
    if (!match) {
      return null;
    }
    const [, year, month, day] = match.map(Number);

    return CalendarDay.onCalendar(year, month, day);
  }

  private static onCalendar(
    year: number,
    month: number,
    day: number,
  ): CalendarDay | null {
    const built = new CalendarDay(Date.UTC(year, month - 1, day));
    const parts = built.parts();
    const exists =
      parts.year === year && parts.month === month && parts.day === day;

    return exists ? built : null;
  }

  toIso(): string {
    return new Date(this.epochMs).toISOString().slice(0, 10);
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
