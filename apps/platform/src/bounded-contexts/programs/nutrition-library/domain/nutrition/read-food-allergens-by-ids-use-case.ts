import type { FoodLibraryPort } from "./food-library-port";
import type { Allergen } from "./nutrition";

type FoodAllergensReading = {
  foodId: string;
  allergens: Allergen[] | null;
};

type ReadFoodAllergensByIdsUseCaseOptions = {
  foodLibraryPort: Pick<FoodLibraryPort, "listByIds">;
};

export class ReadFoodAllergensByIdsUseCase {
  constructor(private readonly options: ReadFoodAllergensByIdsUseCaseOptions) {}

  async execute(foodIds: readonly string[]): Promise<FoodAllergensReading[]> {
    const foods = await this.options.foodLibraryPort.listByIds(foodIds);

    return foods.map((food) => {
      const { id, allergens } = food.toSnapshot();

      return { foodId: id, allergens };
    });
  }
}
