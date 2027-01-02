import { describe, expect, it, vi } from "vitest";

import type { PlaceableNutritionFacade } from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";

import { NutritionLibraryFoodAllergensAdapter } from "./nutrition-library-food-allergens-adapter.server";

describe("NutritionLibraryFoodAllergensAdapter.allergensOf", () => {
  it("answers the allergens by food id, null for a food nobody checked and nothing for one the library leaves out", async () => {
    // arrange
    const allergensOfFoods = vi.fn<
      PlaceableNutritionFacade["allergensOfFoods"]
    >(async () => [
      { foodId: "oats", allergens: ["gluten"] },
      { foodId: "rice", allergens: [] },
      { foodId: "banana", allergens: null },
    ]);
    const nutritionLibraryFoodAllergensAdapter =
      new NutritionLibraryFoodAllergensAdapter({ allergensOfFoods });
    const question = {
      coachAccountId: "coach-1",
      foodIds: ["oats", "rice", "banana", "someone-elses"],
    };

    // act
    const foodAllergens =
      await nutritionLibraryFoodAllergensAdapter.allergensOf(question);

    // assert
    expect(foodAllergens).toEqual({
      oats: ["gluten"],
      rice: [],
      banana: null,
    });
    expect(allergensOfFoods).toHaveBeenCalledExactlyOnceWith(question);
  });
});
