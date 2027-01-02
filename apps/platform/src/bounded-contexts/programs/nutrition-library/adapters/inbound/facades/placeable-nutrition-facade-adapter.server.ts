import type {
  Food,
  ListPlaceableNutritionUseCase,
  NutritionOwnership,
  PlaceableRecipeEntry,
  ReadFoodAllergensByIdsUseCase,
  ReadFoodAllergensUseCase,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type {
  FoodAllergensDto,
  FoodAllergensQuestion,
  NutritionOwnershipQuestion,
  PlaceableFood,
  PlaceableNutrition,
  PlaceableNutritionFacade,
  PlaceableRecipe,
} from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type PlaceableNutritionFacadeAdapterOptions = {
  listPlaceableNutritionUseCase: ListPlaceableNutritionUseCase;
  nutritionOwnership: NutritionOwnership;
  readFoodAllergensUseCase: ReadFoodAllergensUseCase;
  readFoodAllergensByIdsUseCase: ReadFoodAllergensByIdsUseCase;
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

  async allergensOfFoods({
    coachAccountId,
    foodIds,
  }: FoodAllergensQuestion): Promise<FoodAllergensDto[]> {
    return this.options.unitOfWork(() =>
      this.options.readFoodAllergensUseCase.execute({
        ownerAccountId: coachAccountId,
        foodIds,
      }),
    );
  }

  async allergensOfFoodsByIds(
    foodIds: readonly string[],
  ): Promise<FoodAllergensDto[]> {
    return this.options.unitOfWork(() =>
      this.options.readFoodAllergensByIdsUseCase.execute(foodIds),
    );
  }

  async ownsAll({
    coachAccountId,
    ...named
  }: NutritionOwnershipQuestion): Promise<boolean> {
    return this.options.unitOfWork(() =>
      this.options.nutritionOwnership.ownsAll({
        ownerAccountId: coachAccountId,
        ...named,
      }),
    );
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
          allergens: snapshot.allergens && [...snapshot.allergens],
        };
      }),
    };
  }
}
