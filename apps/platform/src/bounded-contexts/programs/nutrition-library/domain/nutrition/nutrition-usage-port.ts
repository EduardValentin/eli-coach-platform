export type VersionNutritionUsage = {
  ownerAccountId: string;
  programId: string;
  versionNumber: number;
  foodIds: string[];
  recipeIds: string[];
};

export interface NutritionUsagePort {
  replaceVersionUsage(
    usage: Omit<VersionNutritionUsage, "ownerAccountId">,
  ): Promise<void>;
}
