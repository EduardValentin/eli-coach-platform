import {
  MealFilling,
  type MealPlan,
  type MealSlot,
  type PlacedItem,
} from "./meal-filling";
import { MealTotals, type Macros } from "./meal-totals";
import type { Nutrition } from "./program-content";
import { WEEKDAYS, type Weekday } from "./vocabulary";

export type CalorieChange = { from: number; to: number };

export type MealRefit = {
  mealId: string;
  name: string;
  kcal: { before: number; after: number } | null;
};

export type DayRefit = {
  day: Weekday;
  meals: MealRefit[];
  totals: { before: Macros; after: Macros } | null;
};

/** Every day is scaled by the same ratio, so a day set under or over its target keeps its share. */
export class WeekRefit {
  /** Remembers the calories from before the first change, so several changes in a row refit as one. */
  static afterTargetsChange(
    before: Nutrition | undefined,
    after: Nutrition,
  ): Nutrition {
    const remembered = before?.refitFromCalories;
    const previous = before?.dailyTargets?.dailyCalories ?? null;
    const current = after.dailyTargets?.dailyCalories ?? null;
    const unfitted = WeekRefit.withoutOffer(after);

    if (remembered !== undefined) {
      return current === remembered
        ? unfitted
        : { ...unfitted, refitFromCalories: remembered };
    }

    return previous !== null &&
      current !== previous &&
      WeekRefit.holdsFood(after.mealPlan)
      ? { ...unfitted, refitFromCalories: previous }
      : unfitted;
  }

  /** Food placed after the week was emptied is portioned for the daily calories of that moment. */
  static afterMealPlanChange(nutrition: Nutrition): Nutrition {
    return WeekRefit.holdsFood(nutrition.mealPlan)
      ? nutrition
      : WeekRefit.withoutOffer(nutrition);
  }

  static offerOf(nutrition: Nutrition | undefined): CalorieChange | null {
    const from = nutrition?.refitFromCalories;
    const to = nutrition?.dailyTargets?.dailyCalories ?? null;

    return from === undefined || to === null || from === to
      ? null
      : { from, to };
  }

  static withoutOffer({
    refitFromCalories: _refitFromCalories,
    ...nutrition
  }: Nutrition): Nutrition {
    return nutrition;
  }

  static refitted(plan: MealPlan, change: CalorieChange): MealPlan {
    if (plan.filledMeals === undefined) return plan;

    return {
      ...plan,
      filledMeals: plan.filledMeals.map((filled) => ({
        ...filled,
        items: filled.items.map((item) => WeekRefit.itemAt(item, change)),
      })),
    };
  }

  static applied(nutrition: Nutrition): Nutrition {
    const offer = WeekRefit.offerOf(nutrition);
    if (offer === null) return nutrition;

    const { mealPlan, ...fitted } = WeekRefit.withoutOffer(nutrition);

    return mealPlan === undefined
      ? fitted
      : { ...fitted, mealPlan: WeekRefit.refitted(mealPlan, offer) };
  }

  static previewOf(plan: MealPlan, change: CalorieChange): DayRefit[] {
    const refitted = WeekRefit.refitted(plan, change);

    return WEEKDAYS.map((day) => {
      const meals = plan.meals.map(({ id, name }) => ({
        mealId: id,
        name,
        kcal: WeekRefit.kcalOf({ day, mealId: id }, plan, refitted),
      }));

      return {
        day,
        meals,
        totals: meals.some(({ kcal }) => kcal !== null)
          ? {
              before: MealTotals.ofDay(plan, day),
              after: MealTotals.ofDay(refitted, day),
            }
          : null,
      };
    });
  }

  private static holdsFood(plan: MealPlan | undefined): boolean {
    return (
      plan?.filledMeals?.some((filled) => filled.items.length > 0) ?? false
    );
  }

  private static itemAt(item: PlacedItem, change: CalorieChange): PlacedItem {
    if (item.kind === "food") {
      return { ...item, grams: MealFilling.gramsAt(item.grams, change) };
    }

    return {
      ...item,
      ingredients: item.ingredients.map((ingredient) => ({
        ...ingredient,
        grams: MealFilling.gramsAt(ingredient.grams, change),
      })),
    };
  }

  private static kcalOf(
    slot: MealSlot,
    plan: MealPlan,
    refitted: MealPlan,
  ): MealRefit["kcal"] {
    const items = MealFilling.itemsOf(plan, slot);
    if (items.length === 0) return null;

    return {
      before: MealTotals.ofMeal(items).kcal,
      after: MealTotals.ofMeal(MealFilling.itemsOf(refitted, slot)).kcal,
    };
  }
}
