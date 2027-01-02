import type { CyclePhase } from "./cycle-phase-port";
import { MealFilling, type MealPlan, type PlacedItem } from "./meal-filling";
import { PhaseExtras } from "./phase-extras";
import { type Weekday } from "./vocabulary";

export type Macros = {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
};

const NOTHING: Macros = { kcal: 0, protein: 0, carb: 0, fat: 0 };

/** Adds up the whole numbers each item shows, so the totals on screen always add up. */
export class MealTotals {
  static ofItem(item: PlacedItem): Macros {
    const ingredients = item.kind === "food" ? [item] : item.ingredients;
    const exact = MealTotals.sumOf(
      ingredients.map(({ grams, per100g }) => {
        const factor = grams / 100;

        return {
          kcal: per100g.kcal * factor,
          protein: per100g.protein * factor,
          carb: per100g.carb * factor,
          fat: per100g.fat * factor,
        };
      }),
    );

    return {
      kcal: Math.round(exact.kcal),
      protein: Math.round(exact.protein),
      carb: Math.round(exact.carb),
      fat: Math.round(exact.fat),
    };
  }

  static ofMeal(items: readonly PlacedItem[]): Macros {
    return MealTotals.sumOf(items.map(MealTotals.ofItem));
  }

  static ofDay(plan: MealPlan, day: Weekday): Macros {
    return MealTotals.sumOf(
      plan.meals.map((meal) =>
        MealTotals.ofMeal(MealFilling.itemsOf(plan, { day, mealId: meal.id })),
      ),
    );
  }

  static ofExtras(plan: MealPlan, phase: CyclePhase): Macros {
    return MealTotals.ofMeal(
      PhaseExtras.of(plan, phase).flatMap(({ items }) => items),
    );
  }

  private static sumOf(parts: readonly Macros[]): Macros {
    return parts.reduce(
      (sum, part) => ({
        kcal: sum.kcal + part.kcal,
        protein: sum.protein + part.protein,
        carb: sum.carb + part.carb,
        fat: sum.fat + part.fat,
      }),
      NOTHING,
    );
  }
}
