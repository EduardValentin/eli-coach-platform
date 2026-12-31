import type {
  NutritionUsagePort,
  VersionNutritionUsage,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { NutritionUsageFacade } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-usage-facade";

export class NutritionLibraryNutritionUsageAdapter implements NutritionUsagePort {
  constructor(private readonly nutritionUsageFacade: NutritionUsageFacade) {}

  async recordVersionUsage(usage: VersionNutritionUsage): Promise<void> {
    const { status } = await this.nutritionUsageFacade.recordVersionUsage({
      ...usage,
      foodIds: [...usage.foodIds],
      recipeIds: [...usage.recipeIds],
    });

    // The program checked every item against her library before writing, so
    // only a concurrent delete lands here; failing rolls the write back.
    if (status !== "recorded") {
      throw new Error(
        `The library refused program ${usage.programId} version ${usage.versionNumber}'s foods and recipes: ${status}.`,
      );
    }
  }
}
