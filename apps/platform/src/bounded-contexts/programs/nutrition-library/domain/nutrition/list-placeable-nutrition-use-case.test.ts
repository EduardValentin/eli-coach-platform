import { describe, expect, it } from "vitest";

import { Food, type FoodSnapshot } from "./food";
import type { FoodLibraryPort } from "./food-library-port";
import { ListPlaceableNutritionUseCase } from "./list-placeable-nutrition-use-case";
import type { NutritionTag, NutritionTagsPort } from "./nutrition-tags-port";
import { Recipe, type RecipeSnapshot } from "./recipe";
import { RecipeLibraryReading } from "./recipe-library-reading";
import type { RecipeLibraryPort } from "./recipe-library-port";

const AT = new Date("2026-10-14T09:00:00.000Z");
const COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000001";
const OATS_ID = "f0000000-0000-4000-8000-000000000001";
const MILK_ID = "f0000000-0000-4000-8000-000000000002";
const PORRIDGE_ID = "e0000000-0000-4000-8000-000000000001";
const CURRY_ID = "e0000000-0000-4000-8000-000000000002";

const MEAL_TIME_TAGS: NutritionTag[] = [
  { id: "mt-breakfast", family: "meal-time", label: "Breakfast", order: 1 },
  { id: "mt-lunch", family: "meal-time", label: "Lunch", order: 2 },
  { id: "mt-dinner", family: "meal-time", label: "Dinner", order: 3 },
  { id: "mt-snack", family: "meal-time", label: "Snack", order: 4 },
  { id: "mt-pre-workout", family: "meal-time", label: "Pre-workout", order: 5 },
  {
    id: "mt-post-workout",
    family: "meal-time",
    label: "Post-workout",
    order: 6,
  },
];

const VOCABULARY: NutritionTag[] = [
  ...MEAL_TIME_TAGS,
  { id: "cp-follicular", family: "cycle-phase", label: "Follicular", order: 7 },
  { id: "nu-iron", family: "nutrient", label: "Iron", order: 8 },
  { id: "di-vegan", family: "dietary", label: "Vegan", order: 9 },
];

function food(fields: Partial<FoodSnapshot> & { id: string }): Food {
  return Food.reconstitute({
    ownerAccountId: COACH_ACCOUNT_ID,
    name: "Oats",
    category: "carb",
    icon: "grain",
    kcal: 389,
    protein: 16.9,
    carb: 66.3,
    fat: 6.9,
    defaultPortionGrams: 40,
    tagIds: [],
    allergens: null,
    archivedAt: null,
    createdAt: AT,
    updatedAt: AT,
    ...fields,
  });
}

function recipe(fields: Partial<RecipeSnapshot> & { id: string }): Recipe {
  return Recipe.reconstitute({
    ownerAccountId: COACH_ACCOUNT_ID,
    name: "Porridge",
    ingredients: [],
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "Simmer.",
    icon: "pot",
    mealRoleIds: ["mt-breakfast"],
    tagIds: [],
    photo: null,
    archivedAt: null,
    createdAt: AT,
    updatedAt: AT,
    ...fields,
  });
}

const OATS = food({ id: OATS_ID });
const ARCHIVED_MILK = food({
  id: MILK_ID,
  name: "Whole milk",
  category: "protein",
  icon: "dairy",
  kcal: 64,
  protein: 3.3,
  carb: 4.7,
  fat: 3.6,
  defaultPortionGrams: 200,
  archivedAt: AT,
});
const PORRIDGE = recipe({
  id: PORRIDGE_ID,
  ingredients: [
    { foodId: OATS_ID, grams: 40, method: "boiled" },
    { foodId: MILK_ID, grams: 200, method: "raw" },
  ],
});
const ARCHIVED_CURRY = recipe({
  id: CURRY_ID,
  name: "Curry",
  ingredients: [{ foodId: OATS_ID, grams: 60, method: "boiled" }],
  archivedAt: AT,
});

type Library = { foods: Food[]; recipes: Recipe[] };

