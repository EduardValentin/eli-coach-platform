import type { Meal } from "./meal-filling";

export const LONGEST_MEAL_NAME = 40;

const MINUTES_IN_HOUR = 60;
const QUARTER_HOUR = 15;
const QUARTER_HOURS_IN_DAY = 96;

export function timeAt(minutes: number): string {
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(minutes / MINUTES_IN_HOUR);

  return `${twoDigits(hours)}:${twoDigits(minutes % MINUTES_IN_HOUR)}`;
}

export const MEAL_TIMES: readonly string[] = Array.from(
  { length: QUARTER_HOURS_IN_DAY },
  (_, quarter) => timeAt(quarter * QUARTER_HOUR),
);

export function minutesOf(time: string): number {
  return MEAL_TIMES.indexOf(time) * QUARTER_HOUR;
}

export function isMealWellFormed({ id, name, time }: Meal): boolean {
  return (
    id !== "" &&
    name !== "" &&
    name === name.trim() &&
    name.length <= LONGEST_MEAL_NAME &&
    MEAL_TIMES.includes(time)
  );
}
