export type VersionNutritionUsage = {
  coachAccountId: string;
  programId: string;
  versionNumber: number;
  foodIds: string[];
  recipeIds: string[];
};

export type VersionNutritionUsageRecording =
  { status: "recorded" } | { status: "unknown-item" };

export interface NutritionUsageFacade {
  recordVersionUsage(
    usage: VersionNutritionUsage,
  ): Promise<VersionNutritionUsageRecording>;
}
