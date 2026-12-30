import type { Food } from "./food";
import type { FoodLibraryPort } from "./food-library-port";
import type { TagFamily } from "./nutrition";
import type { NutritionTag, NutritionTagsPort } from "./nutrition-tags-port";
import type { Recipe } from "./recipe";
import type { RecipeIngredientSnapshot } from "./recipe-draft";
import type { RecipeLibraryPort } from "./recipe-library-port";

type PlaceableIngredient = Omit<RecipeIngredientSnapshot, "foodId"> & {
  food: Food;
};

export type PlaceableRecipeEntry = {
  recipe: Recipe;
  ingredients: PlaceableIngredient[];
};

export type ListPlaceableNutritionResult = {
  foods: Food[];
  recipes: PlaceableRecipeEntry[];
  mealTimeTags: NutritionTag[];
};

type ListPlaceableNutritionUseCaseOptions = {
  recipeLibraryPort: Pick<RecipeLibraryPort, "list">;
  foodLibraryPort: Pick<FoodLibraryPort, "list" | "referenced">;
  nutritionTagsPort: Pick<NutritionTagsPort, "list">;
};

const MEAL_TIME: TagFamily = "meal-time";

export class ListPlaceableNutritionUseCase {
  constructor(private readonly options: ListPlaceableNutritionUseCaseOptions) {}

  async execute(ownerAccountId: string): Promise<ListPlaceableNutritionResult> {
    const { recipeLibraryPort, foodLibraryPort, nutritionTagsPort } =
      this.options;
    const [recipes, activeFoods, vocabulary] = await Promise.all([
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
    const foodsById = new Map(
      [...activeFoods, ...archivedFoods].map((food) => [food.id, food]),
    );

    return {
      foods: activeFoods,
      recipes: recipes.map((recipe) => this.entryOf(recipe, foodsById)),
      mealTimeTags: vocabulary.filter(({ family }) => family === MEAL_TIME),
    };
  }

  private entryOf(
    recipe: Recipe,
    foodsById: ReadonlyMap<string, Food>,
  ): PlaceableRecipeEntry {
    return {
      recipe,
      ingredients: recipe
        .toSnapshot()
        .ingredients.flatMap(({ foodId, ...placed }) => {
          const food = foodsById.get(foodId);

          return food ? [{ ...placed, food }] : [];
        }),
    };
  }
}
