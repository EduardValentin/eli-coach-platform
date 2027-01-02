import type {
  FoodAllergens,
  FoodAllergensPort,
  FoodAllergensQuestion,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { PlaceableNutritionFacade } from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";

export class NutritionLibraryFoodAllergensAdapter implements FoodAllergensPort {
  constructor(
    private readonly placeableNutritionFacade: Pick<
      PlaceableNutritionFacade,
      "allergensOfFoods"
    >,
  ) {}

  async allergensOf(question: FoodAllergensQuestion): Promise<FoodAllergens> {
    const foods =
      await this.placeableNutritionFacade.allergensOfFoods(question);

    return Object.fromEntries(
      foods.map(({ foodId, allergens }) => [foodId, allergens]),
    );
  }
}
