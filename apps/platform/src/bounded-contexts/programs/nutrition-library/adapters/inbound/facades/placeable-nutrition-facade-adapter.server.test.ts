import { describe, expect, it } from "vitest";

import {
  Food,
  Recipe,
  type Allergen,
  type ListPlaceableNutritionResult,
  type ListPlaceableNutritionUseCase,
  type NutritionOwnership,
  type FoodsReference,
  type NutritionOwnershipQuestion,
  type ReadFoodAllergensByIdsUseCase,
  type ReadFoodAllergensUseCase,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { PlaceableNutritionFacadeAdapter } from "./placeable-nutrition-facade-adapter.server";

const AT = new Date("2026-10-14T09:00:00.000Z");
const COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000001";
const OATS_ID = "f0000000-0000-4000-8000-000000000001";
const ARCHIVED_MILK_ID = "f0000000-0000-4000-8000-000000000002";
const PORRIDGE_ID = "e0000000-0000-4000-8000-000000000001";

const OATS = Food.reconstitute({
  id: OATS_ID,
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Oats",
  category: "carb",
  icon: "grain",
  kcal: 389,
  protein: 16.9,
  carb: 66.3,
  fat: 6.9,
  defaultPortionGrams: 40,
  tagIds: ["nu-fibre"],
  allergens: ["gluten"],
  archivedAt: null,
  createdAt: AT,
  updatedAt: AT,
});

const ARCHIVED_MILK = Food.reconstitute({
  id: ARCHIVED_MILK_ID,
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Whole milk",
  category: "protein",
  icon: "dairy",
  kcal: 64,
  protein: 3.3,
  carb: 4.7,
  fat: 3.6,
  defaultPortionGrams: 200,
  tagIds: [],
  allergens: ["milk"],
  archivedAt: AT,
  createdAt: AT,
  updatedAt: AT,
});

const PORRIDGE = Recipe.reconstitute({
  id: PORRIDGE_ID,
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Porridge",
  ingredients: [
    { foodId: OATS_ID, grams: 40, method: "boiled" },
    { foodId: ARCHIVED_MILK_ID, grams: 200, method: "raw" },
  ],
  prepMinutes: 5,
  cookMinutes: 10,
  instructions: "Simmer the oats in the milk.",
  icon: "pot",
  mealRoleIds: ["mt-breakfast", "mt-snack"],
  tagIds: ["di-vegetarian"],
  photo: { photoId: "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b" },
  archivedAt: null,
  createdAt: AT,
  updatedAt: AT,
});

const LISTING: ListPlaceableNutritionResult = {
  foods: [OATS],
  recipes: [
    {
      recipe: PORRIDGE,
      ingredients: [
        { food: OATS, grams: 40, method: "boiled" },
        { food: ARCHIVED_MILK, grams: 200, method: "raw" },
      ],
    },
  ],
  mealTimeTags: [
    { id: "mt-breakfast", family: "meal-time", label: "Breakfast", order: 1 },
    { id: "mt-lunch", family: "meal-time", label: "Lunch", order: 2 },
  ],
};

const NOTHING: ListPlaceableNutritionResult = {
  foods: [],
  recipes: [],
  mealTimeTags: [],
};

type Collaborators = {
  listing: ListPlaceableNutritionResult;
  hers: boolean;
};

function placeableNutritionFacadeAdapterOver({ listing, hers }: Collaborators) {
  const listedFor: string[] = [];
  const questions: NutritionOwnershipQuestion[] = [];
  const allergensAskedOf: FoodsReference[] = [];
  const allergensAskedByIds: (readonly string[])[] = [];
  let unitsOfWorkOpened = 0;
  let unitsOfWorkOpenWhenAsked = 0;
  const listPlaceableNutritionUseCase = {
    execute: async (ownerAccountId: string) => {
      listedFor.push(ownerAccountId);
      unitsOfWorkOpenWhenAsked = unitsOfWorkOpened;

      return listing;
    },
  } as unknown as ListPlaceableNutritionUseCase;
  const nutritionOwnership = {
    ownsAll: async (question: NutritionOwnershipQuestion) => {
      questions.push(question);
      unitsOfWorkOpenWhenAsked = unitsOfWorkOpened;

      return hers;
    },
  } as unknown as NutritionOwnership;
  const readFoodAllergensUseCase = {
    execute: async (reference: FoodsReference) => {
      allergensAskedOf.push(reference);
      unitsOfWorkOpenWhenAsked = unitsOfWorkOpened;

      return [
        { foodId: OATS_ID, allergens: ["gluten"] },
        { foodId: ARCHIVED_MILK_ID, allergens: null },
      ];
    },
  } as unknown as ReadFoodAllergensUseCase;
  const readFoodAllergensByIdsUseCase = {
    execute: async (foodIds: readonly string[]) => {
      allergensAskedByIds.push(foodIds);
      unitsOfWorkOpenWhenAsked = unitsOfWorkOpened;

      return [{ foodId: OATS_ID, allergens: ["gluten"] }];
    },
  } as unknown as ReadFoodAllergensByIdsUseCase;
  const unitOfWork: UnitOfWork = async (work) => {
    unitsOfWorkOpened += 1;

    return work();
  };

  return {
    placeableNutritionFacadeAdapter: new PlaceableNutritionFacadeAdapter({
      listPlaceableNutritionUseCase,
      nutritionOwnership,
      readFoodAllergensUseCase,
      readFoodAllergensByIdsUseCase,
      unitOfWork,
    }),
    listedFor,
    questions,
    allergensAskedOf,
    allergensAskedByIds,
    unitsOfWorkOpened: () => unitsOfWorkOpened,
    unitsOfWorkOpenWhenAsked: () => unitsOfWorkOpenWhenAsked,
  };
}

describe("PlaceableNutritionFacadeAdapter", () => {
  describe("listPlaceable", () => {
    it("answers the coach's foods, her recipes with each ingredient's name and values per 100 g, and the Meal-time tags", async () => {
      // arrange
      const { placeableNutritionFacadeAdapter, listedFor } =
        placeableNutritionFacadeAdapterOver({ listing: LISTING, hers: true });

      // act
      const placeable =
        await placeableNutritionFacadeAdapter.listPlaceable(COACH_ACCOUNT_ID);

      // assert
      expect(placeable).toEqual({
        foods: [
          {
            foodId: OATS_ID,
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
            recipeId: PORRIDGE_ID,
            name: "Porridge",
            icon: "pot",
            prepMinutes: 5,
            cookMinutes: 10,
            instructions: "Simmer the oats in the milk.",
            tagIds: ["mt-breakfast", "mt-snack", "di-vegetarian"],
            ingredients: [
              {
                foodId: OATS_ID,
                name: "Oats",
                grams: 40,
                method: "boiled",
                kcal: 389,
                protein: 16.9,
                carb: 66.3,
                fat: 6.9,
                allergens: ["gluten"],
              },
              {
                foodId: ARCHIVED_MILK_ID,
                name: "Whole milk",
                grams: 200,
                method: "raw",
                kcal: 64,
                protein: 3.3,
                carb: 4.7,
                fat: 3.6,
                allergens: ["milk"],
              },
            ],
          },
        ],
        mealTimeTags: [
          { id: "mt-breakfast", label: "Breakfast" },
          { id: "mt-lunch", label: "Lunch" },
        ],
      });
      expect(listedFor).toEqual([COACH_ACCOUNT_ID]);
    });

    it.each<{
      food: string;
      allergens: Allergen[] | null;
      archivedAt: Date | null;
    }>([
      { food: "an unchecked food", allergens: null, archivedAt: null },
      { food: "a checked food without any", allergens: [], archivedAt: null },
      {
        food: "a food with some",
        allergens: ["gluten", "milk"],
        archivedAt: null,
      },
      { food: "an archived food", allergens: ["gluten"], archivedAt: AT },
      { food: "an unchecked archived food", allergens: null, archivedAt: AT },
    ])(
      "gives a recipe's ingredient the allergens of $food",
      async ({ allergens, archivedAt }) => {
        // arrange
        const food = Food.reconstitute({
          ...OATS.toSnapshot(),
          allergens,
          archivedAt,
        });
        const { placeableNutritionFacadeAdapter } =
          placeableNutritionFacadeAdapterOver({
            listing: {
              ...NOTHING,
              recipes: [
                {
                  recipe: PORRIDGE,
                  ingredients: [{ food, grams: 40, method: "boiled" }],
                },
              ],
            },
            hers: true,
          });

        // act
        const { recipes } =
          await placeableNutritionFacadeAdapter.listPlaceable(COACH_ACCOUNT_ID);

        // assert
        expect(recipes).toEqual([
          expect.objectContaining({
            ingredients: [expect.objectContaining({ allergens })],
          }),
        ]);
      },
    );

    it("reads inside a unit of work, so it joins the caller's", async () => {
      // arrange
      const {
        placeableNutritionFacadeAdapter,
        unitsOfWorkOpened,
        unitsOfWorkOpenWhenAsked,
      } = placeableNutritionFacadeAdapterOver({ listing: NOTHING, hers: true });

      // act
      await placeableNutritionFacadeAdapter.listPlaceable(COACH_ACCOUNT_ID);

      // assert
      expect(unitsOfWorkOpened()).toBe(1);
      expect(unitsOfWorkOpenWhenAsked()).toBe(1);
    });
  });

  describe("allergensOfFoods", () => {
    it("asks what the coach's foods hold as their owner, inside a unit of work", async () => {
      // arrange
      const {
        placeableNutritionFacadeAdapter,
        allergensAskedOf,
        unitsOfWorkOpenWhenAsked,
      } = placeableNutritionFacadeAdapterOver({ listing: NOTHING, hers: true });

      // act
      const allergens = await placeableNutritionFacadeAdapter.allergensOfFoods({
        coachAccountId: COACH_ACCOUNT_ID,
        foodIds: [OATS_ID, ARCHIVED_MILK_ID],
      });

      // assert
      expect(allergens).toEqual([
        { foodId: OATS_ID, allergens: ["gluten"] },
        { foodId: ARCHIVED_MILK_ID, allergens: null },
      ]);
      expect(allergensAskedOf).toEqual([
        {
          ownerAccountId: COACH_ACCOUNT_ID,
          foodIds: [OATS_ID, ARCHIVED_MILK_ID],
        },
      ]);
      expect(unitsOfWorkOpenWhenAsked()).toBe(1);
    });
  });

  describe("allergensOfFoodsByIds", () => {
    it("asks what the named foods hold without an owner, inside a unit of work", async () => {
      // arrange
      const {
        placeableNutritionFacadeAdapter,
        allergensAskedOf,
        allergensAskedByIds,
        unitsOfWorkOpenWhenAsked,
      } = placeableNutritionFacadeAdapterOver({ listing: NOTHING, hers: true });

      // act
      const allergens =
        await placeableNutritionFacadeAdapter.allergensOfFoodsByIds([
          OATS_ID,
          ARCHIVED_MILK_ID,
        ]);

      // assert
      expect(allergens).toEqual([{ foodId: OATS_ID, allergens: ["gluten"] }]);
      expect(allergensAskedByIds).toEqual([[OATS_ID, ARCHIVED_MILK_ID]]);
      expect(allergensAskedOf).toEqual([]);
      expect(unitsOfWorkOpenWhenAsked()).toBe(1);
    });
  });

  describe("ownsAll", () => {
    it.each([true, false])(
      "asks whether the foods and recipes are the coach's as their owner and answers %s",
      async (hers) => {
        // arrange
        const { placeableNutritionFacadeAdapter, questions } =
          placeableNutritionFacadeAdapterOver({ listing: NOTHING, hers });

        // act
        const answer = await placeableNutritionFacadeAdapter.ownsAll({
          coachAccountId: COACH_ACCOUNT_ID,
          foodIds: [OATS_ID, ARCHIVED_MILK_ID],
          recipeIds: [PORRIDGE_ID],
        });

        // assert
        expect(answer).toBe(hers);
        expect(questions).toEqual([
          {
            ownerAccountId: COACH_ACCOUNT_ID,
            foodIds: [OATS_ID, ARCHIVED_MILK_ID],
            recipeIds: [PORRIDGE_ID],
          },
        ]);
      },
    );

    it("asks inside a unit of work, so it joins the caller's", async () => {
      // arrange
      const {
        placeableNutritionFacadeAdapter,
        unitsOfWorkOpened,
        unitsOfWorkOpenWhenAsked,
      } = placeableNutritionFacadeAdapterOver({ listing: NOTHING, hers: true });

      // act
      await placeableNutritionFacadeAdapter.ownsAll({
        coachAccountId: COACH_ACCOUNT_ID,
        foodIds: [OATS_ID],
        recipeIds: [PORRIDGE_ID],
      });

      // assert
      expect(unitsOfWorkOpened()).toBe(1);
      expect(unitsOfWorkOpenWhenAsked()).toBe(1);
    });
  });
});
