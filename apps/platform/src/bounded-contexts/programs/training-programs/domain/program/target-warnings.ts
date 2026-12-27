import type { DailyTargets } from "./daily-targets";

export type HealthFlags = {
  chronicCondition: boolean;
  chronicMedication: boolean;
  pregnant: boolean;
  postpartum: boolean;
  breastfeeding: boolean;
};

type HealthWarningCode =
  | "chronic-condition"
  | "chronic-medication"
  | "pregnant"
  | "postpartum"
  | "breastfeeding";

export type TargetWarning =
  | { code: HealthWarningCode | "under-18" }
  | { code: "below-resting-rate"; kcal: number };

type WarnedClient = { healthFlags: HealthFlags; ageYears: number };

const HEALTH_WARNINGS: readonly [keyof HealthFlags, HealthWarningCode][] = [
  ["chronicCondition", "chronic-condition"],
  ["chronicMedication", "chronic-medication"],
  ["pregnant", "pregnant"],
  ["postpartum", "postpartum"],
  ["breastfeeding", "breastfeeding"],
];
const ADULT_FROM_YEARS = 18;

export class TargetWarnings {
  /** Her health reasons first, then her age, then the calories. */
  static of(client: WarnedClient, targets: DailyTargets): TargetWarning[] {
    return [
      ...HEALTH_WARNINGS.filter(([flag]) => client.healthFlags[flag]).map(
        ([, code]): TargetWarning => ({ code }),
      ),
      ...TargetWarnings.ofAge(client.ageYears),
      ...TargetWarnings.ofCalories(targets),
    ];
  }

  private static ofAge(ageYears: number): TargetWarning[] {
    return ageYears < ADULT_FROM_YEARS ? [{ code: "under-18" }] : [];
  }

  private static ofCalories({
    dailyCalories,
    restingRateKcal,
  }: DailyTargets): TargetWarning[] {
    if (
      dailyCalories === null ||
      restingRateKcal === null ||
      dailyCalories >= restingRateKcal
    ) {
      return [];
    }

    return [
      { code: "below-resting-rate", kcal: restingRateKcal - dailyCalories },
    ];
  }
}
