import { describe, expect, it } from "vitest";

import {
  Food,
  Recipe,
  type FoodLibraryPort,
  type ListPlaceableNutritionResult,
  type ListPlaceableNutritionUseCase,
  type RecipeLibraryPort,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { PlaceableNutritionFacadeAdapter } from "./placeable-nutrition-facade-adapter.server";

const AT = new Date("2026-10-14T09:00:00.000Z");
const COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000001";
const OTHER_COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000002";
const OATS_ID = "f0000000-0000-4000-8000-000000000001";
const ARCHIVED_MILK_ID = "f0000000-0000-4000-8000-000000000002";
const OTHER_COACHS_RICE_ID = "f0000000-0000-4000-8000-000000000003";
const PORRIDGE_ID = "e0000000-0000-4000-8000-000000000001";
const ARCHIVED_CURRY_ID = "e0000000-0000-4000-8000-000000000002";
const OTHER_COACHS_STEW_ID = "e0000000-0000-4000-8000-000000000003";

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

const FOOD_OWNERS = new Map([
  [OATS_ID, COACH_ACCOUNT_ID],
  [ARCHIVED_MILK_ID, COACH_ACCOUNT_ID],
  [OTHER_COACHS_RICE_ID, OTHER_COACH_ACCOUNT_ID],
]);

const RECIPE_OWNERS = new Map([
  [PORRIDGE_ID, COACH_ACCOUNT_ID],
  [ARCHIVED_CURRY_ID, COACH_ACCOUNT_ID],
  [OTHER_COACHS_STEW_ID, OTHER_COACH_ACCOUNT_ID],
]);

const STORED_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function ownedAmong(ownerOf: ReadonlyMap<string, string>) {
  return async (ownerAccountId: string, ids: readonly string[]) => {
    if (!ids.every((id) => STORED_ID.test(id))) {
      throw new Error("invalid input syntax for type uuid");
    }

    return [...new Set(ids)].filter((id) => ownerOf.get(id) === ownerAccountId);
  };
}

function placeableNutritionFacadeAdapterOver(
  listing: ListPlaceableNutritionResult,
) {
  const listedFor: string[] = [];
  let unitsOfWorkOpened = 0;
  let unitsOfWorkOpenWhenAsked = 0;
  const asked = () => {
    unitsOfWorkOpenWhenAsked = unitsOfWorkOpened;
  };
  const listPlaceableNutritionUseCase = {
    execute: async (ownerAccountId: string) => {
      listedFor.push(ownerAccountId);
      asked();

      return listing;
    },
  } as unknown as ListPlaceableNutritionUseCase;
  const ownedFoodIds = ownedAmong(FOOD_OWNERS);
  const ownedRecipeIds = ownedAmong(RECIPE_OWNERS);
  const foodLibraryPort: Pick<FoodLibraryPort, "ownedIdsAmong"> = {
    ownedIdsAmong: async (ownerAccountId, foodIds) => {
      asked();

      return ownedFoodIds(ownerAccountId, foodIds);
    },
  };
  const recipeLibraryPort: Pick<RecipeLibraryPort, "ownedIdsAmong"> = {
    ownedIdsAmong: async (ownerAccountId, recipeIds) => {
      asked();

      return ownedRecipeIds(ownerAccountId, recipeIds);
    },
  };
  const unitOfWork: UnitOfWork = async (work) => {
    unitsOfWorkOpened += 1;

    return work();
  };

  return {
    placeableNutritionFacadeAdapter: new PlaceableNutritionFacadeAdapter({
      listPlaceableNutritionUseCase,
      foodLibraryPort,
      recipeLibraryPort,
      unitOfWork,
    }),
    listedFor,
    unitsOfWorkOpened: () => unitsOfWorkOpened,
    unitsOfWorkOpenWhenAsked: () => unitsOfWorkOpenWhenAsked,
  };
}

describe("PlaceableNutritionFacadeAdapter", () => {
  describe("listPlaceable", () => {
    it("answers the coach's foods, her recipes with each ingredient's name and values per 100 g, and the Meal-time tags", async () => {
      // arrange
      const { placeableNutritionFacadeAdapter, listedFor } =
        placeableNutritionFacadeAdapterOver(LISTING);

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

    it("reads inside a unit of work, so it joins the caller's", async () => {
      // arrange
      const {
        placeableNutritionFacadeAdapter,
        unitsOfWorkOpened,
        unitsOfWorkOpenWhenAsked,
      } = placeableNutritionFacadeAdapterOver(NOTHING);

      // act
      await placeableNutritionFacadeAdapter.listPlaceable(COACH_ACCOUNT_ID);

      // assert
      expect(unitsOfWorkOpened()).toBe(1);
      expect(unitsOfWorkOpenWhenAsked()).toBe(1);
    });
  });

  describe("ownsAll", () => {
    it("answers yes when every food and recipe is hers, archived ones included", async () => {
      // arrange
      const { placeableNutritionFacadeAdapter } =
        placeableNutritionFacadeAdapterOver(NOTHING);

      // act
      const hers = await placeableNutritionFacadeAdapter.ownsAll({
        coachAccountId: COACH_ACCOUNT_ID,
        foodIds: [OATS_ID, ARCHIVED_MILK_ID],
        recipeIds: [PORRIDGE_ID, ARCHIVED_CURRY_ID],
      });

      // assert
      expect(hers).toBe(true);
    });

    it("answers yes for a food and a recipe named more than once", async () => {
      // arrange
      const { placeableNutritionFacadeAdapter } =
        placeableNutritionFacadeAdapterOver(NOTHING);

      // act
      const hers = await placeableNutritionFacadeAdapter.ownsAll({
        coachAccountId: COACH_ACCOUNT_ID,
        foodIds: [OATS_ID, OATS_ID],
        recipeIds: [PORRIDGE_ID, PORRIDGE_ID],
      });

      // assert
      expect(hers).toBe(true);
    });

    it("answers yes when nothing is named", async () => {
      // arrange
      const { placeableNutritionFacadeAdapter } =
        placeableNutritionFacadeAdapterOver(NOTHING);

      // act
      const hers = await placeableNutritionFacadeAdapter.ownsAll({
        coachAccountId: COACH_ACCOUNT_ID,
        foodIds: [],
        recipeIds: [],
      });

      // assert
      expect(hers).toBe(true);
    });

    it.each([
      {
        named: "one food is another coach's",
        foodIds: [OATS_ID, OTHER_COACHS_RICE_ID],
        recipeIds: [PORRIDGE_ID],
      },
      {
        named: "one recipe is another coach's",
        foodIds: [OATS_ID],
        recipeIds: [PORRIDGE_ID, OTHER_COACHS_STEW_ID],
      },
      {
        named: "one food is in no library",
        foodIds: ["f0000000-0000-4000-8000-000000000404"],
        recipeIds: [],
      },
      {
        named: "one recipe is in no library",
        foodIds: [],
        recipeIds: ["e0000000-0000-4000-8000-000000000404"],
      },
      {
        named: "a food id is not an id a library could hold",
        foodIds: [OATS_ID, "oats"],
        recipeIds: [],
      },
      {
        named: "a recipe id is not an id a library could hold",
        foodIds: [],
        recipeIds: [PORRIDGE_ID, ""],
      },
    ])("answers no when $named", async ({ foodIds, recipeIds }) => {
      // arrange
      const { placeableNutritionFacadeAdapter } =
        placeableNutritionFacadeAdapterOver(NOTHING);

      // act
      const hers = await placeableNutritionFacadeAdapter.ownsAll({
        coachAccountId: COACH_ACCOUNT_ID,
        foodIds,
        recipeIds,
      });

      // assert
      expect(hers).toBe(false);
    });

    it("asks inside a unit of work, so it joins the caller's", async () => {
      // arrange
      const {
        placeableNutritionFacadeAdapter,
        unitsOfWorkOpened,
        unitsOfWorkOpenWhenAsked,
      } = placeableNutritionFacadeAdapterOver(NOTHING);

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
