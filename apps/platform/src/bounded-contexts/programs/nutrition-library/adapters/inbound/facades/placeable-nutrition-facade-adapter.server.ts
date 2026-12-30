import type {
  Food,
  FoodLibraryPort,
  ListPlaceableNutritionUseCase,
  PlaceableRecipeEntry,
  RecipeLibraryPort,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type {
  NutritionOwnershipQuestion,
  PlaceableFood,
  PlaceableNutrition,
  PlaceableNutritionFacade,
  PlaceableRecipe,
} from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";
import { z } from "zod";

const idSchema = z.guid();

type PlaceableNutritionFacadeAdapterOptions = {
  listPlaceableNutritionUseCase: ListPlaceableNutritionUseCase;
  foodLibraryPort: Pick<FoodLibraryPort, "ownedIdsAmong">;
  recipeLibraryPort: Pick<RecipeLibraryPort, "ownedIdsAmong">;
  unitOfWork: UnitOfWork;
};

export class PlaceableNutritionFacadeAdapter implements PlaceableNutritionFacade {
  constructor(
    private readonly options: PlaceableNutritionFacadeAdapterOptions,
  ) {}

  async listPlaceable(coachAccountId: string): Promise<PlaceableNutrition> {
    const { foods, recipes, mealTimeTags } = await this.options.unitOfWork(() =>
      this.options.listPlaceableNutritionUseCase.execute(coachAccountId),
    );

    return {
      foods: foods.map((food) => this.foodOf(food)),
      recipes: recipes.map((entry) => this.recipeOf(entry)),
      mealTimeTags: mealTimeTags.map(({ id, label }) => ({ id, label })),
    };
  }

  async ownsAll(question: NutritionOwnershipQuestion): Promise<boolean> {
    const { foodLibraryPort, recipeLibraryPort, unitOfWork } = this.options;
    const { coachAccountId } = question;
    const foodIds = [...new Set(question.foodIds)];
    const recipeIds = [...new Set(question.recipeIds)];

    // The libraries key their rows by uuid and fail when asked for anything else.
    if (![...foodIds, ...recipeIds].every((id) => this.isId(id))) {
      return false;
    }

    return unitOfWork(async () => {
      const ownedFoodIds = await foodLibraryPort.ownedIdsAmong(
        coachAccountId,
        foodIds,
      );
      const ownedRecipeIds = await recipeLibraryPort.ownedIdsAmong(
        coachAccountId,
        recipeIds,
      );

      return (
        ownedFoodIds.length === foodIds.length &&
        ownedRecipeIds.length === recipeIds.length
      );
    });
  }

  private isId(value: string): boolean {
    return idSchema.safeParse(value).success;
  }

  private foodOf(food: Food): PlaceableFood {
    const {
      id,
      name,
      category,
      icon,
      kcal,
      protein,
      carb,
      fat,
      defaultPortionGrams,
    } = food.toSnapshot();

    return {
      foodId: id,
      name,
      category,
      icon,
      kcal,
      protein,
      carb,
      fat,
      defaultPortionGrams,
    };
  }

  private recipeOf({
    recipe,
    ingredients,
  }: PlaceableRecipeEntry): PlaceableRecipe {
    const {
      id,
      name,
      icon,
      prepMinutes,
      cookMinutes,
      instructions,
      mealRoleIds,
      tagIds,
    } = recipe.toSnapshot();

    return {
      recipeId: id,
      name,
      icon,
      prepMinutes,
      cookMinutes,
      instructions,
      tagIds: [...mealRoleIds, ...tagIds],
      ingredients: ingredients.map(({ food, grams, method }) => {
        const snapshot = food.toSnapshot();

        return {
          foodId: snapshot.id,
          name: snapshot.name,
          grams,
          method,
          kcal: snapshot.kcal,
          protein: snapshot.protein,
          carb: snapshot.carb,
          fat: snapshot.fat,
        };
      }),
    };
  }
}
