import { MealFilling, type PlacedItem } from "./meal-filling";
import type { ProgramContent } from "./program-content";

/** The library foods and recipes one content's meals and phase extras were copied from, the alternatives of placed recipes and the foods inside recipes included. */
export class PlacedNutritionIds {
  static usedBy(content: ProgramContent): {
    foodIds: string[];
    recipeIds: string[];
  } {
    const mealPlan = content.nutrition?.mealPlan;
    const placed = mealPlan ? MealFilling.allItemsOf(mealPlan) : [];
    const items = placed.flatMap((item): PlacedItem[] =>
      item.kind === "recipe"
        ? [item, ...MealFilling.alternativesOf(item)]
        : [item],
    );
    const foodIds = items.flatMap((item) =>
      item.kind === "food"
        ? [item.foodId]
        : item.ingredients.map((ingredient) => ingredient.foodId),
    );
    const recipeIds = items.flatMap((item) =>
      item.kind === "recipe" ? [item.recipeId] : [],
    );

    return {
      foodIds: [...new Set(foodIds)],
      recipeIds: [...new Set(recipeIds)],
    };
  }
}
