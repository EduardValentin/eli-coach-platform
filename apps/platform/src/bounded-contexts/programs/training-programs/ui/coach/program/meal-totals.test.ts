import { describe, expect, it } from "vitest";

import { RecipeMacros } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import {
  DailyTargetsCalculation,
  type DailyTargets,
  type FilledMeal,
  type FoodValuesPer100g,
  type MealPlan,
  type PlacedFood,
  type PlacedRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { MealTotals, readDay } from "./meal-totals";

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

function recipeGiving(
  id: string,
  given: Partial<FoodValuesPer100g>,
): PlacedRecipe {
  return {
    ...CHICKEN_AND_RICE,
    id,
    ingredients: [
      {
        foodId: id,
        name: id,
        grams: 100,
        method: "raw",
        per100g: { ...NOTHING, ...given },
      },
    ],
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

describe("MealTotals", () => {
  it("gives a placed recipe what the recipe calculation gives its ingredients", () => {
    const calculated = RecipeMacros.of(
      [
        { foodId: "chicken", grams: 140 },
        { foodId: "rice", grams: 162 },
      ],
      [
        { id: "chicken", ...CHICKEN },
        { id: "rice", ...RICE },
      ],
    ).toSnapshot();

    expect(MealTotals.ofItem(CHICKEN_AND_RICE)).toEqual(calculated);
    expect(calculated.kcal).toBe(379);
  });

  it("gives a placed food its values for its grams", () => {
    const chicken = { ...foodGiving("chicken", CHICKEN), grams: 150 };

    expect(MealTotals.ofItem(chicken)).toEqual({
      kcal: 180,
      protein: 34,
      carb: 0,
      fat: 4,
    });
  });

  it("adds up what each item of a meal shows", () => {
    const items = [
      recipeGiving("pilaf", { kcal: 595.6, protein: 40.4 }),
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
    const original = recipeGiving("pilaf", { kcal: 600, protein: 40 });
    const alternative = {
      ...recipeGiving("risotto", { kcal: 648, protein: 30 }),
      recipeId: "risotto",
    };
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
});

describe("readDay", () => {
  it("reads a day with every meal filled at its daily calories as finished and on target", () => {
    expect(readDay(finishedMonday(ON_TARGET), "mon", TARGETS)).toEqual({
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

    expect(readDay(plan, "mon", TARGETS).calorieDifference).toBe(difference);
  });

  it("marks nothing on a day with an empty meal, whatever its totals", () => {
    const plan = planHolding([
      {
        day: "mon",
        mealId: "lunch",
        items: [foodGiving("all", { kcal: 1172, protein: 300, fat: 10 })],
      },
    ]);

    expect(readDay(plan, "mon", TARGETS)).toMatchObject({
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

    expect(readDay(plan, "mon", TARGETS).macroMarks).toEqual({
      ...NO_MARKS,
      fat: mark,
    });
  });

  it("compares the library's carb with the target's carbs", () => {
    const plan = finishedMonday({ ...ON_TARGET, carb: 217 });

    expect(readDay(plan, "mon", TARGETS).macroMarks).toEqual({
      ...NO_MARKS,
      carbs: "above",
    });
  });

  it.each([
    ["no daily calories", targetsOf(null)],
    ["no targets", undefined],
  ])("reads the totals alone with %s", (_case, targets) => {
    expect(readDay(finishedMonday(ON_TARGET), "mon", targets)).toEqual({
      totals: ON_TARGET,
      finished: true,
      calorieDifference: null,
      macroMarks: NO_MARKS,
    });
  });
});
