import type { AllergenFacts } from "./alternative-offer";
import type { ClientAllergensPort } from "./client-allergens-port";
import type { FoodAllergensPort } from "./food-allergens-port";
import type { Program } from "./program";

type AllergenFactsReadingOptions = {
  clientAllergensPort: ClientAllergensPort;
  foodAllergensPort: Pick<FoodAllergensPort, "allergensOfPlaced">;
};

/** What decides which alternatives a client is offered: her allergens, and what the foods of her versions' alternatives hold now. */
export class AllergenFactsReading {
  constructor(private readonly options: AllergenFactsReadingOptions) {}

  /** Foods are asked about only for a client with recorded allergens: nobody else is refused an alternative. */
  async of(program: Program): Promise<AllergenFacts> {
    const { clientAllergensPort, foodAllergensPort } = this.options;
    const clientAllergens = await clientAllergensPort.allergensOf(
      program.clientId,
    );
    const foodIds =
      clientAllergens.status === "recorded" ? program.alternativeFoodIds() : [];

    return {
      clientAllergens,
      foodAllergens:
        foodIds.length > 0
          ? await foodAllergensPort.allergensOfPlaced(foodIds)
          : {},
    };
  }
}
