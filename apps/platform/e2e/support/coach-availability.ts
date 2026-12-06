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

export const COACH_TIME_ZONE = "Europe/Bucharest";

export class CoachAvailability {
  constructor(private readonly pool: pg.Pool) {}

  async openEveryDay(): Promise<void> {
    await this.openEveryDayBetween(FIRST_OPEN_HOUR, END_HOUR);
  }

  async openAroundTheClock(): Promise<void> {
    await this.openEveryDayBetween(START_OF_DAY, END_OF_DAY);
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
