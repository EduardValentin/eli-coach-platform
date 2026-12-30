import type { Food } from "./food";
import type { FoodLibraryPort } from "./food-library-port";
import type { NutritionTag, NutritionTagsPort } from "./nutrition-tags-port";
import type { Recipe } from "./recipe";
import type { RecipeLibraryPort } from "./recipe-library-port";

export type RecipeLibraryContents = {
  recipes: Recipe[];
  activeFoods: Food[];
  archivedFoods: Food[];
  tags: NutritionTag[];
};

type RecipeLibraryReadingOptions = {
  recipeLibraryPort: Pick<RecipeLibraryPort, "list">;
  foodLibraryPort: Pick<FoodLibraryPort, "list" | "referenced">;
  nutritionTagsPort: Pick<NutritionTagsPort, "list">;
};

export class RecipeLibraryReading {
  constructor(private readonly options: RecipeLibraryReadingOptions) {}

  async of(ownerAccountId: string): Promise<RecipeLibraryContents> {
    const { recipeLibraryPort, foodLibraryPort, nutritionTagsPort } =
      this.options;
    const [recipes, activeFoods, tags] = await Promise.all([
      recipeLibraryPort.list(ownerAccountId),
      foodLibraryPort.list(ownerAccountId),
      nutritionTagsPort.list(),
    ]);
    const activeFoodIds = new Set(activeFoods.map(({ id }) => id));
    const archivedFoodIds = [
      ...new Set(recipes.flatMap((recipe) => recipe.ingredientFoodIds)),
    ].filter((foodId) => !activeFoodIds.has(foodId));
    const archivedFoods =
      archivedFoodIds.length === 0
        ? []
        : await foodLibraryPort.referenced({
            ownerAccountId,
            foodIds: archivedFoodIds,
          });

    return { recipes, activeFoods, archivedFoods, tags };
  }
}
