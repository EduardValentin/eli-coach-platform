import { describe, expect, it } from "vitest";

import type { PlaceableRecipe } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { reasonLinesOf, safetyOf, signedCalories } from "./alternatives";

describe("signedCalories", () => {
  it.each([
    [48, "+48 kcal"],
    [-11, "\u221211 kcal"],
    [0, "0 kcal"],
    [1200, "+1,200 kcal"],
    [-1200, "\u22121,200 kcal"],
  ])("writes a difference of %d as %j", (difference, text) => {
    expect(signedCalories(difference)).toBe(text);
  });
});

describe("reasonLinesOf", () => {
  it.each([
    [["sesame"], "Contains sesame"],
    [["tree-nuts"], "Contains tree nuts"],
    [["sesame", "milk"], "Contains sesame and milk"],
    [["sesame", "milk", "eggs"], "Contains sesame, milk and eggs"],
  ])("names the allergens %j", (allergens, line) => {
    expect(reasonLinesOf({ allergens, uncheckedFoods: [] })).toEqual([line]);
  });

  it.each([
    [["Chicken stock"], "Chicken stock · Not checked"],
    [["Chicken stock", "Soy sauce"], "Chicken stock, Soy sauce · Not checked"],
  ])("names the unchecked foods %j", (uncheckedFoods, line) => {
    expect(reasonLinesOf({ allergens: [], uncheckedFoods })).toEqual([line]);
  });

  it("reads the allergens first when there are both", () => {
    expect(
      reasonLinesOf({
        allergens: ["sesame"],
        uncheckedFoods: ["Chicken stock"],
      }),
    ).toEqual(["Contains sesame", "Chicken stock · Not checked"]);
  });

  it("has no line for a safe recipe", () => {
    expect(reasonLinesOf({ allergens: [], uncheckedFoods: [] })).toEqual([]);
  });
});

describe("safetyOf", () => {
  it("checks the allergens of every ingredient and names the unchecked ones", () => {
    // arrange
    const values = {
      grams: 100,
      method: "raw",
      kcal: 100,
      protein: 1,
      carb: 1,
      fat: 1,
    };
    const recipe: PlaceableRecipe = {
      recipeId: "noodles",
      name: "Sesame noodles",
      icon: null,
      prepMinutes: 5,
      cookMinutes: 5,
      instructions: "",
      tagIds: [],
      ingredients: [
        { ...values, foodId: "rice", name: "Rice", allergens: [] },
        { ...values, foodId: "tahini", name: "Tahini", allergens: ["sesame"] },
        { ...values, foodId: "stock", name: "Chicken stock", allergens: null },
      ],
    };

    // act
    const finding = safetyOf(recipe, {
      status: "recorded",
      known: ["milk", "sesame"],
      inOwnWords: [],
    });

    // assert
    expect(finding).toEqual({
      allergens: ["sesame"],
      uncheckedFoods: ["Chicken stock"],
    });
  });
});
