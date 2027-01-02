import { describe, expect, it } from "vitest";

import { RecipeMacros } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import {
  DailyTargetsCalculation,
  MealTotals,
  type DailyTargets,
  type FilledMeal,
  type FoodValuesPer100g,
  type MealPlan,
  type PlacedFood,
  type PlacedRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { readDay } from "./meal-totals";

const CHICKEN = { kcal: 120, protein: 22.5, carb: 0, fat: 2.6 };
const RICE = { kcal: 130, protein: 2.7, carb: 28.2, fat: 0.3 };

const CHICKEN_AND_RICE: PlacedRecipe = {
  id: "item-chicken-and-rice",
  kind: "recipe",
  recipeId: "chicken-and-rice",
  name: "Chicken and rice",
  icon: null,
  prepMinutes: 10,
  cookMinutes: 20,
  instructions: "",
  ingredients: [
    {
      foodId: "chicken",
      name: "Chicken breast",
      grams: 140,
      method: "grilled",
      per100g: CHICKEN,
    },
    {
      foodId: "rice",
      name: "Rice",
      grams: 162,
      method: "boiled",
      per100g: RICE,
    },
  ],
};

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

const CHICKEN_BREAST: PlacedFood = {
  ...foodGiving("chicken", CHICKEN),
  grams: 150,
};

function planHolding(filledMeals: FilledMeal[]): MealPlan {
  return {
    meals: [
      { id: "lunch", name: "Lunch", time: "12:30" },
      { id: "dinner", name: "Dinner", time: "19:30" },
    ],
    filledMeals,
  };
}

function finishedMonday(given: Partial<FoodValuesPer100g>): MealPlan {
  return planHolding([
    { day: "mon", mealId: "lunch", items: [foodGiving("all", given)] },
    { day: "mon", mealId: "dinner", items: [foodGiving("water", {})] },
  ]);
}

function targetsOf(dailyCalories: number | null): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    ageYears: 34,
    heightCm: null,
    weightKg: null,
    gender: "female",
    activityLevel: null,
  });

  return calculation.withDailyCalories(
    calculation.shown(undefined),
    dailyCalories,
  );
}

// 30/40/30 of 2,160 kcal: 162 g of protein, 216 g of carbs, 72 g of fat.
const TARGETS = targetsOf(2160);
const ON_TARGET = { kcal: 2160, protein: 162, carb: 216, fat: 72 };
const NO_MARKS = { protein: null, carbs: null, fat: null };

function baseWeek(targets: DailyTargets | undefined) {
  return { targets, extrasOf: null };
}

describe("MealTotals", () => {
  it.each([
    ["recipe", CHICKEN_AND_RICE, CHICKEN_AND_RICE.ingredients],
    ["food", CHICKEN_BREAST, [CHICKEN_BREAST]],
  ])(
    "gives a placed %s what the nutrition library calculates for it",
    (_kind, item, ingredients) => {
      const calculated = RecipeMacros.of(
        ingredients,
        ingredients.map(({ foodId, per100g }) => ({ id: foodId, ...per100g })),
      ).toSnapshot();

      expect(MealTotals.ofItem(item)).toEqual(calculated);
    },
  );
});

describe("readDay", () => {
  it("reads a day with every meal filled at its daily calories as finished and on target", () => {
    expect(
      readDay(finishedMonday(ON_TARGET), "mon", baseWeek(TARGETS)),
    ).toEqual({
      totals: ON_TARGET,
      finished: true,
      calorieDifference: 0,
      macroMarks: NO_MARKS,
    });
  });

  it.each([
    [2304, 144],
    [2016, -144],
  ])("reads %d kcal as %d from the target", (kcal, difference) => {
    const plan = finishedMonday({ ...ON_TARGET, kcal });

    expect(readDay(plan, "mon", baseWeek(TARGETS)).calorieDifference).toBe(
      difference,
    );
  });

  it("marks nothing on a day with an empty meal, whatever its totals", () => {
    const plan = planHolding([
      {
        day: "mon",
        mealId: "lunch",
        items: [foodGiving("all", { kcal: 1172, protein: 300, fat: 10 })],
      },
    ]);

    expect(readDay(plan, "mon", baseWeek(TARGETS))).toMatchObject({
      finished: false,
      calorieDifference: -988,
      macroMarks: NO_MARKS,
    });
  });

  it.each([
    ["above", 88],
    ["below", 56],
    [null, 72],
  ])("marks fat %s its 72 g target at %d g", (mark, fat) => {
    const plan = finishedMonday({ ...ON_TARGET, fat });

    expect(readDay(plan, "mon", baseWeek(TARGETS)).macroMarks).toEqual({
      ...NO_MARKS,
      fat: mark,
    });
  });

  it("compares the library's carb with the target's carbs", () => {
    const plan = finishedMonday({ ...ON_TARGET, carb: 217 });

    expect(readDay(plan, "mon", baseWeek(TARGETS)).macroMarks).toEqual({
      ...NO_MARKS,
      carbs: "above",
    });
  });

  it.each([
    ["no daily calories", targetsOf(null)],
    ["no targets", undefined],
  ])("reads the totals alone with %s", (_case, targets) => {
    expect(
      readDay(finishedMonday(ON_TARGET), "mon", baseWeek(targets)),
    ).toEqual({
      totals: ON_TARGET,
      finished: true,
      calorieDifference: null,
      macroMarks: NO_MARKS,
    });
  });

  describe("with a luteal extra", () => {
    const withExtra = (plan: MealPlan): MealPlan => ({
      ...plan,
      phaseExtras: [
        {
          id: "extra",
          phase: "luteal",
          name: "Extra snack",
          time: "21:00",
          items: [foodGiving("yogurt", { kcal: 180, protein: 14, carb: 18 })],
        },
      ],
    });
    const lutealWeek = {
      targets: targetsOf(2340),
      extrasOf: "luteal",
    } as const;

    it("counts the extra against the phase's targets", () => {
      const plan = withExtra(finishedMonday(ON_TARGET));

      expect(readDay(plan, "mon", lutealWeek)).toEqual({
        totals: { kcal: 2340, protein: 176, carb: 234, fat: 72 },
        finished: true,
        calorieDifference: 0,
        macroMarks: { protein: null, carbs: null, fat: "below" },
      });
    });

    it("leaves a day with an empty meal unfinished", () => {
      const plan = withExtra(planHolding([]));

      expect(readDay(plan, "mon", lutealWeek)).toMatchObject({
        finished: false,
        calorieDifference: -2160,
      });
    });

    it("counts no extra in the base week", () => {
      const plan = finishedMonday(ON_TARGET);

      expect(readDay(withExtra(plan), "mon", baseWeek(TARGETS))).toEqual(
        readDay(plan, "mon", baseWeek(TARGETS)),
      );
    });
  });
});
