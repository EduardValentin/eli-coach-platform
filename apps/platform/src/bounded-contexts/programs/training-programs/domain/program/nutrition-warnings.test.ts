import { describe, expect, it } from "vitest";

import { ALLERGENS as CLIENT_ALLERGENS } from "~/bounded-contexts/clients/client-profile/domain/client-profile/allergens";
import { ALLERGENS as FOOD_ALLERGENS } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition/nutrition";

import type { ClientAllergens } from "./client-allergens-port";
import type {
  FilledMeal,
  MealPlan,
  PlacedFood,
  PlacedIngredient,
  PlacedItem,
  PlacedRecipe,
} from "./meal-filling";
import {
  NutritionWarnings,
  type NutritionWarning,
  type NutritionWarningFacts,
} from "./nutrition-warnings";
import type { Weekday } from "./vocabulary";

const NO_ALLERGENS: ClientAllergens = { status: "none" };
const SESAME_AND_MILK: ClientAllergens = {
  status: "recorded",
  known: ["milk", "sesame"],
  inOwnWords: [],
};

function food(id: string, changes: Partial<PlacedFood> = {}): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: "yogurt",
    name: "Yogurt",
    icon: "dairy",
    grams: 100,
    per100g: { kcal: 100, protein: 0, carb: 0, fat: 0 },
    ...changes,
  };
}

function ingredient(
  foodId: string,
  name: string,
  method: string,
): PlacedIngredient {
  return {
    foodId,
    name,
    method,
    grams: 100,
    per100g: { kcal: 100, protein: 0, carb: 0, fat: 0 },
  };
}

function recipe(id: string, ingredients: PlacedIngredient[]): PlacedRecipe {
  return {
    id,
    kind: "recipe",
    recipeId: "pilaf",
    name: "Chicken pilaf",
    icon: null,
    prepMinutes: 10,
    cookMinutes: 20,
    instructions: "",
    ingredients,
  };
}

function breakfast(day: Weekday, ...items: PlacedItem[]): FilledMeal {
  return { day, mealId: "breakfast", items };
}

function lunch(day: Weekday, ...items: PlacedItem[]): FilledMeal {
  return { day, mealId: "lunch", items };
}

function planWith(...filledMeals: FilledMeal[]): MealPlan {
  return {
    meals: [
      { id: "breakfast", name: "Breakfast", time: "08:00" },
      { id: "lunch", name: "Lunch", time: "12:30" },
    ],
    filledMeals,
  };
}

function warningsOf(facts: Partial<NutritionWarningFacts>): NutritionWarning[] {
  return NutritionWarnings.of({
    mealPlan: planWith(breakfast("mon", food("yogurt-1"))),
    dailyCalories: null,
    clientAllergens: NO_ALLERGENS,
    foodAllergens: { yogurt: [] },
    ...facts,
  });
}

function withoutEmptyMeals(warnings: NutritionWarning[]): NutritionWarning[] {
  return warnings.filter(({ code }) => code !== "empty-meals");
}

function tuesdayOf(kcal: number): MealPlan {
  return planWith(
    breakfast(
      "tue",
      food("first", { per100g: { kcal, protein: 0, carb: 0, fat: 0 } }),
    ),
    lunch(
      "tue",
      food("second", { per100g: { kcal: 0, protein: 0, carb: 0, fat: 0 } }),
    ),
  );
}

