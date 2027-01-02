import { describe, expect, it } from "vitest";

import type {
  FoodValuesPer100g,
  PlacedAlternative,
  PlacedItem,
} from "./meal-filling";
import { PlacedNutritionIds } from "./placed-nutrition-ids";
import type { Nutrition, ProgramContent } from "./program-content";

const VALUES: FoodValuesPer100g = { kcal: 100, protein: 5, carb: 15, fat: 2 };

function contentWith(nutrition?: Nutrition): ProgramContent {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks: [] },
    nutritionNotes: "",
    lifestyleNotes: "",
    ...(nutrition && { nutrition }),
  };
}

function food(id: string, foodId: string): PlacedItem {
  return {
    id,
    kind: "food",
    foodId,
    name: "Food",
    icon: "other",
    grams: 100,
    per100g: VALUES,
  };
}

function recipe(
  id: string,
  recipeId: string,
  foodIds: string[],
): PlacedAlternative {
  return {
    id,
    kind: "recipe",
    recipeId,
    name: "Recipe",
    icon: null,
    prepMinutes: 0,
    cookMinutes: 0,
    instructions: "",
    ingredients: foodIds.map((foodId) => ({
      foodId,
      name: "Ingredient",
      grams: 100,
      method: "raw",
      per100g: VALUES,
    })),
  };
}

describe("PlacedNutritionIds usedBy", () => {
  it("lists the placed foods, the ingredients of placed recipes and the recipes", () => {
    // arrange
    const content = contentWith({
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        filledMeals: [
          {
            day: "mon",
            mealId: "lunch",
            items: [
              food("a", "banana"),
              recipe("b", "porridge", ["oats", "milk"]),
            ],
          },
        ],
      },
    });

    // act
    const used = PlacedNutritionIds.usedBy(content);

    // assert
    expect(used).toEqual({
      foodIds: ["banana", "oats", "milk"],
      recipeIds: ["porridge"],
    });
  });

  it("lists a food and a recipe once however often they are placed", () => {
    // arrange
    const content = contentWith({
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        filledMeals: [
          {
            day: "mon",
            mealId: "lunch",
            items: [food("a", "oats"), recipe("b", "porridge", ["oats"])],
          },
          {
            day: "tue",
            mealId: "lunch",
            items: [recipe("c", "porridge", ["oats"])],
          },
        ],
      },
    });

    // act
    const used = PlacedNutritionIds.usedBy(content);

    // assert
    expect(used).toEqual({ foodIds: ["oats"], recipeIds: ["porridge"] });
  });

  it("lists the recipes of alternatives and their ingredients, each once", () => {
    // arrange
    const content = contentWith({
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        filledMeals: [
          {
            day: "mon",
            mealId: "lunch",
            items: [
              {
                ...recipe("a", "porridge", ["oats", "milk"]),
                alternatives: [
                  recipe("b", "pudding", ["chia", "milk"]),
                  recipe("c", "omelette", ["eggs"]),
                ],
              },
              recipe("d", "pudding", ["chia", "milk"]),
            ],
          },
        ],
      },
    });

    // act
    const used = PlacedNutritionIds.usedBy(content);

    // assert
    expect(used).toEqual({
      foodIds: ["oats", "milk", "chia", "eggs"],
      recipeIds: ["porridge", "pudding", "omelette"],
    });
  });

  it("lists the foods, recipes, ingredients and alternatives of phase extras", () => {
    // arrange
    const content = contentWith({
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        phaseExtras: [
          {
            id: "extra",
            phase: "luteal",
            name: "Extra snack",
            time: "21:00",
            items: [
              food("a", "banana"),
              {
                ...recipe("b", "porridge", ["oats"]),
                alternatives: [recipe("c", "pudding", ["chia"])],
              },
            ],
          },
        ],
      },
    });

    // act
    const used = PlacedNutritionIds.usedBy(content);

    // assert
    expect(used).toEqual({
      foodIds: ["banana", "oats", "chia"],
      recipeIds: ["porridge", "pudding"],
    });
  });

  it.each<[string, Nutrition | undefined]>([
    ["no nutrition part", undefined],
    ["no meal plan", {}],
    [
      "no filled meals",
      { mealPlan: { meals: [{ id: "lunch", name: "Lunch", time: "12:30" }] } },
    ],
  ])("lists nothing for a content with %s", (_case, nutrition) => {
    // act
    const used = PlacedNutritionIds.usedBy(contentWith(nutrition));

    // assert
    expect(used).toEqual({ foodIds: [], recipeIds: [] });
  });
});
