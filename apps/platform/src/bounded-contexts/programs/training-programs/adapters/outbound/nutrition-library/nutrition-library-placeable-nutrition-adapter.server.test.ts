import { describe, expect, it } from "vitest";

import type {
  NutritionOwnershipQuestion,
  PlaceableNutrition,
  PlaceableNutritionFacade,
} from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";

import { NutritionLibraryPlaceableNutritionAdapter } from "./nutrition-library-placeable-nutrition-adapter.server";

const NOTHING: PlaceableNutrition = {
  foods: [],
  recipes: [],
  mealTimeTags: [],
};

const HER_NUTRITION: PlaceableNutrition = {
  foods: [
    {
      foodId: "food-1",
      name: "Oats",
      category: "carb",
      icon: "grain",
      kcal: 389,
      protein: 16.9,
      carb: 66.3,
      fat: 6.9,
      defaultPortionGrams: 40,
    },
  ],
  recipes: [
    {
      recipeId: "recipe-1",
      name: "Porridge",
      icon: null,
      prepMinutes: 5,
      cookMinutes: 10,
      instructions: "Simmer the oats.",
      tagIds: ["mt-breakfast"],
      ingredients: [
        {
          foodId: "food-1",
          name: "Oats",
          grams: 40,
          method: "boiled",
          kcal: 389,
          protein: 16.9,
          carb: 66.3,
          fat: 6.9,
          allergens: [],
        },
      ],
    },
  ],
  mealTimeTags: [{ id: "mt-breakfast", label: "Breakfast" }],
};

class PlaceableNutritionFacadeDouble implements Pick<
  PlaceableNutritionFacade,
  "listPlaceable" | "ownsAll"
> {
  readonly asked: NutritionOwnershipQuestion[] = [];

  constructor(private readonly owned = true) {}

  async listPlaceable(coachAccountId: string): Promise<PlaceableNutrition> {
    return coachAccountId === "coach-account-1" ? HER_NUTRITION : NOTHING;
  }

  async ownsAll(question: NutritionOwnershipQuestion): Promise<boolean> {
    this.asked.push(question);

    return this.owned;
  }
}

describe("NutritionLibraryPlaceableNutritionAdapter", () => {
  it.each([
    ["coach-account-1", HER_NUTRITION],
    ["coach-account-2", NOTHING],
  ])("lists what %s can place", async (coachAccountId, expected) => {
    // arrange
    const nutritionLibraryPlaceableNutritionAdapter =
      new NutritionLibraryPlaceableNutritionAdapter(
        new PlaceableNutritionFacadeDouble(),
      );

    // act
    const placeable =
      await nutritionLibraryPlaceableNutritionAdapter.listFor(coachAccountId);

    // assert
    expect(placeable).toEqual(expected);
  });

  it.each([true, false])(
    "asks the library whether the foods and recipes are all the coach's and answers its %s",
    async (owned) => {
      // arrange
      const placeableNutritionFacadeDouble = new PlaceableNutritionFacadeDouble(
        owned,
      );
      const nutritionLibraryPlaceableNutritionAdapter =
        new NutritionLibraryPlaceableNutritionAdapter(
          placeableNutritionFacadeDouble,
        );
      const question = {
        coachAccountId: "coach-account-1",
        foodIds: ["food-1"],
        recipeIds: ["recipe-1"],
      };

      // act
      const answer =
        await nutritionLibraryPlaceableNutritionAdapter.ownsAll(question);

      // assert
      expect(answer).toBe(owned);
      expect(placeableNutritionFacadeDouble.asked).toEqual([question]);
    },
  );
});
