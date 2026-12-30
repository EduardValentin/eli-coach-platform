import type { FoodLibraryPort } from "./food-library-port";
import type {
  NutritionUsagePort,
  VersionNutritionUsage,
} from "./nutrition-usage-port";
import type { RecipeLibraryPort } from "./recipe-library-port";

export type RecordNutritionUsageResult = {
  status: "recorded" | "unknown-item";
};

type RecordNutritionUsageUseCaseOptions = {
  foodLibraryPort: Pick<FoodLibraryPort, "ownedIdsAmong">;
  recipeLibraryPort: Pick<RecipeLibraryPort, "ownedIdsAmong">;
  nutritionUsagePort: NutritionUsagePort;
};

export class RecordNutritionUsageUseCase {
  constructor(private readonly options: RecordNutritionUsageUseCaseOptions) {}

  async execute({
    ownerAccountId,
    ...usage
  }: VersionNutritionUsage): Promise<RecordNutritionUsageResult> {
    const { foodLibraryPort, recipeLibraryPort, nutritionUsagePort } =
      this.options;
    const foodIds = [...new Set(usage.foodIds)];
    const recipeIds = [...new Set(usage.recipeIds)];
    const ownedFoodIds = await foodLibraryPort.ownedIdsAmong(
      ownerAccountId,
      foodIds,
    );
    const ownedRecipeIds = await recipeLibraryPort.ownedIdsAmong(
      ownerAccountId,
      recipeIds,
    );

    if (
      ownedFoodIds.length < foodIds.length ||
      ownedRecipeIds.length < recipeIds.length
    ) {
      return { status: "unknown-item" };
    }

    await nutritionUsagePort.replaceVersionUsage({
      ...usage,
      foodIds,
      recipeIds,
    });

    return { status: "recorded" };
  }
}
