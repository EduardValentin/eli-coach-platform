import { describe, expect, it, vi } from "vitest";

import { Food } from "./food";
import type { FoodsReference } from "./food-library-port";
import type { NutritionTag } from "./nutrition-tags-port";
import { Recipe } from "./recipe";
import { RecipeLibraryReading } from "./recipe-library-reading";

const AT = new Date("2026-10-14T09:00:00.000Z");
const COACH_ACCOUNT_ID = "coach-account-1";

const TAGS: NutritionTag[] = [
  { id: "mt-breakfast", family: "meal-time", label: "Breakfast", order: 1 },
];

function foodCalled(id: string, archivedAt: Date | null = null): Food {
  return Food.reconstitute({
    id,
    ownerAccountId: COACH_ACCOUNT_ID,
    name: id,
    category: "carb",
    icon: "grain",
    kcal: 100,
    protein: 1,
    carb: 20,
    fat: 1,
    defaultPortionGrams: 100,
    tagIds: [],
    allergens: null,
    archivedAt,
    createdAt: AT,
    updatedAt: AT,
  });
}

function recipeUsing(id: string, foodIds: string[]): Recipe {
  return Recipe.reconstitute({
    id,
    ownerAccountId: COACH_ACCOUNT_ID,
    name: id,
    ingredients: foodIds.map((foodId) => ({
      foodId,
      grams: 50,
      method: "raw",
    })),
    prepMinutes: 0,
    cookMinutes: 0,
    instructions: "",
    icon: null,
    mealRoleIds: [],
    tagIds: [],
    photo: null,
    archivedAt: null,
    createdAt: AT,
    updatedAt: AT,
  });
}

const OATS = foodCalled("food-oats");
const MILK = foodCalled("food-milk");
const ARCHIVED_HONEY = foodCalled("food-honey", AT);
const ARCHIVED_RYE = foodCalled("food-rye", AT);

function recipeLibraryReadingOver(stored: {
  recipes: Recipe[];
  foods: Food[];
}) {
  const recipeLibraryPort = { list: vi.fn(async () => stored.recipes) };
  const foodLibraryPort = {
    list: vi.fn(async () =>
      stored.foods.filter((food) => food.toSnapshot().archivedAt === null),
    ),
    referenced: vi.fn(async ({ foodIds }: FoodsReference) =>
      stored.foods.filter(({ id }) => foodIds.includes(id)),
    ),
  };
  const recipeLibraryReading = new RecipeLibraryReading({
    recipeLibraryPort,
    foodLibraryPort,
    nutritionTagsPort: { list: async () => TAGS },
  });

  return { recipeLibraryReading, recipeLibraryPort, foodLibraryPort };
}

describe("RecipeLibraryReading", () => {
  it("reads the coach's recipes, her active foods, the archived foods a recipe still holds, and the tag vocabulary", async () => {
    // arrange
    const porridge = recipeUsing("recipe-1", ["food-oats", "food-honey"]);
    const shake = recipeUsing("recipe-2", ["food-milk", "food-honey"]);
    const { recipeLibraryReading, recipeLibraryPort, foodLibraryPort } =
      recipeLibraryReadingOver({
        recipes: [porridge, shake],
        foods: [ARCHIVED_HONEY, MILK, OATS, ARCHIVED_RYE],
      });

    // act
    const contents = await recipeLibraryReading.of(COACH_ACCOUNT_ID);

    // assert
    expect(contents).toEqual({
      recipes: [porridge, shake],
      activeFoods: [MILK, OATS],
      archivedFoods: [ARCHIVED_HONEY],
      tags: TAGS,
    });
    expect(recipeLibraryPort.list).toHaveBeenCalledExactlyOnceWith(
      COACH_ACCOUNT_ID,
    );
    expect(foodLibraryPort.list).toHaveBeenCalledExactlyOnceWith(
      COACH_ACCOUNT_ID,
    );
    expect(foodLibraryPort.referenced).toHaveBeenCalledExactlyOnceWith({
      ownerAccountId: COACH_ACCOUNT_ID,
      foodIds: ["food-honey"],
    });
  });

  it("asks for no archived foods when every food her recipes hold is active", async () => {
    // arrange
    const porridge = recipeUsing("recipe-1", ["food-oats", "food-milk"]);
    const { recipeLibraryReading, foodLibraryPort } = recipeLibraryReadingOver({
      recipes: [porridge],
      foods: [MILK, OATS, ARCHIVED_HONEY],
    });

    // act
    const contents = await recipeLibraryReading.of(COACH_ACCOUNT_ID);

    // assert
    expect(contents.archivedFoods).toEqual([]);
    expect(foodLibraryPort.referenced).not.toHaveBeenCalled();
  });
});
