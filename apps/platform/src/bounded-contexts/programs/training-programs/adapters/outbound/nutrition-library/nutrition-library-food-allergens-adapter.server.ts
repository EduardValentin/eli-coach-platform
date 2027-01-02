import type {
  FoodAllergens,
  FoodAllergensPort,
  FoodAllergensQuestion,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  FoodAllergensDto,
  PlaceableNutritionFacade,
} from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";

export class NutritionLibraryFoodAllergensAdapter implements FoodAllergensPort {
  constructor(
    private readonly placeableNutritionFacade: Pick<
      PlaceableNutritionFacade,
      "allergensOfFoods" | "allergensOfFoodsByIds"
    >,
  ) {}

  async allergensOf(question: FoodAllergensQuestion): Promise<FoodAllergens> {
    return this.byFoodId(
      await this.placeableNutritionFacade.allergensOfFoods(question),
    );
  }

  async allergensOfPlaced(foodIds: readonly string[]): Promise<FoodAllergens> {
    return this.byFoodId(
      await this.placeableNutritionFacade.allergensOfFoodsByIds(foodIds),
    );
  }

  private byFoodId(foods: readonly FoodAllergensDto[]): FoodAllergens {
    return Object.fromEntries(
      foods.map(({ foodId, allergens }) => [foodId, allergens]),
    );
  }
}
