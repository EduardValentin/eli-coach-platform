import { describe, expect, it } from "vitest";

import {
  DEFAULT_RECIPE_SORT_KEY,
  RECIPE_CALORIE_BANDS,
  RECIPE_FILTER_TAG_FAMILIES,
  RECIPE_SORT_DEFAULT_DIRECTIONS,
  RecipeSelection,
  sortRecipes,
  type RecipeCalorieBand,
  type RecipeListingItem,
} from "./recipe-listing";

const vocabulary = [
  { id: "mt-breakfast", family: "meal-time" },
  { id: "mt-lunch", family: "meal-time" },
  { id: "cp-follicular", family: "cycle-phase" },
  { id: "nu-iron", family: "nutrient" },
  { id: "di-vegetarian", family: "dietary" },
] as const;

const avocadoToast: RecipeListingItem = {
  name: "Avocado toast",
  tagIds: ["mt-breakfast", "di-vegetarian"],
  macros: { kcal: 200 },
  totalMinutes: 10,
};
const chickenBowl: RecipeListingItem = {
  name: "Chicken bowl",
  tagIds: ["mt-lunch"],
  macros: { kcal: 500 },
  totalMinutes: 25,
};
const oatPorridge: RecipeListingItem = {
  name: "Oat porridge",
  tagIds: ["mt-breakfast", "cp-follicular"],
  macros: { kcal: 201 },
  totalMinutes: 10,
};
const tofuCurry: RecipeListingItem = {
  name: "Tofu curry",
  tagIds: ["mt-lunch", "di-vegetarian"],
  macros: { kcal: 600 },
  totalMinutes: 40,
};
const library = [tofuCurry, oatPorridge, chickenBowl, avocadoToast];

function namesOf(items: readonly RecipeListingItem[]): string[] {
  return items.map(({ name }) => name);
}

function matchedNames(selection: RecipeSelection): string[] {
  return namesOf(library.filter((recipe) => selection.matches(recipe)));
}

function selectionWithTags(...tagIds: string[]): RecipeSelection {
  return RecipeSelection.parse(
    { tagIds, calorieBand: null, query: "" },
    vocabulary,
  );
}

describe("recipe filter vocabulary", () => {
  it("offers every tag family but nutrient", () => {
    expect(RECIPE_FILTER_TAG_FAMILIES).toEqual([
      "meal-time",
      "cycle-phase",
      "dietary",
    ]);
  });

  it("offers the calorie bands from none to widest", () => {
    expect(RECIPE_CALORIE_BANDS).toEqual(["any", "200", "500", "600"]);
  });
});

