import type { ClientAllergens } from "./client-allergens-port";
import { MealFilling, type PlacedAlternative } from "./meal-filling";
import type { FoodAllergens } from "./nutrition-warnings";
import type { ProgramContent } from "./program-content";
import { RecipeSafety } from "./recipe-safety";

export type AllergenFacts = {
  clientAllergens: ClientAllergens;
  foodAllergens: FoodAllergens;
};

/** Which of the coach's alternatives a client may be shown. */
export class AlternativeOffer {
  /** Ids of the alternatives in this content that are safe for the client. */
  static offeredIn(
    content: ProgramContent,
    facts: AllergenFacts,
  ): ReadonlySet<string> {
    return new Set(
      AlternativeOffer.alternativesIn(content)
        .filter((alternative) => AlternativeOffer.isOffered(alternative, facts))
        .map(({ id }) => id),
    );
  }

  /** Food ids of every alternative's ingredients, each once. */
  static foodIdsIn(content: ProgramContent): string[] {
    const foodIds = AlternativeOffer.alternativesIn(content).flatMap(
      ({ ingredients }) => ingredients.map(({ foodId }) => foodId),
    );

    return [...new Set(foodIds)];
  }

  private static alternativesIn(content: ProgramContent): PlacedAlternative[] {
    return (content.nutrition?.mealPlan?.filledMeals ?? [])
      .flatMap(({ items }) => items)
      .flatMap((item) =>
        item.kind === "recipe" ? MealFilling.alternativesOf(item) : [],
      );
  }

  private static isOffered(
    { ingredients }: PlacedAlternative,
    { clientAllergens, foodAllergens }: AllergenFacts,
  ): boolean {
    const finding = RecipeSafety.of(
      clientAllergens,
      ingredients.map(({ foodId, name }) => ({
        name,
        allergens: foodAllergens[foodId] ?? null,
      })),
    );

    return RecipeSafety.isSafe(finding);
  }
}
