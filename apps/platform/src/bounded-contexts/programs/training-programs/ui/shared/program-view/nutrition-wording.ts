import {
  WEEKDAY_LABELS,
  type CyclePhase,
  type NutritionItem,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { WeekDay } from "./week-view";

export const CYCLE_PHASE_LABELS: Record<CyclePhase, string> = {
  menstrual: "Menstrual",
  follicular: "Follicular",
  ovulatory: "Ovulatory",
  luteal: "Luteal",
};

export const CYCLE_PHASE_FILL_CLASS: Record<CyclePhase, string> = {
  menstrual: "bg-cycle-menstrual",
  follicular: "bg-cycle-follicular",
  ovulatory: "bg-cycle-ovulatory",
  luteal: "bg-cycle-luteal",
};

function dayName({ weekday, isToday }: WeekDay): string {
  return isToday ? "Today" : WEEKDAY_LABELS[weekday];
}

export function targetsHeading(day: WeekDay): string {
  return `${dayName(day)}'s targets`;
}

export function mealsHeading(day: WeekDay): string {
  return `${dayName(day)}'s meals`;
}

/** A recipe's time or a food's amount; null for a recipe without a time. */
export function itemDetail(item: NutritionItem): string | null {
  if (item.kind === "food") return `${item.grams} g`;

  return item.minutes > 0 ? `${item.minutes} min` : null;
}

export function formatCalories(kcal: number | null): string {
  return kcal === null ? "" : kcal.toLocaleString("en-US");
}

export function gramsText(grams: number): string {
  return `${grams.toLocaleString("en-US")}g`;
}