describe("RecipeSelection", () => {
  it("matches every recipe when nothing is chosen", () => {
    const selection = RecipeSelection.none();

    expect(matchedNames(selection)).toEqual(namesOf(library));
    expect(selection.isActive()).toBe(false);
  });

  it("is not active for a search of only spaces", () => {
    const selection = RecipeSelection.none().withQuery("  ");

    expect(selection.isActive()).toBe(false);
    expect(matchedNames(selection)).toEqual(namesOf(library));
  });

  it("is active with a tag, a calorie band or a search", () => {
    const none = RecipeSelection.none();

    expect(none.withTagToggled("mt-breakfast").isActive()).toBe(true);
    expect(none.withCalorieBand("200").isActive()).toBe(true);
    expect(none.withQuery("tofu").isActive()).toBe(true);
  });

  it("drops nutrient, empty and unknown tags when parsed", () => {
    const selection = selectionWithTags(
      "mt-breakfast",
      "nu-iron",
      "",
      "made-up",
    );

    expect(selection.tagIds).toEqual(["mt-breakfast"]);
  });

  it("keeps parsed tags in vocabulary order, each once", () => {
    const selection = selectionWithTags(
      "di-vegetarian",
      "mt-breakfast",
      "di-vegetarian",
    );

    expect(selection.tagIds).toEqual(["mt-breakfast", "di-vegetarian"]);
  });

  it.each<[string | null, RecipeCalorieBand]>([
    ["500", "500"],
    ["300", "any"],
    [null, "any"],
  ])("parses the calorie band %j as %j", (calorieBand, expected) => {
    const selection = RecipeSelection.parse(
      { tagIds: [], calorieBand, query: "tofu" },
      vocabulary,
    );

    expect(selection.calorieBand).toBe(expected);
    expect(selection.query).toBe("tofu");
  });

  it("matches only recipes that carry every chosen tag across families", () => {
    expect(
      matchedNames(selectionWithTags("mt-breakfast", "di-vegetarian")),
    ).toEqual(["Avocado toast"]);
  });

  it("matches only recipes that carry every chosen tag within a family", () => {
    expect(matchedNames(selectionWithTags("mt-breakfast", "mt-lunch"))).toEqual(
      [],
    );
  });

  it("includes recipes at the calorie limit and leaves out those above", () => {
    const none = RecipeSelection.none();

    expect(matchedNames(none.withCalorieBand("200"))).toEqual([
      "Avocado toast",
    ]);
    expect(matchedNames(none.withCalorieBand("600"))).toEqual(namesOf(library));
  });

  it("matches only recipes that satisfy the tags, the band and the search", () => {
    const selection = selectionWithTags("mt-breakfast")
      .withCalorieBand("500")
      .withQuery("OAT");

    expect(matchedNames(selection)).toEqual(["Oat porridge"]);
  });

  it("counts each tag as if chosen beside the current tags", () => {
    const counts = selectionWithTags("mt-breakfast").countsByTag(library, [
      "mt-breakfast",
      "di-vegetarian",
      "cp-follicular",
      "mt-lunch",
    ]);

    expect(counts).toEqual({
      "mt-breakfast": 2,
      "di-vegetarian": 1,
      "cp-follicular": 1,
      "mt-lunch": 0,
    });
  });

  it("counts tags under the calorie band and the search", () => {
    const tagIds = ["mt-breakfast", "di-vegetarian", "mt-lunch"];
    const none = RecipeSelection.none();

    expect(none.withCalorieBand("200").countsByTag(library, tagIds)).toEqual({
      "mt-breakfast": 1,
      "di-vegetarian": 1,
      "mt-lunch": 0,
    });
    expect(none.withQuery("tofu").countsByTag(library, tagIds)).toEqual({
      "mt-breakfast": 0,
      "di-vegetarian": 1,
      "mt-lunch": 1,
    });
  });

  it("counts calorie bands under the tags, whatever the chosen band", () => {
    const vegetarian = selectionWithTags("di-vegetarian");
    const expected = { any: 2, "200": 1, "500": 1, "600": 2 };

    expect(vegetarian.countsByCalorieBand(library)).toEqual(expected);
    expect(
      vegetarian.withCalorieBand("200").countsByCalorieBand(library),
    ).toEqual(expected);
  });

  it("counts calorie bands under the search", () => {
    const selection = RecipeSelection.none().withQuery("chicken");

    expect(selection.countsByCalorieBand(library)).toEqual({
      any: 1,
      "200": 0,
      "500": 1,
      "600": 1,
    });
  });

  it("toggles a tag on and off, keeping the band and the search", () => {
    const chosen = RecipeSelection.none()
      .withQuery("tofu")
      .withCalorieBand("600")
      .withTagToggled("mt-lunch");
    const cleared = chosen.withTagToggled("mt-lunch");

    expect(chosen.tagIds).toEqual(["mt-lunch"]);
    expect(cleared.tagIds).toEqual([]);
    expect(cleared.calorieBand).toBe("600");
    expect(cleared.query).toBe("tofu");
  });
});

describe("sortRecipes", () => {
  it("starts every key ascending, by name", () => {
    expect(DEFAULT_RECIPE_SORT_KEY).toBe("name");
    expect(RECIPE_SORT_DEFAULT_DIRECTIONS).toEqual({
      name: "asc",
      calories: "asc",
      time: "asc",
    });
  });

  it.each([
    [
      "name",
      "asc",
      ["Avocado toast", "Chicken bowl", "Oat porridge", "Tofu curry"],
    ],
    [
      "name",
      "desc",
      ["Tofu curry", "Oat porridge", "Chicken bowl", "Avocado toast"],
    ],
    [
      "calories",
      "asc",
      ["Avocado toast", "Oat porridge", "Chicken bowl", "Tofu curry"],
    ],
    [
      "calories",
      "desc",
      ["Tofu curry", "Chicken bowl", "Oat porridge", "Avocado toast"],
    ],
    [
      "time",
      "asc",
      ["Avocado toast", "Oat porridge", "Chicken bowl", "Tofu curry"],
    ],
    [
      "time",
      "desc",
      ["Tofu curry", "Chicken bowl", "Avocado toast", "Oat porridge"],
    ],
  ] as const)(
    "orders by %s %s, equal values A to Z",
    (key, direction, expected) => {
      expect(namesOf(sortRecipes(library, { key, direction }))).toEqual(
        expected,
      );
    },
  );

  it("leaves the given recipes in their order", () => {
    const recipes = [...library];

    sortRecipes(recipes, { key: "name", direction: "asc" });

    expect(recipes).toEqual(library);
  });
});
