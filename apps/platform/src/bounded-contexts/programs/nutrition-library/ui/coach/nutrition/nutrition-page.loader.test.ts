import { describe, expect, it, vi } from "vitest";

import {
  type NutritionLibraryFeature,
  nutritionLibraryContext,
} from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/context.server";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";

import { loader } from "./nutrition-page";

const TAGS = [{ id: "mt-breakfast", family: "meal-time", label: "Breakfast" }];
const FOODS = [{ id: "food-oats", name: "Oats" }];
const RECIPES = [{ id: "recipe-porridge", name: "Porridge" }];
const SWAP_GROUPS = [
  { id: "group-grains", name: "Grains", foodIds: ["food-oats"] },
];

describe("nutrition page loader", () => {
  it("reads the coach's foods with the tag vocabulary, her recipe cards and her swap groups together", async () => {
    // arrange
    const listFoods = vi.fn().mockResolvedValue({ foods: FOODS, tags: TAGS });
    const listRecipes = vi.fn().mockResolvedValue({ recipes: RECIPES });
    const listSwapGroups = vi
      .fn()
      .mockResolvedValue({ swapGroups: SWAP_GROUPS });
    const feature = {
      foodLibraryController: { list: listFoods },
      recipeLibraryController: { list: listRecipes },
      swapGroupLibraryController: { list: listSwapGroups },
    } as unknown as NutritionLibraryFeature;
    const args = createRequestArgs({
      contexts: [contextEntry(nutritionLibraryContext, feature)],
      request: new Request("http://localhost/coach/nutrition?tab=recipes"),
    });

    // act
    const library = await loader(args);

    // assert
    expect(library).toEqual({
      foods: FOODS,
      tags: TAGS,
      recipes: RECIPES,
      swapGroups: SWAP_GROUPS,
    });
    expect(listFoods).toHaveBeenCalledWith(args);
    expect(listRecipes).toHaveBeenCalledWith(args);
    expect(listSwapGroups).toHaveBeenCalledWith(args);
  });
});
