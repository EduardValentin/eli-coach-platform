import type { FoodLibraryPort } from "./food-library-port";
import type { RecipeLibraryPort } from "./recipe-library-port";

export type NutritionOwnershipQuestion = {
  ownerAccountId: string;
  foodIds: readonly string[];
  recipeIds: readonly string[];
};

type NutritionOwnershipOptions = {
  foodLibraryPort: Pick<FoodLibraryPort, "ownedIdsAmong">;
  recipeLibraryPort: Pick<RecipeLibraryPort, "ownedIdsAmong">;
};

const STORED_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class NutritionOwnership {
  constructor(private readonly options: NutritionOwnershipOptions) {}

  async ownsAll({
    ownerAccountId,
    foodIds,
    recipeIds,
  }: NutritionOwnershipQuestion): Promise<boolean> {
    const { foodLibraryPort, recipeLibraryPort } = this.options;

    // The libraries key their rows by uuid and fail when asked for anything else.
    if (![...foodIds, ...recipeIds].every((id) => STORED_ID.test(id))) {
      return false;
    }

    const ownedFoodIds = new Set(
      await foodLibraryPort.ownedIdsAmong(ownerAccountId, foodIds),
    );
    const ownedRecipeIds = new Set(
      await recipeLibraryPort.ownedIdsAmong(ownerAccountId, recipeIds),
    );

    return (
      foodIds.every((foodId) => ownedFoodIds.has(foodId)) &&
      recipeIds.every((recipeId) => ownedRecipeIds.has(recipeId))
    );
  }
}
