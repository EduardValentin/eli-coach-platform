import { describe, expect, it } from "vitest";

import {
  DEFAULT_FOOD_SORT_KEY,
  FOOD_SORT_DEFAULT_DIRECTIONS,
  FoodSelection,
  sortFoods,
  type FoodListingItem,
  type FoodSortKey,
} from "./food-listing";

const almonds: FoodListingItem = {
  name: "Almonds",
  category: "fat",
  kcal: 579,
  protein: 21,
  carb: 22,
  fat: 50,
};
const chicken: FoodListingItem = {
  name: "Chicken",
  category: "protein",
  kcal: 165,
  protein: 31,
  carb: 0,
  fat: 3.6,
};
const lentils: FoodListingItem = {
  name: "Lentils",
  category: "legume",
  kcal: 116,
  protein: 9,
  carb: 20,
  fat: 0.4,
};
const tofu: FoodListingItem = {
  name: "Tofu",
  category: "protein",
  kcal: 116,
  protein: 12,
  carb: 2,
  fat: 7,
};
const library = [tofu, chicken, almonds, lentils];

function namesOf(items: readonly FoodListingItem[]): string[] {
  return items.map(({ name }) => name);
}

function matchedNames(selection: FoodSelection): string[] {
  return namesOf(library.filter((food) => selection.matches(food)));
}

describe("FoodSelection", () => {
  it("matches every food when nothing is chosen", () => {
    const selection = FoodSelection.none();

    expect(matchedNames(selection)).toEqual(namesOf(library));
    expect(selection.isActive()).toBe(false);
  });

  it("is not active for a search of only spaces", () => {
    const selection = FoodSelection.none().withQuery("  ");

    expect(selection.isActive()).toBe(false);
    expect(matchedNames(selection)).toEqual(namesOf(library));
  });

  it("is active with a category or a search", () => {
    expect(FoodSelection.none().withCategoryToggled("fat").isActive()).toBe(
      true,
    );
    expect(FoodSelection.none().withQuery("tofu").isActive()).toBe(true);
  });

  it("drops unknown categories when parsed", () => {
    const selection = FoodSelection.parse({
      categories: ["protein", "nonsense"],
      query: "",
    });

    expect(selection.categories).toEqual(["protein"]);
  });

  it("keeps parsed categories in vocabulary order, each once", () => {
    const selection = FoodSelection.parse({
      categories: ["fat", "protein", "fat"],
      query: "tofu",
    });

    expect(selection.categories).toEqual(["protein", "fat"]);
    expect(selection.query).toBe("tofu");
  });

  it("matches a food in any of the chosen categories", () => {
    const selection = FoodSelection.parse({
      categories: ["protein", "fat"],
      query: "",
    });

    expect(matchedNames(selection)).toEqual(["Tofu", "Chicken", "Almonds"]);
  });

  it("matches only foods that satisfy both the category and the search", () => {
    const selection = FoodSelection.parse({
      categories: ["protein"],
      query: "o",
    });

    expect(matchedNames(selection)).toEqual(["Tofu"]);
  });

  it("counts each category under the search alone", () => {
    const selection = FoodSelection.parse({ categories: ["fat"], query: "o" });

    expect(selection.countsByCategory(library)).toEqual({
      protein: 1,
      carb: 0,
      fat: 1,
      legume: 0,
      extra: 0,
      seasoning: 0,
    });
  });

  it("toggles a category on and off, keeping the search", () => {
    const chosen = FoodSelection.none()
      .withQuery("tofu")
      .withCategoryToggled("protein");
    const cleared = chosen.withCategoryToggled("protein");

    expect(chosen.categories).toEqual(["protein"]);
    expect(cleared.categories).toEqual([]);
    expect(cleared.query).toBe("tofu");
  });

  it("keeps toggled categories in vocabulary order", () => {
    const selection = FoodSelection.none()
      .withCategoryToggled("fat")
      .withCategoryToggled("protein");

    expect(selection.categories).toEqual(["protein", "fat"]);
  });
});

describe("sortFoods", () => {
  it("orders by name A to Z by default", () => {
    const sorted = sortFoods(library, {
      key: DEFAULT_FOOD_SORT_KEY,
      direction: FOOD_SORT_DEFAULT_DIRECTIONS[DEFAULT_FOOD_SORT_KEY],
    });

    expect(namesOf(sorted)).toEqual(["Almonds", "Chicken", "Lentils", "Tofu"]);
  });

  it("orders by name Z to A", () => {
    const sorted = sortFoods(library, { key: "name", direction: "desc" });

    expect(namesOf(sorted)).toEqual(["Tofu", "Lentils", "Chicken", "Almonds"]);
  });

  it("keeps equal values in name order in both directions", () => {
    const lowestFirst = sortFoods(library, { key: "kcal", direction: "asc" });
    const highestFirst = sortFoods(library, { key: "kcal", direction: "desc" });

    expect(namesOf(lowestFirst)).toEqual([
      "Lentils",
      "Tofu",
      "Chicken",
      "Almonds",
    ]);
    expect(namesOf(highestFirst)).toEqual([
      "Almonds",
      "Chicken",
      "Lentils",
      "Tofu",
    ]);
  });

  it.each<[FoodSortKey, string[]]>([
    ["protein", ["Lentils", "Tofu", "Almonds", "Chicken"]],
    ["carb", ["Chicken", "Tofu", "Lentils", "Almonds"]],
    ["fat", ["Lentils", "Chicken", "Tofu", "Almonds"]],
  ])("orders by %s, lowest first", (key, expected) => {
    expect(namesOf(sortFoods(library, { key, direction: "asc" }))).toEqual(
      expected,
    );
  });

  it("leaves the given foods in their order", () => {
    const foods = [...library];

    sortFoods(foods, { key: "name", direction: "asc" });

    expect(foods).toEqual(library);
  });
});
