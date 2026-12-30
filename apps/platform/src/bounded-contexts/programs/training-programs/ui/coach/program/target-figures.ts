import { DailyTargetsCalculation } from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** What a field holds; no amount is an empty field, which clears the target. */
export type Figure = { amount: number | null };

const CALORIES_PATTERN = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;
const CALORIE_CHANGE_PATTERN = /^[+\-−]?(\d+|\d{1,3}(?:,\d{3})+)$/;
const PERCENT_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;
const SHARE_PATTERN = /^\d+$/;

export function parseCalories(text: string): Figure | null {
  const trimmed = text.trim();
  if (trimmed === "") return { amount: null };
  if (!CALORIES_PATTERN.test(trimmed)) return null;
  const kcal = Number(trimmed.replaceAll(",", ""));

  return DailyTargetsCalculation.allowsDailyCalories(kcal)
    ? { amount: kcal }
    : null;
}

/** An empty field changes nothing, so it reads as 0. */
export function parseCalorieChange(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  const digits = CALORIE_CHANGE_PATTERN.exec(trimmed)?.[1];
  if (digits === undefined) return null;
  const kcal = Number(digits.replaceAll(",", ""));

  return /^[-−]/.test(trimmed) ? 0 - kcal : kcal;
}

export function parseAdjustment(text: string): Figure | null {
  const trimmed = text.trim();
  if (trimmed === "") return { amount: null };
  if (!PERCENT_PATTERN.test(trimmed)) return null;

  return { amount: Number(trimmed.replace(",", ".")) };
}

export function parseShare(text: string): number | null {
  const trimmed = text.trim();
  if (!SHARE_PATTERN.test(trimmed)) return null;
  const share = Number(trimmed);

  return share <= 100 ? share : null;
}

export function formatCalories(kcal: number | null): string {
  return kcal === null ? "" : kcal.toLocaleString("en-US");
}

export function formatCalorieChange(kcal: number): string {
  return kcal > 0 ? `+${formatCalories(kcal)}` : formatCalories(kcal);
}

/** Below or Above says the side, so the number carries no sign. */
export function formatPercent(percent: number | null): string {
  return percent === null ? "" : String(Math.abs(percent));
}
