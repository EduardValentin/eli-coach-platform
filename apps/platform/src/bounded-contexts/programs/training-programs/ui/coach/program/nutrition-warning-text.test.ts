import { describe, expect, it } from "vitest";

import type {
  NutritionWarning,
  PlacedFoodPlace,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { nutritionWarningText } from "./nutrition-warning-text";

function foodIn(place: Partial<PlacedFoodPlace>): PlacedFoodPlace {
  return {
    slot: { day: "mon", mealId: "lunch" },
    mealName: "Lunch",
    itemId: "item-1",
    ingredientPosition: null,
    foodName: "Apple",
    recipeName: null,
    method: null,
    ...place,
  };
}

const TUESDAY_LUNCH = { day: "tue", mealId: "lunch" } as const;

describe("nutritionWarningText", () => {
  it.each<[string, NutritionWarning]>([
    [
      "11 meals are empty.",
      {
        code: "empty-meals",
        count: 11,
        first: { day: "mon", mealId: "lunch" },
      },
    ],
    [
      "1 meal is empty.",
      { code: "empty-meals", count: 1, first: { day: "mon", mealId: "lunch" } },
    ],
    [
      "Tuesday is 144 kcal over.",
      { code: "day-off-target", day: "tue", difference: 144 },
    ],
    [
      "Wednesday is 144 kcal under.",
      { code: "day-off-target", day: "wed", difference: -144 },
    ],
    [
      "Wednesday is 1,200 kcal under.",
      { code: "day-off-target", day: "wed", difference: -1200 },
    ],
    [
      "Tuesday lunch contains sesame (Tahini).",
      {
        code: "allergen-in-food",
        allergens: ["sesame"],
        ...foodIn({ slot: TUESDAY_LUNCH, foodName: "Tahini" }),
      },
    ],
    [
      "Tuesday lunch contains milk and sesame (Tahini sauce in Sesame bowl).",
      {
        code: "allergen-in-food",
        allergens: ["milk", "sesame"],
        ...foodIn({
          slot: TUESDAY_LUNCH,
          ingredientPosition: 0,
          foodName: "Tahini sauce",
          recipeName: "Sesame bowl",
        }),
      },
    ],
    [
      "Tuesday lunch contains milk, eggs and sesame (Brioche).",
      {
        code: "allergen-in-food",
        allergens: ["milk", "eggs", "sesame"],
        ...foodIn({ slot: TUESDAY_LUNCH, foodName: "Brioche" }),
      },
    ],
    [
      "Tuesday lunch contains tree nuts (Rice (boiled) in Chicken pilaf).",
      {
        code: "allergen-in-food",
        allergens: ["tree-nuts"],
        ...foodIn({
          slot: TUESDAY_LUNCH,
          ingredientPosition: 1,
          foodName: "Rice",
          recipeName: "Chicken pilaf",
          method: "boiled",
        }),
      },
    ],
    [
      "Apple in Monday’s lunch is not checked.",
      { code: "unchecked-food", ...foodIn({}) },
    ],
    [
      "Apple in Monday’s BCAA is not checked.",
      { code: "unchecked-food", ...foodIn({ mealName: "BCAA" }) },
    ],
    [
      "Rice in Monday’s lunch (Chicken pilaf) is not checked.",
      {
        code: "unchecked-food",
        ...foodIn({
          ingredientPosition: 0,
          foodName: "Rice",
          recipeName: "Chicken pilaf",
        }),
      },
    ],
    [
      "Rice (boiled) in Monday’s lunch (Chicken pilaf) is not checked.",
      {
        code: "unchecked-food",
        ...foodIn({
          ingredientPosition: 0,
          foodName: "Rice",
          recipeName: "Chicken pilaf",
          method: "boiled",
        }),
      },
    ],
    [
      "Gina’s own words need a check by hand: kiwi, mango.",
      { code: "own-word-allergens", entries: ["kiwi", "mango"] },
    ],
    [
      "Gina has not been asked about allergies.",
      { code: "allergens-not-asked" },
    ],
  ])("reads %s", (sentence, warning) => {
    expect(nutritionWarningText(warning, "Gina")).toBe(sentence);
  });
});
