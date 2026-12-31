export type VersionNutritionUsage = {
  coachAccountId: string;
  programId: string;
  versionNumber: number;
  foodIds: readonly string[];
  recipeIds: readonly string[];
};

export interface NutritionUsagePort {
  recordVersionUsage(usage: VersionNutritionUsage): Promise<void>;
}
