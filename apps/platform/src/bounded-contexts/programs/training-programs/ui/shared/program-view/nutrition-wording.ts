import {
  WEEKDAY_LABELS,
  type CyclePhase,
  type DayNutritionItem,
  type NutritionItem,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { WeekDay } from "./week-view";

export const CYCLE_PHASE_LABELS: Record<CyclePhase, string> = {
  menstrual: "Menstrual",
  follicular: "Follicular",
  ovulatory: "Ovulatory",
  luteal: "Luteal",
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

/** A recipe's time, with "Swapped" when she swapped to it, or a food's amount; null for a planned recipe without a time. */
export function itemDetail(
  item: NutritionItem | DayNutritionItem,
): string | null {
  if (item.kind === "food") return `${item.grams} g`;
  const parts = [
    ...(item.minutes > 0 ? [`${item.minutes} min`] : []),
    ...("swappedFrom" in item && item.swappedFrom ? ["Swapped"] : []),
  ];

  return parts.length > 0 ? parts.join(" · ") : null;
}

export function formatCalories(kcal: number | null): string {
  return kcal === null ? "" : kcal.toLocaleString("en-US");
}

export function gramsText(grams: number): string {
  return `${grams.toLocaleString("en-US")}g`;
}