describe("NutritionWarnings", () => {
  it.each([
    ["a plan without placements", planWith()],
    ["no meal plan", undefined],
  ])("warns about nothing with %s", (_case, mealPlan) => {
    expect(
      warningsOf({
        mealPlan,
        dailyCalories: 2000,
        clientAllergens: { status: "not-asked" },
      }),
    ).toEqual([]);
  });

  it("counts the empty meals of the week in one warning that opens the first", () => {
    expect(warningsOf({})).toEqual([
      {
        code: "empty-meals",
        count: 13,
        first: { day: "mon", mealId: "lunch" },
      },
    ]);
  });

  it("finds the first empty meal by day of the week, then by meal", () => {
    const mealPlan = planWith(
      lunch("tue", food("a")),
      lunch("mon", food("b")),
      breakfast("mon", food("c")),
    );

    expect(warningsOf({ mealPlan })).toEqual([
      {
        code: "empty-meals",
        count: 11,
        first: { day: "tue", mealId: "breakfast" },
      },
    ]);
  });

  it("says nothing about empty meals when every meal holds something", () => {
    const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
    const mealPlan = planWith(
      ...days.flatMap((day) => [
        breakfast(day, food(`${day}-1`)),
        lunch(day, food(`${day}-2`)),
      ]),
    );

    expect(warningsOf({ mealPlan })).toEqual([]);
  });

  it.each([
    ["above", 2144, 144],
    ["below", 1856, -144],
  ])(
    "says how far a finished day is %s the daily calories",
    (_case, kcal, difference) => {
      const warnings = warningsOf({
        mealPlan: tuesdayOf(kcal),
        dailyCalories: 2000,
      });

      expect(withoutEmptyMeals(warnings)).toEqual([
        { code: "day-off-target", day: "tue", difference },
      ]);
    },
  );

  it.each([
    ["a finished day on target", tuesdayOf(2000), 2000],
    ["an unfinished day", planWith(breakfast("tue", food("a"))), 2000],
    ["no daily calories", tuesdayOf(2144), null],
  ])(
    "says nothing about calories with %s",
    (_case, mealPlan, dailyCalories) => {
      expect(
        withoutEmptyMeals(warningsOf({ mealPlan, dailyCalories })),
      ).toEqual([]);
    },
  );

  it("compares the day's total of whole numbers each item shows", () => {
    const per100g = { kcal: 100.4, protein: 0, carb: 0, fat: 0 };
    const mealPlan = planWith(
      breakfast("tue", food("a", { per100g }), food("b", { per100g })),
      lunch("tue", food("c", { per100g })),
    );

    expect(
      withoutEmptyMeals(warningsOf({ mealPlan, dailyCalories: 300 })),
    ).toEqual([]);
    expect(
      withoutEmptyMeals(warningsOf({ mealPlan, dailyCalories: 301 })),
    ).toEqual([{ code: "day-off-target", day: "tue", difference: -1 }]);
  });

  it("names the client's allergens a placed food carries, in the client's order", () => {
    const warnings = warningsOf({
      clientAllergens: SESAME_AND_MILK,
      foodAllergens: { yogurt: ["milk", "sesame", "egg"] },
    });

    expect(withoutEmptyMeals(warnings)).toEqual([
      {
        code: "allergen-in-food",
        allergens: ["milk", "sesame"],
        slot: { day: "mon", mealId: "breakfast" },
        mealName: "Breakfast",
        itemId: "yogurt-1",
        ingredientPosition: null,
        foodName: "Yogurt",
        recipeName: null,
        method: null,
      },
    ]);
  });

  it("places an allergen of a recipe at its ingredient", () => {
    const warnings = warningsOf({
      mealPlan: planWith(
        lunch(
          "mon",
          recipe("pilaf-1", [
            ingredient("rice", "Rice", "boiled"),
            ingredient("butter", "Butter", "pan-fried"),
          ]),
        ),
      ),
      clientAllergens: SESAME_AND_MILK,
      foodAllergens: { rice: [], butter: ["milk"] },
    });

    expect(withoutEmptyMeals(warnings)).toEqual([
      {
        code: "allergen-in-food",
        allergens: ["milk"],
        slot: { day: "mon", mealId: "lunch" },
        mealName: "Lunch",
        itemId: "pilaf-1",
        ingredientPosition: 1,
        foodName: "Butter",
        recipeName: "Chicken pilaf",
        method: null,
      },
    ]);
  });

  it("tells a food its recipe lists twice apart by its method", () => {
    const warnings = warningsOf({
      mealPlan: planWith(
        lunch(
          "mon",
          recipe("pilaf-1", [
            ingredient("rice", "Rice", "boiled"),
            ingredient("butter", "Butter", "raw"),
            ingredient("rice", "Rice", "pan-fried"),
          ]),
        ),
      ),
      clientAllergens: SESAME_AND_MILK,
      foodAllergens: { rice: null, butter: null },
    });

    expect(withoutEmptyMeals(warnings)).toMatchObject([
      { ingredientPosition: 0, foodName: "Rice", method: "boiled" },
      { ingredientPosition: 1, foodName: "Butter", method: null },
      { ingredientPosition: 2, foodName: "Rice", method: "pan-fried" },
    ]);
  });

  it("warns about each occurrence of a food placed twice in one meal", () => {
    const warnings = warningsOf({
      mealPlan: planWith(breakfast("mon", food("yogurt-1"), food("yogurt-2"))),
      clientAllergens: SESAME_AND_MILK,
      foodAllergens: { yogurt: ["milk"] },
    });

    expect(withoutEmptyMeals(warnings)).toMatchObject([
      { code: "allergen-in-food", itemId: "yogurt-1" },
      { code: "allergen-in-food", itemId: "yogurt-2" },
    ]);
  });

  it("says nothing about a food checked with no allergens", () => {
    const warnings = warningsOf({
      clientAllergens: SESAME_AND_MILK,
      foodAllergens: { yogurt: [] },
    });

    expect(withoutEmptyMeals(warnings)).toEqual([]);
  });

  it.each([
    ["nobody checked", { yogurt: null }],
    ["the library no longer returns", {}],
  ])("flags a food %s as unchecked", (_case, foodAllergens) => {
    const warnings = warningsOf({
      clientAllergens: SESAME_AND_MILK,
      foodAllergens,
    });

    expect(withoutEmptyMeals(warnings)).toEqual([
      {
        code: "unchecked-food",
        slot: { day: "mon", mealId: "breakfast" },
        mealName: "Breakfast",
        itemId: "yogurt-1",
        ingredientPosition: null,
        foodName: "Yogurt",
        recipeName: null,
        method: null,
      },
    ]);
  });

  it("flags unchecked foods and asks for a manual review with own words alone", () => {
    const warnings = warningsOf({
      mealPlan: planWith(
        breakfast(
          "mon",
          food("yogurt-1"),
          food("bread-1", { foodId: "bread" }),
        ),
      ),
      clientAllergens: { status: "recorded", known: [], inOwnWords: ["kiwi"] },
      foodAllergens: { yogurt: ["milk"], bread: null },
    });

    expect(withoutEmptyMeals(warnings)).toMatchObject([
      { code: "unchecked-food", itemId: "bread-1" },
      { code: "own-word-allergens", entries: ["kiwi"] },
    ]);
  });

  it("warns once that the client was never asked, and about no food", () => {
    const warnings = warningsOf({
      mealPlan: planWith(
        breakfast(
          "mon",
          food("yogurt-1"),
          food("bread-1", { foodId: "bread" }),
        ),
      ),
      clientAllergens: { status: "not-asked" },
      foodAllergens: { yogurt: ["milk"], bread: null },
    });

    expect(withoutEmptyMeals(warnings)).toEqual([
      { code: "allergens-not-asked" },
    ]);
  });

  it("warns about no allergen for a client without allergies", () => {
    const warnings = warningsOf({
      mealPlan: planWith(
        breakfast(
          "mon",
          food("yogurt-1"),
          food("bread-1", { foodId: "bread" }),
        ),
      ),
      clientAllergens: NO_ALLERGENS,
      foodAllergens: { yogurt: ["milk"], bread: null },
    });

    expect(withoutEmptyMeals(warnings)).toEqual([]);
  });

  it("lists empty meals, days, allergens, unchecked foods, then the profile", () => {
    const milk = (id: string) => food(id, { foodId: "milk" });
    const unchecked = (id: string) => food(id, { foodId: "bread" });
    const warnings = warningsOf({
      mealPlan: planWith(
        lunch("wed", unchecked("wed-bread"), milk("wed-milk")),
        breakfast("wed", milk("wed-early-milk")),
        lunch("mon", milk("mon-milk"), unchecked("mon-bread")),
        breakfast("mon", unchecked("mon-early-bread"), milk("mon-early-milk")),
      ),
      dailyCalories: 2000,
      clientAllergens: {
        status: "recorded",
        known: ["milk"],
        inOwnWords: ["kiwi"],
      },
      foodAllergens: { milk: ["milk"], bread: null },
    });

    expect(warnings).toMatchObject([
      { code: "empty-meals", first: { day: "tue", mealId: "breakfast" } },
      { code: "day-off-target", day: "mon" },
      { code: "day-off-target", day: "wed" },
      { code: "allergen-in-food", itemId: "mon-early-milk" },
      { code: "allergen-in-food", itemId: "mon-milk" },
      { code: "allergen-in-food", itemId: "wed-early-milk" },
      { code: "allergen-in-food", itemId: "wed-milk" },
      { code: "unchecked-food", itemId: "mon-early-bread" },
      { code: "unchecked-food", itemId: "mon-bread" },
      { code: "unchecked-food", itemId: "wed-bread" },
      { code: "own-word-allergens" },
    ]);
  });

  it("tells every occurrence of one food apart, the same way each time", () => {
    const yogurt = ingredient("yogurt", "Yogurt", "raw");
    const identities = () =>
      warningsOf({
        mealPlan: planWith(
          breakfast(
            "mon",
            food("yogurt-1"),
            food("yogurt-2"),
            recipe("pilaf-1", [yogurt, yogurt]),
          ),
        ),
        clientAllergens: SESAME_AND_MILK,
        foodAllergens: { yogurt: ["milk"] },
      }).map(NutritionWarnings.identityOf);

    expect(new Set(identities()).size).toBe(5);
    expect(identities()).toEqual(identities());
  });

  it("stays the same warning while its count of empty meals changes", () => {
    const withOneMeal = warningsOf({
      mealPlan: planWith(breakfast("mon", food("yogurt-1"))),
    });
    const withTwoMeals = warningsOf({
      mealPlan: planWith(
        breakfast("mon", food("yogurt-1")),
        lunch("mon", food("yogurt-2")),
      ),
    });

    expect(withOneMeal).toMatchObject([{ code: "empty-meals", count: 13 }]);
    expect(withTwoMeals).toMatchObject([{ code: "empty-meals", count: 12 }]);
    expect(withTwoMeals.map(NutritionWarnings.identityOf)).toEqual(
      withOneMeal.map(NutritionWarnings.identityOf),
    );
  });

  it("stays the same warning while a day's difference changes, and differs from another day's", () => {
    const identitiesAt = (dailyCalories: number) =>
      warningsOf({
        mealPlan: planWith(
          breakfast("mon", food("yogurt-1")),
          lunch("mon", food("yogurt-2")),
          breakfast("tue", food("yogurt-3")),
          lunch("tue", food("yogurt-4")),
        ),
        dailyCalories,
      })
        .filter(({ code }) => code === "day-off-target")
        .map(NutritionWarnings.identityOf);

    expect(new Set(identitiesAt(150)).size).toBe(2);
    expect(identitiesAt(150)).toEqual(identitiesAt(300));
  });

  it("matches on one vocabulary: a client and a food record the same allergen keys", () => {
    expect([...FOOD_ALLERGENS].sort()).toEqual([...CLIENT_ALLERGENS].sort());
  });
});
