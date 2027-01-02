import { describe, expect, it } from "vitest";

import {
  type FilledMeal,
  type FoodValuesPer100g,
  type PlacedFood,
  type PlacedIngredient,
  type PlacedRecipe,
} from "./meal-filling";
import { type MealPlan } from "./meal-plan";
import { MealTotals } from "./meal-totals";

const NOTHING = { kcal: 0, protein: 0, carb: 0, fat: 0 };

function foodGiving(id: string, given: Partial<FoodValuesPer100g>): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: id,
    name: id,
    icon: "fruit",
    grams: 100,
    per100g: { ...NOTHING, ...given },
  };
}

function ingredientGiving(
  foodId: string,
  grams: number,
  given: Partial<FoodValuesPer100g>,
): PlacedIngredient {
  return {
    foodId,
    name: foodId,
    grams,
    method: "raw",
    per100g: { ...NOTHING, ...given },
  };
}

function recipeOf(id: string, ingredients: PlacedIngredient[]): PlacedRecipe {
  return {
    id,
    kind: "recipe",
    recipeId: id,
    name: id,
    icon: null,
    prepMinutes: 10,
    cookMinutes: 20,
    instructions: "",
    ingredients,
  };
}

function planHolding(filledMeals: FilledMeal[]): MealPlan {
  return {
    meals: [
      { id: "lunch", name: "Lunch", time: "12:30" },
      { id: "dinner", name: "Dinner", time: "19:30" },
    ],
    filledMeals,
  };
}

describe("MealTotals", () => {
  it("gives a placed food its values for its grams, in whole numbers", () => {
    const apple = {
      ...foodGiving("apple", { kcal: 52, protein: 0.3, carb: 14, fat: 0.2 }),
      grams: 92,
    };

    expect(MealTotals.ofItem(apple)).toEqual({
      kcal: 48,
      protein: 0,
      carb: 13,
      fat: 0,
    });
  });

  it("adds up a recipe's ingredients before it rounds", () => {
    const broth = recipeOf("broth", [
      ingredientGiving("celery", 150, { kcal: 1.1 }),
      ingredientGiving("parsley", 150, { kcal: 1.1 }),
    ]);

    expect(MealTotals.ofItem(broth)).toEqual({ ...NOTHING, kcal: 3 });
  });

  it("adds up what each item of a meal shows", () => {
    const items = [
      recipeOf("pilaf", [
        ingredientGiving("rice", 100, { kcal: 595.6, protein: 40.4 }),
      ]),
      foodGiving("apple", { kcal: 48.4, protein: 0.4 }),
    ];

    expect(MealTotals.ofMeal(items)).toEqual({
      ...NOTHING,
      kcal: 644,
      protein: 40,
    });
  });

  it("gives a meal without items nothing", () => {
    expect(MealTotals.ofMeal([])).toEqual(NOTHING);
  });

  it("adds up the meals of the day and leaves out the other days", () => {
    const plan = planHolding([
      { day: "mon", mealId: "lunch", items: [foodGiving("a", { kcal: 644 })] },
      { day: "mon", mealId: "dinner", items: [foodGiving("b", { kcal: 700 })] },
      { day: "tue", mealId: "lunch", items: [foodGiving("c", { kcal: 9 })] },
    ]);

    expect(MealTotals.ofDay(plan, "mon").kcal).toBe(1344);
  });

  it("counts an alternative on its own and never in its meal or day", () => {
    const original = recipeOf("pilaf", [
      ingredientGiving("rice", 100, { kcal: 600, protein: 40 }),
    ]);
    const alternative = recipeOf("risotto", [
      ingredientGiving("arborio", 100, { kcal: 648, protein: 30 }),
    ]);
    const withAlternative = { ...original, alternatives: [alternative] };
    const mondayLunchOf = (item: PlacedRecipe) =>
      planHolding([{ day: "mon", mealId: "lunch", items: [item] }]);

    expect(MealTotals.ofItem(alternative)).toEqual({
      ...NOTHING,
      kcal: 648,
      protein: 30,
    });
    expect(MealTotals.ofMeal([withAlternative])).toEqual(
      MealTotals.ofMeal([original]),
    );
    expect(MealTotals.ofDay(mondayLunchOf(withAlternative), "mon")).toEqual(
      MealTotals.ofDay(mondayLunchOf(original), "mon"),
    );
  });

  it("adds up the items of a phase's extras and leaves out the other phases and the meals", () => {
    const extra = { phase: "luteal", name: "Extra snack" } as const;
    const plan: MealPlan = {
      ...planHolding([
        { day: "mon", mealId: "lunch", items: [foodGiving("a", { kcal: 9 })] },
      ]),
      phaseExtras: [
        {
          ...extra,
          id: "first",
          time: "16:00",
          items: [
            foodGiving("b", { kcal: 100, fat: 4 }),
            foodGiving("c", { kcal: 50 }),
          ],
        },
        {
          ...extra,
          id: "second",
          time: "21:00",
          items: [foodGiving("d", { kcal: 30 })],
        },
      ],
    };

    expect(MealTotals.ofExtras(plan, "luteal")).toEqual({
      ...NOTHING,
      kcal: 180,
      fat: 4,
    });
    expect(MealTotals.ofExtras(plan, "menstrual")).toEqual(NOTHING);
  });
});
