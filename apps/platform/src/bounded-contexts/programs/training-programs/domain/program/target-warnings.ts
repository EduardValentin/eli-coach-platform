import { CYCLE_PHASES, type CyclePhase } from "./cycle-phase-port";
import {
  CyclePhaseTargeting,
  type PhaseCalorieChanges,
} from "./cycle-phase-targets";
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
  | { code: "below-resting-rate"; kcal: number }
  | { code: "phases-below-resting-rate"; phases: CyclePhase[] };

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
  static of(
    client: WarnedClient,
    targets: DailyTargets,
    phasesInUse: PhaseCalorieChanges | null,
  ): TargetWarning[] {
    return [
      ...HEALTH_WARNINGS.filter(([flag]) => client.healthFlags[flag]).map(
        ([, code]): TargetWarning => ({ code }),
      ),
      ...TargetWarnings.ofAge(client.ageYears),
      ...TargetWarnings.ofCalories(targets, phasesInUse),
    ];
  }

  private static ofAge(ageYears: number): TargetWarning[] {
    return ageYears < ADULT_FROM_YEARS ? [{ code: "under-18" }] : [];
  }

  private static ofCalories(
    { dailyCalories, restingRateKcal }: DailyTargets,
    phasesInUse: PhaseCalorieChanges | null,
  ): TargetWarning[] {
    if (dailyCalories === null || restingRateKcal === null) {
      return [];
    }
    if (dailyCalories < restingRateKcal) {
      return [
        { code: "below-resting-rate", kcal: restingRateKcal - dailyCalories },
      ];
    }
    if (phasesInUse === null) {
      return [];
    }
    const phases = CYCLE_PHASES.filter((phase) => {
      const calories = CyclePhaseTargeting.caloriesWith(
        dailyCalories,
        phasesInUse[phase],
      );

      return calories !== null && calories < restingRateKcal;
    });

    return phases.length > 0
      ? [{ code: "phases-below-resting-rate", phases }]
      : [];
  }
}
