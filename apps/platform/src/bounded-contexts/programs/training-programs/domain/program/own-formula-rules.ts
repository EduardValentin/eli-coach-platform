export const MAX_OWN_FORMULA_NAME_LENGTH = 80;
export const OWN_FORMULA_NUMBER_LIMIT = 10_000;

export const OWN_FORMULA_NUMBER_KEYS = [
  "weightMultiplier",
  "heightMultiplier",
  "ageMultiplier",
  "constant",
] as const;

export type OwnFormulaNumbers = {
  weightMultiplier: number;
  heightMultiplier: number;
  ageMultiplier: number;
  constant: number;
};

export type OwnFormulaNumberProblem = "out-of-range" | "too-precise";

const FLOATING_POINT_TOLERANCE = Number.EPSILON * 100;

export class OwnFormulaRules {
  static numberProblemOf(value: number): OwnFormulaNumberProblem | undefined {
    const isInRange = Math.abs(value) <= OWN_FORMULA_NUMBER_LIMIT;
    if (!isInRange) return "out-of-range";

    const atTwoDecimals = Math.round(value * 100) / 100;

    return Math.abs(atTwoDecimals - value) > FLOATING_POINT_TOLERANCE
      ? "too-precise"
      : undefined;
  }

  static nameProblemOf(
    trimmedName: string,
  ): "missing" | "too-long" | undefined {
    if (trimmedName === "") return "missing";
    if (trimmedName.length > MAX_OWN_FORMULA_NAME_LENGTH) return "too-long";

    return undefined;
  }
}
