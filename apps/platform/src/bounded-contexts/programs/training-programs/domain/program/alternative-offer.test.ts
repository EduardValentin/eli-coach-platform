import { describe, expect, it } from "vitest";

import { AlternativeOffer } from "./alternative-offer";
import type { ClientAllergens } from "./client-allergens-port";
import type { PlacedAlternative, PlacedItem } from "./meal-filling";
import type { ProgramContent } from "./program-content";

const PER_100G = { kcal: 100, protein: 5, carb: 15, fat: 2 };

function alternativeOf(id: string, ...foodIds: string[]): PlacedAlternative {
  return {
    id,
    kind: "recipe",
    recipeId: `recipe-${id}`,
    name: id,
    icon: null,
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "",
    ingredients: foodIds.map((foodId) => ({
      foodId,
      name: foodId,
      grams: 100,
      method: "raw",
      per100g: PER_100G,
    })),
  };
}

function contentPlacing(...items: PlacedItem[]): ProgramContent {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks: [] },
    nutritionNotes: "",
    lifestyleNotes: "",
    nutrition: {
      mealPlan: {
        meals: [
          { id: "lunch", name: "Lunch", time: "12:30" },
          { id: "dinner", name: "Dinner", time: "19:30" },
        ],
        filledMeals: items.map((item, index) => ({
          day: "mon",
          mealId: index === 0 ? "lunch" : "dinner",
          items: [item],
        })),
      },
    },
  };
}

const CONTENT = contentPlacing(
  {
    ...alternativeOf("porridge", "oats"),
    alternatives: [
      alternativeOf("rice-bowl", "rice"),
      alternativeOf("tahini-bowl", "rice", "tahini"),
      alternativeOf("stock-soup", "rice", "stock"),
    ],
  },
  {
    ...alternativeOf("salad", "lettuce"),
    alternatives: [alternativeOf("new-food-bowl", "new-food")],
  },
);
const FOOD_ALLERGENS = { rice: [], tahini: ["sesame"], stock: null };

function offeredTo(clientAllergens: ClientAllergens): string[] {
  return [
    ...AlternativeOffer.offeredIn(CONTENT, {
      clientAllergens,
      foodAllergens: FOOD_ALLERGENS,
    }),
  ];
}

describe("AlternativeOffer.offeredIn", () => {
  it.each(["not-asked", "none"] as const)(
    "offers every alternative, unchecked foods included, when allergies are %s",
    (status) => {
      expect(offeredTo({ status })).toEqual([
        "rice-bowl",
        "tahini-bowl",
        "stock-soup",
        "new-food-bowl",
      ]);
    },
  );

  it("offers only the alternatives whose foods are all checked and free of the client's allergens", () => {
    expect(
      offeredTo({ status: "recorded", known: ["sesame"], inOwnWords: [] }),
    ).toEqual(["rice-bowl"]);
  });

  it("offers a checked alternative that holds only allergens the client does not have", () => {
    expect(
      offeredTo({ status: "recorded", known: ["milk"], inOwnWords: [] }),
    ).toEqual(["rice-bowl", "tahini-bowl"]);
  });

  it("is not changed by the allergies written in the client's own words", () => {
    expect(
      offeredTo({
        status: "recorded",
        known: ["sesame"],
        inOwnWords: ["rice"],
      }),
    ).toEqual(["rice-bowl"]);
  });

  it("offers nothing in a version without nutrition", () => {
    const { nutrition: _nutrition, ...content } = CONTENT;

    expect(
      AlternativeOffer.offeredIn(content, {
        clientAllergens: { status: "none" },
        foodAllergens: {},
      }).size,
    ).toBe(0);
  });
});

describe("AlternativeOffer.foodIdsIn", () => {
  it("lists the foods of the alternatives only, each once", () => {
    const content = contentPlacing(
      {
        ...alternativeOf("porridge", "oats"),
        alternatives: [
          alternativeOf("rice-bowl", "rice"),
          alternativeOf("tahini-bowl", "rice", "tahini"),
        ],
      },
      {
        id: "item-banana",
        kind: "food",
        foodId: "banana",
        name: "Banana",
        icon: "fruit",
        grams: 120,
        per100g: PER_100G,
      },
    );

    expect(AlternativeOffer.foodIdsIn(content)).toEqual(["rice", "tahini"]);
  });
});
