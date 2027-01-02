import { describe, expect, it } from "vitest";

import { withFilledLunch } from "~test-support/placed-nutrition";

import type { PlacedAlternative, PlacedRecipe } from "./meal-filling";
import { MealTotals } from "./meal-totals";
import { PlacedRecipeReading } from "./placed-recipe-reading";
import type { ProgramContent } from "./program-content";

const EMPTY_CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

const CURRY_ALTERNATIVE: PlacedAlternative = {
  id: "alternative-curry",
  kind: "recipe",
  recipeId: "curry",
  name: "Curry",
  icon: null,
  prepMinutes: 10,
  cookMinutes: 20,
  instructions: "",
  ingredients: [],
};

const RICE_BOWL: PlacedRecipe = {
  id: "item-rice-bowl",
  kind: "recipe",
  recipeId: "rice-bowl",
  name: "Rice bowl",
  icon: "bowl",
  prepMinutes: 10,
  cookMinutes: 25,
  instructions: "1. Cook rice.\n2. Grill the chicken.",
  servings: 1.5,
  ingredients: [
    {
      foodId: "rice",
      name: "Rice",
      grams: 90,
      method: "boiled",
      per100g: { kcal: 360, protein: 7, carb: 79, fat: 1 },
      locked: true,
    },
    {
      foodId: "chicken",
      name: "Chicken",
      grams: 140,
      method: "grilled",
      per100g: { kcal: 110, protein: 23, carb: 0, fat: 2 },
    },
  ],
  alternatives: [CURRY_ALTERNATIVE],
};

function withWednesdayLunch(recipe: PlacedRecipe): ProgramContent {
  return {
    ...EMPTY_CONTENT,
    nutrition: {
      mealPlan: {
        meals: [
          { id: "breakfast", name: "Breakfast", time: "08:00" },
          { id: "lunch", name: "Lunch", time: "12:30" },
        ],
        filledMeals: [{ day: "wed", mealId: "lunch", items: [recipe] }],
      },
    },
  };
}

describe("PlacedRecipeReading.of", () => {
  it("reads the recipe as it is placed, without the coach's working figures", () => {
    // act
    const reading = PlacedRecipeReading.of(
      withWednesdayLunch(RICE_BOWL),
      "item-rice-bowl",
    );

    // assert
    expect(reading).toStrictEqual({
      placedRecipeId: "item-rice-bowl",
      libraryRecipeId: "rice-bowl",
      name: "Rice bowl",
      icon: "bowl",
      weekday: "wed",
      mealName: "Lunch",
      servings: 1.5,
      minutes: 35,
      macros: MealTotals.ofItem(RICE_BOWL),
      ingredients: [
        { name: "Rice", grams: 90, method: "boiled" },
        { name: "Chicken", grams: 140, method: "grilled" },
      ],
      steps: ["Cook rice.", "Grill the chicken."],
    });
  });

  it("reads one serving for a recipe the coach gave no servings", () => {
    // act
    const reading = PlacedRecipeReading.of(
      withFilledLunch(EMPTY_CONTENT),
      "item-porridge",
    );

    // assert
    expect(reading?.servings).toBe(1);
  });

  it.each([
    [
      "an alternative's id",
      withWednesdayLunch(RICE_BOWL),
      CURRY_ALTERNATIVE.id,
    ],
    ["a placed food's id", withFilledLunch(EMPTY_CONTENT), "item-banana"],
    ["a library recipe's id", withFilledLunch(EMPTY_CONTENT), "porridge"],
    ["an unknown id", withFilledLunch(EMPTY_CONTENT), "unknown"],
    ["content without nutrition", EMPTY_CONTENT, "item-porridge"],
  ])("reads nothing for %s", (_case, content, placedRecipeId) => {
    // act
    const reading = PlacedRecipeReading.of(content, placedRecipeId);

    // assert
    expect(reading).toBeNull();
  });
});

describe("PlacedRecipeReading.ofAlternative", () => {
  const LENTIL_CURRY: PlacedAlternative = {
    ...CURRY_ALTERNATIVE,
    icon: "pot",
    instructions: "1. Fry the spices.\n2. Add the lentils.",
    ingredients: [
      {
        foodId: "lentils",
        name: "Lentils",
        grams: 80,
        method: "boiled",
        per100g: { kcal: 350, protein: 25, carb: 60, fat: 1 },
      },
    ],
  };

  it("reads the alternative as it is stored, at one serving, under the weekday and meal of the recipe it stands beside", () => {
    // act
    const reading = PlacedRecipeReading.ofAlternative(
      withWednesdayLunch({ ...RICE_BOWL, alternatives: [LENTIL_CURRY] }),
      LENTIL_CURRY.id,
    );

    // assert
    expect(reading).toStrictEqual({
      placedRecipeId: "alternative-curry",
      libraryRecipeId: "curry",
      name: "Curry",
      icon: "pot",
      weekday: "wed",
      mealName: "Lunch",
      servings: 1,
      minutes: 30,
      macros: MealTotals.ofItem(LENTIL_CURRY),
      ingredients: [{ name: "Lentils", grams: 80, method: "boiled" }],
      steps: ["Fry the spices.", "Add the lentils."],
    });
  });

  it.each([
    ["a placed recipe's id", withWednesdayLunch(RICE_BOWL), RICE_BOWL.id],
    ["a library recipe's id", withWednesdayLunch(RICE_BOWL), "curry"],
    ["content without nutrition", EMPTY_CONTENT, CURRY_ALTERNATIVE.id],
  ])("reads nothing for %s", (_case, content, alternativeId) => {
    // act
    const reading = PlacedRecipeReading.ofAlternative(content, alternativeId);

    // assert
    expect(reading).toBeNull();
  });
});

describe("PlacedRecipeReading.libraryRecipeIdsIn", () => {
  it("lists the library recipes of placed recipes and not of their alternatives", () => {
    // act
    const ids = PlacedRecipeReading.libraryRecipeIdsIn(
      withWednesdayLunch(RICE_BOWL),
    );

    // assert
    expect(ids).toEqual(["rice-bowl"]);
  });

  it("lists nothing for content without nutrition", () => {
    // act
    const ids = PlacedRecipeReading.libraryRecipeIdsIn(EMPTY_CONTENT);

    // assert
    expect(ids).toEqual([]);
  });
});