function listPlaceableNutritionUseCaseOver({ foods, recipes }: Library) {
  const foodLibraryPort: Pick<FoodLibraryPort, "list" | "referenced"> = {
    list: async () =>
      foods.filter((stored) => stored.toSnapshot().archivedAt === null),
    referenced: async ({ foodIds }) =>
      foods.filter(({ id }) => foodIds.includes(id)),
  };
  const recipeLibraryPort: Pick<RecipeLibraryPort, "list"> = {
    list: async () =>
      recipes.filter((stored) => stored.toSnapshot().archivedAt === null),
  };
  const nutritionTagsPort: NutritionTagsPort = {
    list: async () => VOCABULARY,
  };

  return new ListPlaceableNutritionUseCase({
    recipeLibraryReading: new RecipeLibraryReading({
      foodLibraryPort,
      recipeLibraryPort,
      nutritionTagsPort,
    }),
  });
}

describe("ListPlaceableNutritionUseCase", () => {
  it("lists a recipe with each ingredient's food, an archived food's name and values per 100 g included", async () => {
    // arrange
    const listPlaceableNutritionUseCase = listPlaceableNutritionUseCaseOver({
      foods: [OATS, ARCHIVED_MILK],
      recipes: [PORRIDGE],
    });

    // act
    const placeable =
      await listPlaceableNutritionUseCase.execute(COACH_ACCOUNT_ID);

    // assert
    expect(placeable.recipes).toEqual([
      {
        recipe: PORRIDGE,
        ingredients: [
          { food: OATS, grams: 40, method: "boiled" },
          { food: ARCHIVED_MILK, grams: 200, method: "raw" },
        ],
      },
    ]);
    expect(placeable.recipes[0]?.ingredients[1]?.food.toSnapshot()).toEqual(
      expect.objectContaining({
        name: "Whole milk",
        kcal: 64,
        protein: 3.3,
        carb: 4.7,
        fat: 3.6,
      }),
    );
  });

  it("lists neither an archived recipe nor an archived food, not even one a listed recipe holds", async () => {
    // arrange
    const listPlaceableNutritionUseCase = listPlaceableNutritionUseCaseOver({
      foods: [OATS, ARCHIVED_MILK],
      recipes: [PORRIDGE, ARCHIVED_CURRY],
    });

    // act
    const placeable =
      await listPlaceableNutritionUseCase.execute(COACH_ACCOUNT_ID);

    // assert
    expect(placeable.foods).toEqual([OATS]);
    expect(placeable.recipes.map(({ recipe: listed }) => listed.id)).toEqual([
      PORRIDGE_ID,
    ]);
  });

  it("leaves out an ingredient whose food the library does not hold, as the recipe's macros count nothing for it", async () => {
    // arrange
    const listPlaceableNutritionUseCase = listPlaceableNutritionUseCaseOver({
      foods: [OATS],
      recipes: [PORRIDGE],
    });

    // act
    const placeable =
      await listPlaceableNutritionUseCase.execute(COACH_ACCOUNT_ID);

    // assert
    expect(placeable.recipes).toEqual([
      {
        recipe: PORRIDGE,
        ingredients: [{ food: OATS, grams: 40, method: "boiled" }],
      },
    ]);
  });

  it("reads the library of the coach it is asked for", async () => {
    // arrange
    const asked: string[] = [];
    const recipeLibraryReading = new RecipeLibraryReading({
      foodLibraryPort: {
        list: async (ownerAccountId) => {
          asked.push(ownerAccountId);

          return [];
        },
        referenced: async ({ ownerAccountId }) => {
          asked.push(ownerAccountId);

          return [ARCHIVED_MILK];
        },
      },
      recipeLibraryPort: {
        list: async (ownerAccountId) => {
          asked.push(ownerAccountId);

          return [PORRIDGE];
        },
      },
      nutritionTagsPort: { list: async () => VOCABULARY },
    });
    const listPlaceableNutritionUseCase = new ListPlaceableNutritionUseCase({
      recipeLibraryReading,
    });

    // act
    await listPlaceableNutritionUseCase.execute(COACH_ACCOUNT_ID);

    // assert
    expect(asked).toEqual([
      COACH_ACCOUNT_ID,
      COACH_ACCOUNT_ID,
      COACH_ACCOUNT_ID,
    ]);
  });

  it("lists exactly the six Meal-time tags, in their stored order", async () => {
    // arrange
    const listPlaceableNutritionUseCase = listPlaceableNutritionUseCaseOver({
      foods: [],
      recipes: [],
    });

    // act
    const placeable =
      await listPlaceableNutritionUseCase.execute(COACH_ACCOUNT_ID);

    // assert
    expect(placeable.mealTimeTags).toEqual(MEAL_TIME_TAGS);
  });
});
