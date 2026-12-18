const MS_PER_DAY = 86_400_000;

export class CalendarDay {
  private constructor(private readonly epochMs: number) {}

  static of(year: number, month: number, day: number): CalendarDay {
    const built = new CalendarDay(Date.UTC(year, month - 1, day));
    if (built.toIsoDate() !== isoDateOf(year, month, day)) {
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

  toIsoDate(): string {
    const date = new Date(this.epochMs);

    return isoDateOf(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
    );
  }
}

function isoDateOf(year: number, month: number, day: number): string {
  const pad = (value: number, width: number) =>
    String(value).padStart(width, "0");

  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}
