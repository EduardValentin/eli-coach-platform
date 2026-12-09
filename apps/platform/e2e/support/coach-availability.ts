import type pg from "pg";

const SAVE_AVAILABILITY = `
  insert into app.coach_availability (
    id, time_zone, weekdays, start_hour, end_hour, updated_at
  )
  values (1, $1, $2, $3, $4, $5)
  on conflict (id) do update set
    time_zone = excluded.time_zone,
    weekdays = excluded.weekdays,
    start_hour = excluded.start_hour,
    end_hour = excluded.end_hour,
    updated_at = excluded.updated_at
`;
const EVERY_DAY = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
const FIRST_OPEN_HOUR = 8;
const END_HOUR = 20;
const START_OF_DAY = 0;
const END_OF_DAY = 24;

const DAY_MS = 24 * 60 * 60 * 1000;
const NOON_UTC = 12;

export const COACH_TIME_ZONE = "Europe/Bucharest";

type CoachDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
};

function coachDatePartsOf(instant: Date): CoachDateParts {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23",
    month: "numeric",
    timeZone: COACH_TIME_ZONE,
    year: "numeric",
  }).formatToParts(instant);

  return Object.fromEntries(
    parts.map((part) => [part.type, Number(part.value)]),
  ) as CoachDateParts;
}

function isSameCoachDay(first: Date, second: Date): boolean {
  const a = coachDatePartsOf(first);
  const b = coachDatePartsOf(second);

  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function hoursEndedBy(instant: Date): {
  startHour: number;
  endHour: number;
} {
  return {
    startHour: START_OF_DAY,
    endHour: Math.max(coachDatePartsOf(instant).hour, 1),
  };
}

export function coachDayAfter(instant: Date, days: number): Date {
  const { year, month, day } = coachDatePartsOf(instant);

  return new Date(Date.UTC(year, month - 1, day + days, NOON_UTC));
}

export function closedCheckInDays(instant: Date): Date[] {
  const dayLater = new Date(instant.getTime() + DAY_MS);

  return isSameCoachDay(instant, dayLater)
    ? [instant]
    : [instant, coachDayAfter(instant, 1)];
}

export class CoachAvailability {
  constructor(private readonly pool: pg.Pool) {}

  async openEveryDay(): Promise<void> {
    await this.openEveryDayBetween(FIRST_OPEN_HOUR, END_HOUR);
  }

  async openAroundTheClock(): Promise<void> {
    await this.openEveryDayBetween(START_OF_DAY, END_OF_DAY);
  }

  async closeFromHourOf(instant: Date): Promise<void> {
    const { startHour, endHour } = hoursEndedBy(instant);

    await this.openEveryDayBetween(startHour, endHour);
  }

  private async openEveryDayBetween(
    startHour: number,
    endHour: number,
  ): Promise<void> {
    await this.pool.query(SAVE_AVAILABILITY, [
      COACH_TIME_ZONE,
      EVERY_DAY,
      startHour,
      endHour,
      new Date(),
    ]);
  }
}
