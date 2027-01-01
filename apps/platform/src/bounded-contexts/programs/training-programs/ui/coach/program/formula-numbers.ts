import type { OwnFormulaNumbers } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

/** A comma before exactly three digits could part thousands, so it is not read as a decimal mark. */
const NUMBER_PATTERN = /^[-−]?\d+(?:\.\d+|,(?!\d{3}$)\d+)?$/;

/** null when the text is not a number; "." or "," as the decimal mark; "-" or "−" as the sign. */
export function parseFormulaNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!NUMBER_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed.replace("−", "-").replace(",", "."));

  return value === 0 ? 0 : value;
}

export function formatFormulaNumber(value: number): string {
  return String(value);
}

function followingTerm(value: number): string {
  const sign = value < 0 ? "−" : "+";

  return `${sign} ${formatFormulaNumber(Math.abs(value))}`;
}

export function formulaInWords({
  weightMultiplier,
  heightMultiplier,
  ageMultiplier,
  constant,
}: OwnFormulaNumbers): string {
  return [
    `${formatFormulaNumber(weightMultiplier)} × weight`,
    `${followingTerm(heightMultiplier)} × height`,
    `${followingTerm(ageMultiplier)} × age`,
    followingTerm(constant),
  ].join(" ");
}

export function isRefusedRestingRate(kcal: number | null): kcal is number {
  return kcal !== null && kcal <= 0;
}

export function refusedRestingRateReason(
  kcal: number,
  clientName: string,
): string {
  return `This formula gives ${formatCalories(kcal)} kcal for ${clientName}. A resting rate must be above zero.`;
}
