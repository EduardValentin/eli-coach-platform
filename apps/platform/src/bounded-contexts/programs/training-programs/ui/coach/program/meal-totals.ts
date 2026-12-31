import { RecipeMacros } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import {
  DailyTargetsCalculation,
  MealFilling,
  type DailyTargets,
  type Macro,
  type MealPlan,
  type PlacedItem,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

export type Macros = {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
};

type MacroMark = "above" | "below" | null;

export type DayReading = {
  totals: Macros;
  finished: boolean;
  /** Null without daily calories. */
  calorieDifference: number | null;
  /** Null unless the day is finished and its grams differ from the target's. */
  macroMarks: Record<Macro, MacroMark>;
};

const NOTHING: Macros = { kcal: 0, protein: 0, carb: 0, fat: 0 };

/** Adds up the whole numbers each item shows, so the totals she reads always add up. */
export class MealTotals {
  static ofItem(item: PlacedItem): Macros {
    const ingredients = item.kind === "food" ? [item] : item.ingredients;

    return RecipeMacros.of(
      ingredients,
      ingredients.map(({ foodId, per100g }) => ({ id: foodId, ...per100g })),
    ).toSnapshot();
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

function markOf(grams: number, target: number | null): MacroMark {
  if (target === null || grams === target) return null;

  return grams > target ? "above" : "below";
}

function macroMarksOf(
  totals: Macros,
  targets: DailyTargets,
): DayReading["macroMarks"] {
  const { protein, carbs, fat } = DailyTargetsCalculation.amountsOf(targets);

  return {
    protein: markOf(totals.protein, protein.grams),
    carbs: markOf(totals.carb, carbs.grams),
    fat: markOf(totals.fat, fat.grams),
  };
}

export function readDay(
  plan: MealPlan,
  day: Weekday,
  targets: DailyTargets | undefined,
): DayReading {
  const totals = MealTotals.ofDay(plan, day);
  const finished = MealFilling.isFinished(plan, day);
  const dailyCalories = targets?.dailyCalories ?? null;

  return {
    totals,
    finished,
    calorieDifference:
      dailyCalories === null ? null : totals.kcal - dailyCalories,
    macroMarks:
      finished && targets
        ? macroMarksOf(totals, targets)
        : { protein: null, carbs: null, fat: null },
  };
}
