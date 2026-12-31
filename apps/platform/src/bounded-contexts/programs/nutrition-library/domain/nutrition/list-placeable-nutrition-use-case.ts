import type { Food } from "./food";
import type { TagFamily } from "./nutrition";
import type { NutritionTag } from "./nutrition-tags-port";
import type { Recipe } from "./recipe";
import type { RecipeIngredientSnapshot } from "./recipe-draft";
import type { RecipeLibraryReading } from "./recipe-library-reading";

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
  recipeLibraryReading: RecipeLibraryReading;
};

const MEAL_TIME: TagFamily = "meal-time";

export class ListPlaceableNutritionUseCase {
  constructor(private readonly options: ListPlaceableNutritionUseCaseOptions) {}

  async execute(ownerAccountId: string): Promise<ListPlaceableNutritionResult> {
    const { recipes, activeFoods, archivedFoods, tags } =
      await this.options.recipeLibraryReading.of(ownerAccountId);
    const foodsById = new Map(
      [...activeFoods, ...archivedFoods].map((food) => [food.id, food]),
    );

    return {
      foods: activeFoods,
      recipes: recipes.map((recipe) => this.entryOf(recipe, foodsById)),
      mealTimeTags: tags.filter(({ family }) => family === MEAL_TIME),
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
