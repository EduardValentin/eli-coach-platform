import type { Nutrition } from "./program-content";

/** Measurement entries are never edited or deleted, so a weight and its date name one entry. */
export type DismissedWeight = { weightKg: number; recordedAt: string };

export type NewWeight = {
  weightKg: number;
  recordedAt: string;
  usedWeightKg: number;
};

type LatestWeight = {
  weightKg: number | null;
  weightRecordedAt: string | null;
};

export class WeightSuggestion {
  /** Targets saved without a weight or a height get none: they work themselves out once the fact is known. */
  static newWeightOf(
    nutrition: Nutrition | undefined,
    { weightKg, weightRecordedAt }: LatestWeight,
  ): NewWeight | null {
    const used = nutrition?.dailyTargets?.facts;

    if (
      used === undefined ||
      used.weightKg === null ||
      used.heightCm === null ||
      weightKg === null ||
      weightRecordedAt === null ||
      weightKg === used.weightKg
    ) {
      return null;
    }

    const dismissed = nutrition?.dismissedWeight;

    if (
      dismissed?.weightKg === weightKg &&
      dismissed.recordedAt === weightRecordedAt
    ) {
      return null;
    }

    return {
      weightKg,
      recordedAt: weightRecordedAt,
      usedWeightKg: used.weightKg,
    };
  }

  static dismissed(
    nutrition: Nutrition,
    { weightKg, recordedAt }: NewWeight,
  ): Nutrition {
    return { ...nutrition, dismissedWeight: { weightKg, recordedAt } };
  }

  static isWellFormed({ weightKg, recordedAt }: DismissedWeight): boolean {
    return weightKg > 0 && !Number.isNaN(Date.parse(recordedAt));
  }
}
