import type { FoodLibraryPort, FoodsReference } from "./food-library-port";
import type { Allergen } from "./nutrition";

type FoodAllergensReading = {
  foodId: string;
  allergens: Allergen[] | null;
};

type ReadFoodAllergensUseCaseOptions = {
  foodLibraryPort: Pick<FoodLibraryPort, "referenced">;
};

export class ReadFoodAllergensUseCase {
  constructor(private readonly options: ReadFoodAllergensUseCaseOptions) {}

  async execute(reference: FoodsReference): Promise<FoodAllergensReading[]> {
    const foods = await this.options.foodLibraryPort.referenced(reference);

    return foods.map((food) => {
      const { id, allergens } = food.toSnapshot();

      return { foodId: id, allergens };
    });
  }
}
