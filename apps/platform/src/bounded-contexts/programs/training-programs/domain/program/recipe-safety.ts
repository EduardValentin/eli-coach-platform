import type { ClientAllergens } from "./client-allergens-port";

type CheckedFood = {
  name: string;
  allergens: readonly string[] | null;
};

export type RecipeSafetyFinding = {
  allergens: string[];
  uncheckedFoods: string[];
};

/** Whether foods are safe for one client: a recipe's, or one placed food. */
export class RecipeSafety {
  static of(
    client: ClientAllergens,
    foods: readonly CheckedFood[],
  ): RecipeSafetyFinding {
    if (client.status !== "recorded") {
      return { allergens: [], uncheckedFoods: [] };
    }

    const held = new Set(foods.flatMap((food) => food.allergens ?? []));
    const unchecked = foods.filter((food) => food.allergens === null);

    return {
      allergens: client.known.filter((allergen) => held.has(allergen)),
      uncheckedFoods: [...new Set(unchecked.map((food) => food.name))],
    };
  }

  static isSafe(finding: RecipeSafetyFinding): boolean {
    return (
      finding.allergens.length === 0 && finding.uncheckedFoods.length === 0
    );
  }
}
