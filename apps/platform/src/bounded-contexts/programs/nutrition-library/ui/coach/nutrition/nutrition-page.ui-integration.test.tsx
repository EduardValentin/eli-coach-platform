// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useParams } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  FoodView,
  NutritionTagView,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  COACH_NUTRITION_PATH,
  COACH_RECIPES_PATH,
  FOOD_EDITOR_ROUTE_SEGMENT,
  NEW_FOOD_PATH,
  NEW_RECIPE_PATH,
  RECIPE_EDITOR_ROUTE_SEGMENT,
  recipePhotoPath,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";
import type { RecipeCardView } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

import NutritionRoute, { shouldRevalidate } from "./nutrition-page";
import { stubBrowserApisOfOverlays } from "~test-support/swap-groups-page";
import { stubMatchMedia } from "~test-support/viewport";

type NutritionLibrary = {
  foods: FoodView[];
  tags: NutritionTagView[];
  recipes: RecipeCardView[];
  swapGroups?: SwapGroupView[];
};

type ShellLoader = () => Promise<null>;

const TAGS: NutritionTagView[] = [
  { id: "mt-breakfast", family: "meal-time", label: "Breakfast" },
  { id: "mt-lunch", family: "meal-time", label: "Lunch" },
  { id: "cp-luteal", family: "cycle-phase", label: "Luteal" },
  { id: "nu-omega3", family: "nutrient", label: "Omega-3" },
  { id: "di-vegetarian", family: "dietary", label: "Vegetarian" },
  { id: "di-vegan", family: "dietary", label: "Vegan" },
];

const CHICKEN: FoodView = {
  id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  name: "Chicken breast",
  category: "protein",
  icon: "poultry",
  kcal: 165,
  protein: 31,
  carb: 0,
  fat: 3.6,
  defaultPortionGrams: 150,
  tagIds: ["di-vegetarian", "mt-lunch"],
  allergens: null,
};

const SALMON: FoodView = {
  id: "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
  name: "Salmon",
  category: "protein",
  icon: "fish",
  kcal: 208,
  protein: 20.42,
  carb: 0,
  fat: 13.42,
  defaultPortionGrams: 120,
  tagIds: [],
  allergens: null,
};

const TWELVE_FOODS: FoodView[] = [
  SALMON,
  foodNamed("Tofu", { category: "protein", kcal: 130 }),
  foodNamed("Rice", { category: "carb", kcal: 130 }),
  foodNamed("Olive oil", { category: "fat", kcal: 884 }),
  foodNamed("Oats", { category: "carb", kcal: 389 }),
  foodNamed("Lentils", { category: "legume", kcal: 116 }),
  foodNamed("Honey", { category: "extra", kcal: 304 }),
  foodNamed("Chickpeas", { category: "legume", kcal: 164 }),
  CHICKEN,
  foodNamed("Brânză de vaci", { category: "protein", kcal: 98 }),
  foodNamed("Black pepper", { category: "seasoning", kcal: 251 }),
  foodNamed("Avocado", { category: "fat", kcal: 160 }),
];

const FIRST_TEN_BY_NAME = [
  "Avocado",
  "Black pepper",
  "Brânză de vaci",
  "Chicken breast",
  "Chickpeas",
  "Honey",
  "Lentils",
  "Oats",
  "Olive oil",
  "Rice",
];

const LAST_TWO_BY_NAME = ["Salmon", "Tofu"];

const PORRIDGE: RecipeCardView = {
  id: "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f",
  name: "Porridge",
  icon: "pot",
  photo: null,
  totalMinutes: 15,
  macros: { kcal: 261, protein: 15, carb: 39, fat: 5 },
  tagIds: ["mt-breakfast", "mt-lunch", "di-vegetarian", "nu-omega3"],
};

const SALMON_BOWL: RecipeCardView = {
  id: "4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a",
  name: "Salmon bowl",
  icon: null,
  photo: null,
  totalMinutes: 0,
  macros: { kcal: 0, protein: 0, carb: 0, fat: 0 },
  tagIds: [],
};

const TWELVE_RECIPES: RecipeCardView[] = [
  recipeNamed("Lamb stew", {
    kcal: 800,
    minutes: 90,
    tagIds: ["cp-luteal"],
  }),
  recipeNamed("Kefir bowl", {
    kcal: 620,
    minutes: 7,
    tagIds: ["mt-breakfast", "di-vegetarian"],
  }),
  recipeNamed("Jacket potato", {
    kcal: 600,
    minutes: 60,
    tagIds: ["mt-lunch", "di-vegan"],
  }),
  recipeNamed("Iced berries", { kcal: 90, minutes: 2, tagIds: ["di-vegan"] }),
  recipeNamed("Halloumi salad", {
    kcal: 510,
    minutes: 15,
    tagIds: ["mt-lunch", "di-vegetarian"],
  }),
  recipeNamed("Green smoothie", {
    kcal: 150,
    minutes: 3,
    tagIds: ["mt-breakfast", "cp-luteal", "nu-omega3", "di-vegan"],
  }),
  recipeNamed("Falafel", {
    kcal: 500,
    minutes: 20,
    tagIds: ["mt-lunch", "di-vegan"],
  }),
  recipeNamed("Egg muffins", {
    kcal: 180,
    minutes: 25,
    tagIds: ["mt-breakfast", "cp-luteal", "di-vegetarian"],
  }),
  recipeNamed("Dal", {
    kcal: 350,
    minutes: 40,
    tagIds: ["mt-lunch", "di-vegan"],
  }),
  recipeNamed("Chicken wrap", {
    kcal: 480,
    minutes: 20,
    tagIds: ["mt-lunch"],
  }),
  recipeNamed("Banana toast", {
    kcal: 201,
    minutes: 5,
    tagIds: ["mt-breakfast", "di-vegetarian"],
  }),
  recipeNamed("Apple oats", {
    kcal: 200,
    minutes: 10,
    tagIds: ["mt-breakfast", "di-vegan"],
  }),
];

const FIRST_TEN_RECIPES_BY_NAME = [
  "Apple oats",
  "Banana toast",
  "Chicken wrap",
  "Dal",
  "Egg muffins",
  "Falafel",
  "Green smoothie",
  "Halloumi salad",
  "Iced berries",
  "Jacket potato",
];

const LAST_TWO_RECIPES_BY_NAME = ["Kefir bowl", "Lamb stew"];

const BOWL_PHOTO_PATH = recipePhotoPath(
  SALMON_BOWL.id,
  "6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c",
);

const LIGHT_RECIPE = recipeNamed("Miso soup", {
  kcal: 90,
  minutes: 10,
  tagIds: [],
});

const SALMON_BOWL_WITH_PHOTO: RecipeCardView = {
  ...SALMON_BOWL,
  photo: { path: BOWL_PHOTO_PATH },
};

beforeAll(() => {
  stubBrowserApisOfOverlays();
  stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("the Foods tab", () => {
  it("names the page and offers a new food", async () => {
    // arrange, act
    await renderLibrary({ foods: [CHICKEN], tags: TAGS, recipes: [] });

    // assert
    expect(
      screen.getByText("Build your food library and recipes."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New food" })).toHaveAttribute(
      "href",
      NEW_FOOD_PATH,
    );
    expect(screen.queryByRole("link", { name: "New recipe" })).toBeNull();
  });

  it("lists every food in the library's order with its category, values per 100 g and tags in the vocabulary's order", async () => {
    // arrange, act
    await renderLibrary({ foods: [CHICKEN, SALMON], tags: TAGS, recipes: [] });

    // assert
    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual([
      "Food",
      "kcal",
      "Protein",
      "Carbs",
      "Fat",
      "Allergens",
      "Swap group",
      "Tags",
      "Actions",
    ]);
    expect(rowTexts()).toEqual([
      [
        "Chicken breastProtein",
        "165",
        "31g",
        "0g",
        "3.6g",
        "Not checked",
        "—",
        "LunchVegetarian",
        "",
      ],
      [
        "SalmonProtein",
        "208",
        "20.42g",
        "0g",
        "13.42g",
        "Not checked",
        "—",
        "",
        "",
      ],
    ]);
  });

  it.each<[string, FoodView["allergens"], string]>([
    ["its allergens by name", ["gluten", "milk"], "Gluten, Milk"],
    ["that it has none", [], "None"],
    ["that nobody has checked it", null, "Not checked"],
  ])("tells her %s", async (_case, allergens, shown) => {
    // arrange, act
    await renderLibrary({
      foods: [{ ...CHICKEN, allergens }],
      tags: TAGS,
      recipes: [],
    });

    // assert
    expect(rowTexts()).toEqual([
      [
        "Chicken breastProtein",
        "165",
        "31g",
        "0g",
        "3.6g",
        shown,
        "—",
        "LunchVegetarian",
        "",
      ],
    ]);
  });

  it("breaks a line of allergens only between names, keeping each comma with its name", async () => {
    // arrange, act
    await renderLibrary({
      foods: [
        { ...CHICKEN, allergens: ["tree-nuts"] },
        { ...SALMON, allergens: ["fish", "tree-nuts", "celery"] },
      ],
      tags: TAGS,
      recipes: [],
    });

    // assert
    expect(screen.getByText("Tree nuts")).toHaveClass("whitespace-nowrap");
    expect(screen.getByText("Tree nuts,")).toHaveClass("whitespace-nowrap");
    expect(rowTexts().map((cells) => cells[5])).toEqual([
      "Tree nuts",
      "Fish, Tree nuts, Celery",
    ]);
  });

  it("shows the swap group of a food that is in one and a dash for a food in none", async () => {
    // arrange, act
    await renderLibrary({
      foods: [CHICKEN, SALMON],
      tags: TAGS,
      recipes: [],
      swapGroups: [
        { id: "group-dairy", name: "Dairy", foodIds: [] },
        { id: "group-fish", name: "Oily fish", foodIds: [SALMON.id] },
      ],
    });

    // assert
    expect(swapGroupCells()).toEqual(["—", "Oily fish"]);
  });

  it("gives each tag its own pill", async () => {
    // arrange, act
    await renderLibrary({ foods: [CHICKEN], tags: TAGS, recipes: [] });

    // assert
    const [, row] = screen.getAllByRole("row");
    expect(
      within(row as HTMLElement)
        .getAllByRole("listitem")
        .map((pill) => pill.textContent),
    ).toEqual(["Lunch", "Vegetarian"]);
  });

  it("opens a food's editor from Edit in its row menu", async () => {
    // arrange
    const user = userEvent.setup();
    await renderLibrary({ foods: [CHICKEN, SALMON], tags: TAGS, recipes: [] });

    // act
    await user.click(
      screen.getByRole("button", { name: "Actions for Salmon" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: `Editing ${SALMON.id}` }),
    ).toBeInTheDocument();
  });

  it("holds nothing but Edit in a row menu", async () => {
    // arrange
    const user = userEvent.setup();
    await renderLibrary({ foods: [CHICKEN], tags: TAGS, recipes: [] });

    // act
    await user.click(
      screen.getByRole("button", { name: "Actions for Chicken breast" }),
    );

    // assert
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual(["Edit"]);
  });

  it("tells her the library is empty until she adds a food", async () => {
    // arrange, act
    await renderLibrary({ foods: [], tags: TAGS, recipes: [] });

    // assert
    expect(screen.getByText("No foods yet")).toBeInTheDocument();
    expect(screen.getByText("Foods you add appear here.")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getAllByRole("columnheader")).toHaveLength(9);
    expect(screen.getByRole("cell")).toHaveAttribute("colspan", "9");
  });
});

describe("Foods tab listing", () => {
  it("counts each category, and counts it under the search once she types one", async () => {
    // arrange
    const { user } = await renderFoods();

    // act
    await user.click(screen.getByRole("button", { name: "Category" }));

    // assert
    expect(optionsOf("Category")).toEqual([
      "Protein4",
      "Carb2",
      "Fat2",
      "Legumes2",
      "Extra1",
      "Seasoning1",
    ]);

    // act
    await user.keyboard("{Escape}");
    await user.type(searchBox(), "chick");
    await user.click(screen.getByRole("button", { name: "Category" }));

    // assert
    expect(optionsOf("Category")).toEqual([
      "Protein1",
      "Carb0",
      "Fat0",
      "Legumes1",
      "Extra0",
      "Seasoning0",
    ]);
  });

  it("lists the foods of any category she picks and keeps the choice in the address in the vocabulary's order", async () => {
    // arrange
    const { router, user } = await renderFoods();

    // act
    await toggleCategories(user, /^Fat/, /^Protein/);

    // assert
    expect(shownFoodNames()).toEqual([
      "Avocado",
      "Brânză de vaci",
      "Chicken breast",
      "Olive oil",
      "Salmon",
      "Tofu",
    ]);
    expect(addressOf(router)).toEqual({ category: "protein,fat" });
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("finds a food by part of its name without its accents", async () => {
    // arrange
    const { router, user } = await renderFoods();
    expect(searchBox()).toHaveAttribute("placeholder", "Search by name");

    // act
    await user.type(searchBox(), "branza");

    // assert
    expect(shownFoodNames()).toEqual(["Brânză de vaci"]);
    expect(addressOf(router)).toEqual({ q: "branza" });
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("sorts by Food until she picks another head, flips on the second pick and keeps equal foods A to Z", async () => {
    // arrange
    const { router, user } = await renderFoods();
    expect(sortOf("Food")).toBe("ascending");
    expect(sortOf("kcal")).toBe("none");
    expect(shownFoodNames()).toEqual(FIRST_TEN_BY_NAME);

    // act
    await pickHead(user, "kcal");

    // assert
    expect(sortOf("kcal")).toBe("ascending");
    expect(sortOf("Food")).toBe("none");
    expect(addressOf(router)).toEqual({ sort: "kcal" });
    expect(shownFoodNames().slice(0, 5)).toEqual([
      "Brânză de vaci",
      "Lentils",
      "Rice",
      "Tofu",
      "Avocado",
    ]);

    // act
    await pickHead(user, "kcal");

    // assert
    expect(sortOf("kcal")).toBe("descending");
    expect(addressOf(router)).toEqual({ sort: "kcal", dir: "desc" });
    expect(shownFoodNames()).toEqual([
      "Olive oil",
      "Oats",
      "Honey",
      "Black pepper",
      "Salmon",
      "Chicken breast",
      "Chickpeas",
      "Avocado",
      "Rice",
      "Tofu",
    ]);

    // act
    await pickHead(user, "Food");

    // assert
    expect(sortOf("Food")).toBe("ascending");
    expect(addressOf(router)).toEqual({});
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it.each([
    ["Protein", "protein", ["Low", "High"]],
    ["Carbs", "carb", ["High", "Low"]],
    ["Fat", "fat", ["High", "Low"]],
  ])("sorts by the %s head", async (head, sort, expected) => {
    // arrange
    const { router, user } = await renderFoods([
      foodNamed("High", { protein: 30, carb: 1, fat: 2 }),
      foodNamed("Low", { protein: 3, carb: 40, fat: 20 }),
    ]);

    // act
    await pickHead(user, head);

    // assert
    expect(sortOf(head)).toBe("ascending");
    expect(addressOf(router)).toEqual({ sort });
    expect(shownFoodNames()).toEqual(expected);
  });

  it.each(["Allergens", "Swap group", "Tags", "Actions"])(
    "leaves the %s head without a sort",
    async (column) => {
      // arrange, act
      await renderFoods();

      // assert
      const head = screen.getByRole("columnheader", { name: column });
      expect(within(head).queryByRole("button")).toBeNull();
      expect(head).not.toHaveAttribute("aria-sort");
    },
  );

  it("shows ten foods at a time and walks to the rest", async () => {
    // arrange
    const { router, user } = await renderFoods();
    expect(shownFoodNames()).toEqual(FIRST_TEN_BY_NAME);
    expect(screen.getByText("Showing 1–10 of 12")).toBeInTheDocument();

    // act
    await user.click(screen.getByRole("link", { name: /page 2/i }));

    // assert
    expect(shownFoodNames()).toEqual(LAST_TWO_BY_NAME);
    expect(screen.getByText("Showing 11–12 of 12")).toBeInTheDocument();
    expect(addressOf(router)).toEqual({ page: "2" });
  });

  it("leaves the pager out when the foods fit on one page", async () => {
    // arrange, act
    await renderFoods(TWELVE_FOODS.slice(0, 10));

    // assert
    expect(shownFoodNames()).toHaveLength(10);
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it.each<[string, (user: UserEvent) => Promise<void>, string[]]>([
    [
      "picks a category",
      (user) => toggleCategories(user, /^Protein/),
      ["category"],
    ],
    ["searches", (user) => user.type(searchBox(), "o"), ["q"]],
    ["sorts", (user) => pickHead(user, "kcal"), ["sort"]],
  ])(
    "returns to the first page when she %s",
    async (_change, change, params) => {
      // arrange
      const { router, user } = await renderFoods(TWELVE_FOODS, "?page=2");
      expect(shownFoodNames()).toEqual(LAST_TWO_BY_NAME);

      // act
      await change(user);

      // assert
      expect(Object.keys(addressOf(router))).toEqual(params);
    },
  );

  it("shows the last page for a page past it", async () => {
    // arrange, act
    await renderFoods(TWELVE_FOODS, "?page=9");

    // assert
    expect(shownFoodNames()).toEqual(LAST_TWO_BY_NAME);
  });

  it("restores the view the address names", async () => {
    // arrange, act
    await renderFoods(
      TWELVE_FOODS,
      "?category=protein,carb&q=o&sort=kcal&dir=desc",
    );

    // assert
    expect(shownFoodNames()).toEqual(["Oats", "Salmon", "Tofu"]);
    expect(searchBox()).toHaveValue("o");
    expect(
      screen.getByRole("button", { name: "Category, 2 selected" }),
    ).toBeInTheDocument();
    expect(sortOf("kcal")).toBe("descending");
  });

  it("shows the default list for a sort and a category it does not know", async () => {
    // arrange, act
    await renderFoods(TWELVE_FOODS, "?sort=nonsense&category=nonsense");

    // assert
    expect(shownFoodNames()).toEqual(FIRST_TEN_BY_NAME);
    expect(sortOf("Food")).toBe("ascending");
    expect(screen.getByRole("button", { name: "Category" })).toBeVisible();
  });

  it("says no food matches and Clear filters brings the list back, keeping the tab and the sort", async () => {
    // arrange
    const { router, user } = await renderFoods(
      TWELVE_FOODS,
      "?tab=foods&category=protein&sort=kcal&dir=desc",
    );
    await user.type(searchBox(), "zzz");
    expect(screen.getByText("No foods match")).toBeInTheDocument();
    expect(
      screen.getByText("Try another filter or search."),
    ).toBeInTheDocument();
    expect(screen.queryByText("No foods yet")).toBeNull();
    expect(screen.getAllByRole("columnheader")).toHaveLength(9);

    // act
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    // assert
    expect(shownFoodNames()).toHaveLength(10);
    expect(searchBox()).toHaveValue("");
    expect(addressOf(router)).toEqual({
      tab: "foods",
      sort: "kcal",
      dir: "desc",
    });
  });

  it("moves her focus to the search field when Clear filters goes away", async () => {
    // arrange
    const { user } = await renderFoods(TWELVE_FOODS, "?q=zzz");
    screen.getByRole("button", { name: "Clear filters" }).focus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    expect(searchBox()).toHaveFocus();
  });

  it("offers nothing to clear when the library has no foods, whatever the address names", async () => {
    // arrange, act
    await renderFoods([], "?category=protein&q=oats");

    // assert
    expect(screen.getByText("No foods yet")).toBeInTheDocument();
    expect(screen.queryByText("No foods match")).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    expect(searchBox()).toBeInTheDocument();
  });

  it("leaves the foods' view behind when she moves to the Recipes tab", async () => {
    // arrange
    const { router, user } = await renderFoods(
      TWELVE_FOODS,
      "?category=protein&q=o&sort=kcal&dir=desc&page=2",
    );

    // act
    await user.click(screen.getByRole("tab", { name: "Recipes" }));

    // assert
    expect(await screen.findByText("No recipes yet")).toBeInTheDocument();
    expect(addressOf(router)).toEqual({ tab: "recipes" });
  });

  it("keeps offering every food to the swap groups while the list is narrowed", async () => {
    // arrange
    const { user } = await renderFoods(TWELVE_FOODS, "?category=fat");

    // act
    await user.click(screen.getByRole("button", { name: "Swap groups" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "New swap group" }),
    );

    // assert
    expect(await within(dialog).findByText("Salmon")).toBeInTheDocument();
  });

  it("changes the listing without reading the library again", async () => {
    // arrange
    const { libraryReads, user } = await renderFoods();

    // act
    await toggleCategories(user, /^Protein/);
    await user.type(searchBox(), "o");
    await pickHead(user, "kcal");

    // assert
    expect(shownFoodNames()).toEqual(["Tofu", "Salmon"]);
    expect(libraryReads()).toBe(1);
  });
});

describe("choosing between foods and recipes", () => {
  it("opens on the Foods tab when the address names no tab", async () => {
    // arrange, act
    await renderLibrary({ foods: [CHICKEN], tags: TAGS, recipes: [PORRIDGE] });

    // assert
    expect(screen.getByRole("tab", { name: "Foods" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Porridge" })).toBeNull();
  });

  it("opens on the Recipes tab the address names and offers a new recipe instead of a new food", async () => {
    // arrange, act
    await renderLibrary(
      { foods: [CHICKEN], tags: TAGS, recipes: [PORRIDGE] },
      COACH_RECIPES_PATH,
    );

    // assert
    expect(screen.getByRole("tab", { name: "Recipes" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("link", { name: "New recipe" })).toHaveAttribute(
      "href",
      NEW_RECIPE_PATH,
    );
    expect(screen.queryByRole("link", { name: "New food" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("falls back to the Foods tab for a tab it does not know", async () => {
    // arrange, act
    await renderLibrary(
      { foods: [CHICKEN], tags: TAGS, recipes: [PORRIDGE] },
      `${COACH_NUTRITION_PATH}?tab=plans`,
    );

    // assert
    expect(screen.getByRole("tab", { name: "Foods" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("link", { name: "New food" })).toBeVisible();
  });

  it("keeps the chosen tab in the address without a history entry and swaps the header action", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = await renderLibrary({
      foods: [CHICKEN],
      tags: TAGS,
      recipes: [PORRIDGE],
    });

    // act
    await user.click(screen.getByRole("tab", { name: "Recipes" }));

    // assert
    expect(
      await screen.findByRole("article", { name: "Porridge" }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe("?tab=recipes");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(screen.getByRole("link", { name: "New recipe" })).toBeVisible();

    // act
    screen.getByRole("tab", { name: "Recipes" }).focus();
    await user.keyboard("{ArrowLeft}");

    // assert
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(router.state.location.search).toBe("?tab=foods");
    expect(screen.getByRole("link", { name: "New food" })).toBeVisible();
  });

  it("keeps her keyboard on the tab she moves to with the arrow keys", async () => {
    // arrange
    const user = userEvent.setup();
    await renderLibrary({ foods: [CHICKEN], tags: TAGS, recipes: [PORRIDGE] });
    screen.getByRole("tab", { name: "Foods" }).focus();

    // act
    await user.keyboard("{ArrowRight}");

    // assert
    expect(
      await screen.findByRole("article", { name: "Porridge" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Recipes" })).toHaveFocus();

    // act
    await user.keyboard("{ArrowLeft}");

    // assert
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Foods" })).toHaveFocus();
  });

  it("keeps her focus on the tab she clicks", async () => {
    // arrange
    const user = userEvent.setup();
    await renderLibrary({ foods: [CHICKEN], tags: TAGS, recipes: [PORRIDGE] });

    // act
    await user.click(screen.getByRole("tab", { name: "Recipes" }));

    // assert
    expect(
      await screen.findByRole("article", { name: "Porridge" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Recipes" })).toHaveFocus();
  });
});

describe("the Recipes tab", () => {
  it("shows each recipe as a card in the library's order with its visual, name, total minutes and macros", async () => {
    // arrange, act
    await renderLibrary(
      { foods: [], tags: TAGS, recipes: [PORRIDGE, SALMON_BOWL] },
      COACH_RECIPES_PATH,
    );

    // assert
    expect(
      screen
        .getAllByRole("article")
        .map((card) => card.getAttribute("aria-label")),
    ).toEqual(["Porridge", "Salmon bowl"]);
    const porridge = screen.getByRole("article", { name: "Porridge" });
    expect(
      within(porridge).getByRole("heading", { level: 2, name: "Porridge" }),
    ).toBeInTheDocument();
    expect(
      within(porridge).getByRole("img", { name: "Porridge" }),
    ).toBeVisible();
    expect(within(porridge).getByText("15 min")).toBeInTheDocument();
    expect(within(porridge).getByText("Per recipe")).toBeInTheDocument();
    expect(macroTilesOf(porridge)).toEqual([
      ["kcal", "261"],
      ["P", "15g"],
      ["C", "39g"],
      ["F", "5g"],
    ]);
    const bowl = screen.getByRole("article", { name: "Salmon bowl" });
    expect(within(bowl).getByText("0 min")).toBeInTheDocument();
    expect(macroTilesOf(bowl)).toEqual([
      ["kcal", "0"],
      ["P", "0g"],
      ["C", "0g"],
      ["F", "0g"],
    ]);
  });

  it("shows a recipe's photo as its card visual, named for the recipe", async () => {
    // arrange, act
    await renderLibrary(
      { foods: [], tags: TAGS, recipes: [PORRIDGE, SALMON_BOWL_WITH_PHOTO] },
      COACH_RECIPES_PATH,
    );

    // assert
    const photo = within(
      screen.getByRole("article", { name: "Salmon bowl" }),
    ).getByRole("img", { name: "Salmon bowl" });
    expect(photo.tagName).toBe("IMG");
    expect(photo).toHaveAttribute("src", BOWL_PHOTO_PATH);
    expect(
      within(screen.getByRole("article", { name: "Porridge" })).getByRole(
        "img",
        { name: "Porridge" },
      ).tagName,
    ).not.toBe("IMG");
  });

  it("falls back to the recipe's icon when its photo cannot be loaded", async () => {
    // arrange
    await renderLibrary(
      { foods: [], tags: TAGS, recipes: [SALMON_BOWL_WITH_PHOTO] },
      COACH_RECIPES_PATH,
    );
    const card = screen.getByRole("article", { name: "Salmon bowl" });

    // act
    fireEvent.error(within(card).getByRole("img", { name: "Salmon bowl" }));

    // assert
    const visual = within(card).getByRole("img", { name: "Salmon bowl" });
    expect(visual.tagName).not.toBe("IMG");
    expect(visual).toBeVisible();
  });

  it("lists a card's meal roles before its other tags, each as its own pill", async () => {
    // arrange, act
    await renderLibrary(
      { foods: [], tags: TAGS, recipes: [PORRIDGE, SALMON_BOWL] },
      COACH_RECIPES_PATH,
    );

    // assert
    expect(
      within(screen.getByRole("article", { name: "Porridge" }))
        .getAllByRole("listitem")
        .map((pill) => pill.textContent),
    ).toEqual(["Breakfast", "Lunch", "Vegetarian", "Omega-3"]);
    expect(
      within(
        screen.getByRole("article", { name: "Salmon bowl" }),
      ).queryAllByRole("listitem"),
    ).toEqual([]);
  });

  it("opens a recipe in the builder from Edit, the only action in its menu", async () => {
    // arrange
    const user = userEvent.setup();
    await renderLibrary(
      { foods: [], tags: TAGS, recipes: [PORRIDGE, SALMON_BOWL] },
      COACH_RECIPES_PATH,
    );
    await user.click(
      screen.getByRole("button", { name: "Actions for Salmon bowl" }),
    );

    // act
    const items = await screen.findAllByRole("menuitem");
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));

    // assert
    expect(items.map((item) => item.textContent)).toEqual(["Edit"]);
    expect(
      await screen.findByRole("heading", {
        name: `Building ${SALMON_BOWL.id}`,
      }),
    ).toBeInTheDocument();
  });

  it("tells her she has no recipes until she builds one", async () => {
    // arrange, act
    await renderLibrary(
      { foods: [CHICKEN], tags: TAGS, recipes: [] },
      COACH_RECIPES_PATH,
    );

    // assert
    expect(screen.getByText("No recipes yet")).toBeInTheDocument();
    expect(
      screen.getByText("Recipes you build appear here."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("article")).toBeNull();
  });
});

describe("Recipes tab listing", () => {
  it("lists only the recipes carrying every chosen tag, across families, and counts each option beside the other choices", async () => {
    // arrange
    const { router, user } = await renderRecipes();

    // act
    await toggleOptions(user, "Meal-time", /^Breakfast/);
    await toggleOptions(user, "Dietary", /^Vegan/);

    // assert
    expect(shownRecipeNames()).toEqual(["Apple oats", "Green smoothie"]);
    expect(addressOf(router)).toEqual({
      tab: "recipes",
      tags: "mt-breakfast,di-vegan",
    });
    expect(router.state.historyAction).toBe("REPLACE");

    // act
    await user.click(
      screen.getByRole("button", { name: "Meal-time, 1 selected" }),
    );

    // assert
    expect(optionsOf("Meal-time")).toEqual(["Breakfast2", "Lunch0"]);
  });

  it("keeps the chosen tags in the address in the vocabulary's order, whichever she picks first", async () => {
    // arrange
    const { router, user } = await renderRecipes();

    // act
    await toggleOptions(user, "Dietary", /^Vegan/);
    await toggleOptions(user, "Meal-time", /^Breakfast/);

    // assert
    expect(addressOf(router)).toEqual({
      tab: "recipes",
      tags: "mt-breakfast,di-vegan",
    });
  });

  it("offers each family's own tags in the vocabulary's order and no Nutrient / benefit filter", async () => {
    // arrange
    const { user } = await renderRecipes();

    for (const [family, options] of [
      ["Meal-time", ["Breakfast5", "Lunch5"]],
      ["Cycle phase", ["Luteal3"]],
      ["Dietary", ["Vegetarian4", "Vegan6"]],
    ] as const) {
      // act
      await user.click(screen.getByRole("button", { name: family }));

      // assert
      expect(optionsOf(family)).toEqual(options);
      await user.keyboard("{Escape}");
    }
    expect(screen.queryByRole("button", { name: /Nutrient/ })).toBeNull();
  });

  it("includes the limit in a calorie band and counts each band under the chosen tags", async () => {
    // arrange
    const { router, user } = await renderRecipes();
    expect(caloriesFilter()).toHaveTextContent("Any calories");

    // act
    await user.click(caloriesFilter());

    // assert
    expect(openOptions()).toEqual([
      "Any calories 12",
      "Up to 200 kcal 4",
      "Up to 500 kcal 8",
      "Up to 600 kcal 10",
    ]);

    // act
    await user.click(screen.getByRole("option", { name: /^Up to 200 kcal/ }));

    // assert
    expect(shownRecipeNames()).toEqual([
      "Apple oats",
      "Egg muffins",
      "Green smoothie",
      "Iced berries",
    ]);
    expect(addressOf(router)).toEqual({ tab: "recipes", calories: "200" });

    // act
    await toggleOptions(user, "Meal-time", /^Breakfast/);
    await user.click(caloriesFilter());

    // assert
    expect(openOptions()).toEqual([
      "Any calories 5",
      "Up to 200 kcal 3",
      "Up to 500 kcal 4",
      "Up to 600 kcal 4",
    ]);
  });

  it("finds a recipe by part of its name in any case", async () => {
    // arrange
    const { router, user } = await renderRecipes();
    expect(recipeSearchBox()).toHaveAttribute("placeholder", "Search by name");

    // act
    await user.type(recipeSearchBox(), "SMOOTH");

    // assert
    expect(shownRecipeNames()).toEqual(["Green smoothie"]);
    expect(addressOf(router)).toEqual({ tab: "recipes", q: "SMOOTH" });
  });

  it("sorts by calories lowest first and flips with the direction button", async () => {
    // arrange
    const { router, user } = await renderRecipes();
    expect(sortTrigger()).toHaveTextContent("Name: a to z");
    expect(shownRecipeNames()).toEqual(FIRST_TEN_RECIPES_BY_NAME);

    // act
    await chooseSort(user, "Calories");

    // assert
    expect(sortTrigger()).toHaveTextContent("Calories: lowest first");
    expect(addressOf(router)).toEqual({ tab: "recipes", sort: "calories" });
    expect(shownRecipeNames().slice(0, 5)).toEqual([
      "Iced berries",
      "Green smoothie",
      "Egg muffins",
      "Apple oats",
      "Banana toast",
    ]);

    // act
    await user.click(screen.getByRole("button", { name: "Lowest first" }));

    // assert
    expect(sortTrigger()).toHaveTextContent("Calories: highest first");
    expect(router.state.location.search).toContain("sort=calories&dir=desc");
    expect(shownRecipeNames().slice(0, 3)).toEqual([
      "Lamb stew",
      "Kefir bowl",
      "Jacket potato",
    ]);
  });

  it("keeps recipes of equal total time A to Z in both directions", async () => {
    // arrange
    const { user } = await renderRecipes();

    // act
    await chooseSort(user, "Total time");

    // assert
    expect(sortTrigger()).toHaveTextContent("Total time: quickest first");
    expect(shownRecipeNames()).toEqual([
      "Iced berries",
      "Green smoothie",
      "Banana toast",
      "Kefir bowl",
      "Apple oats",
      "Halloumi salad",
      "Chicken wrap",
      "Falafel",
      "Egg muffins",
      "Dal",
    ]);

    // act
    await user.click(screen.getByRole("button", { name: "Quickest first" }));

    // assert
    expect(sortTrigger()).toHaveTextContent("Total time: longest first");
    expect(shownRecipeNames()).toEqual([
      "Lamb stew",
      "Jacket potato",
      "Dal",
      "Egg muffins",
      "Chicken wrap",
      "Falafel",
      "Halloumi salad",
      "Apple oats",
      "Kefir bowl",
      "Banana toast",
    ]);
  });

  it("shows ten recipes at a time and walks to the rest", async () => {
    // arrange
    const { router, user } = await renderRecipes();
    expect(shownRecipeNames()).toEqual(FIRST_TEN_RECIPES_BY_NAME);
    expect(screen.getByText("Showing 1–10 of 12")).toBeInTheDocument();

    // act
    await user.click(screen.getByRole("link", { name: /page 2/i }));

    // assert
    expect(shownRecipeNames()).toEqual(LAST_TWO_RECIPES_BY_NAME);
    expect(addressOf(router)).toEqual({ tab: "recipes", page: "2" });
  });

  it("leaves the pager out when the recipes fit on one page", async () => {
    // arrange, act
    await renderRecipes({ recipes: TWELVE_RECIPES.slice(0, 10) });

    // assert
    expect(shownRecipeNames()).toHaveLength(10);
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it.each<[string, (user: UserEvent) => Promise<void>, string]>([
    ["picks a tag", (user) => toggleOptions(user, "Dietary", /^Vegan/), "tags"],
    ["picks a calorie band", (user) => chooseCalories(user, /600/), "calories"],
    ["searches", (user) => user.type(recipeSearchBox(), "a"), "q"],
    ["sorts", (user) => chooseSort(user, "Calories"), "sort"],
  ])(
    "returns to the first page when she %s",
    async (_change, change, param) => {
      // arrange
      const { router, user } = await renderRecipes({ search: "&page=2" });
      expect(shownRecipeNames()).toEqual(LAST_TWO_RECIPES_BY_NAME);

      // act
      await change(user);

      // assert
      expect(Object.keys(addressOf(router))).toEqual(["tab", param]);
    },
  );

  it("restores the view the address names", async () => {
    // arrange, act
    await renderRecipes({
      search: "&tags=mt-lunch,di-vegan&calories=500&q=a&sort=time&dir=desc",
    });

    // assert
    expect(shownRecipeNames()).toEqual(["Dal", "Falafel"]);
    expect(recipeSearchBox()).toHaveValue("a");
    expect(caloriesFilter()).toHaveTextContent("Up to 500 kcal");
    expect(sortTrigger()).toHaveTextContent("Total time: longest first");
    expect(
      screen.getByRole("button", { name: "Meal-time, 1 selected" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Dietary, 1 selected" }),
    ).toBeInTheDocument();
  });

  it.each([
    ["the Foods tab's values", "&sort=kcal&category=protein"],
    [
      "tags and a calorie band it does not know",
      "&tags=nu-omega3,made-up&calories=300",
    ],
  ])("shows the default list for %s", async (_case, search) => {
    // arrange, act
    await renderRecipes({ search });

    // assert
    expect(shownRecipeNames()).toEqual(FIRST_TEN_RECIPES_BY_NAME);
    expect(screen.getByText("Showing 1–10 of 12")).toBeInTheDocument();
    expect(sortTrigger()).toHaveTextContent("Name: a to z");
    expect(caloriesFilter()).toHaveTextContent("Any calories");
    for (const family of ["Meal-time", "Cycle phase", "Dietary"]) {
      expect(screen.getByRole("button", { name: family })).toBeVisible();
    }
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("says no recipe matches and Clear filters brings the list back, keeping the tab and the sort", async () => {
    // arrange
    const { router, user } = await renderRecipes({
      search: "&tags=mt-lunch&calories=500&sort=calories&dir=desc",
    });
    await user.type(recipeSearchBox(), "zzz");
    expect(screen.getByText("No recipes match")).toBeInTheDocument();
    expect(
      screen.getByText("Try another filter or search."),
    ).toBeInTheDocument();
    expect(screen.queryByText("No recipes yet")).toBeNull();

    // act
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    // assert
    expect(shownRecipeNames()).toHaveLength(10);
    expect(shownRecipeNames()[0]).toBe("Lamb stew");
    expect(recipeSearchBox()).toHaveValue("");
    expect(addressOf(router)).toEqual({
      tab: "recipes",
      sort: "calories",
      dir: "desc",
    });
  });

  it("moves her focus to the search field when Clear filters goes away", async () => {
    // arrange
    const { user } = await renderRecipes({ search: "&q=zzz" });
    screen.getByRole("button", { name: "Clear filters" }).focus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    expect(recipeSearchBox()).toHaveFocus();
  });

  it("offers nothing to clear when the library has no recipes, whatever the address names", async () => {
    // arrange, act
    await renderRecipes({ recipes: [], search: "&tags=mt-lunch&q=oats" });

    // assert
    expect(screen.getByText("No recipes yet")).toBeInTheDocument();
    expect(screen.queryByText("No recipes match")).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    expect(recipeSearchBox()).toBeInTheDocument();
  });

  it("leaves the recipes' view behind when she moves to the Foods tab", async () => {
    // arrange
    const { router, user } = await renderRecipes({
      search: "&tags=mt-lunch&calories=600&q=a&sort=calories&dir=desc&page=2",
    });

    // act
    await user.click(screen.getByRole("tab", { name: "Foods" }));

    // assert
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(addressOf(router)).toEqual({ tab: "foods" });
  });

  it("changes the listing without reading the library again", async () => {
    // arrange
    const { libraryReads, user } = await renderRecipes();

    // act
    await toggleOptions(user, "Meal-time", /^Lunch/);
    await chooseCalories(user, /500/);
    await user.type(recipeSearchBox(), "a");
    await chooseSort(user, "Calories");

    // assert
    expect(shownRecipeNames()).toEqual(["Dal", "Chicken wrap", "Falafel"]);
    expect(libraryReads()).toBe(1);
  });
});

describe("changing the listing while an earlier change is still loading", () => {
  it.each<[string, (user: UserEvent) => Promise<void>, Record<string, string>]>(
    [
      [
        "a second category",
        (user) => toggleCategories(user, /^Protein/, /^Carb/),
        { category: "protein,carb" },
      ],
      [
        "a search typed after a category",
        async (user) => {
          await toggleCategories(user, /^Protein/);
          await user.type(searchBox(), "a");
        },
        { category: "protein", q: "a" },
      ],
      [
        "a category picked after a search",
        async (user) => {
          await user.type(searchBox(), "a");
          await toggleCategories(user, /^Protein/);
        },
        { category: "protein", q: "a" },
      ],
    ],
  )("keeps both on the Foods tab: %s", async (_case, change, expected) => {
    // arrange
    const shell = shellHeldAfterFirstRead();
    const { router, user } = await renderFoods(TWELVE_FOODS, "", shell.loader);

    // act
    await change(user);
    expect(addressOf(router)).toEqual({});
    shell.release();

    // assert
    await waitFor(() => expect(addressOf(router)).toEqual(expected));
  });

  it.each<[string, (user: UserEvent) => Promise<void>, Record<string, string>]>(
    [
      [
        "a second tag",
        (user) => toggleOptions(user, "Meal-time", /^Breakfast/, /^Lunch/),
        { tags: "mt-breakfast,mt-lunch" },
      ],
      [
        "a calorie band chosen after a tag",
        async (user) => {
          await toggleOptions(user, "Dietary", /^Vegan/);
          await chooseCalories(user, /500/);
        },
        { calories: "500", tags: "di-vegan" },
      ],
      [
        "a search typed after a tag",
        async (user) => {
          await toggleOptions(user, "Dietary", /^Vegan/);
          await user.type(recipeSearchBox(), "a");
        },
        { q: "a", tags: "di-vegan" },
      ],
    ],
  )("keeps both on the Recipes tab: %s", async (_case, change, expected) => {
    // arrange
    const shell = shellHeldAfterFirstRead();
    const { router, user } = await renderRecipes({ shellLoader: shell.loader });

    // act
    await change(user);
    expect(addressOf(router)).toEqual({ tab: "recipes" });
    shell.release();

    // assert
    await waitFor(() =>
      expect(addressOf(router)).toEqual({ tab: "recipes", ...expected }),
    );
  });
});

describe("the library view carried into the editors", () => {
  const FOODS_VIEW = "?category=protein";
  const RECIPES_VIEW = "?tab=recipes&calories=200";

  it("goes with her to a new food", async () => {
    // arrange
    const { router, user } = await renderFoods([SALMON], FOODS_VIEW);

    // act
    await user.click(screen.getByRole("link", { name: "New food" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "New food" }),
    ).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ library: FOODS_VIEW });
  });

  it("goes with her to a food she edits", async () => {
    // arrange
    const { router, user } = await renderFoods([SALMON], FOODS_VIEW);

    // act
    await chooseEdit(user, SALMON.name);

    // assert
    expect(
      await screen.findByRole("heading", { name: `Editing ${SALMON.id}` }),
    ).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ library: FOODS_VIEW });
  });

  it("goes with her to a new recipe", async () => {
    // arrange
    const { router, user } = await renderLibrary(
      { foods: [], tags: TAGS, recipes: [LIGHT_RECIPE] },
      `${COACH_NUTRITION_PATH}${RECIPES_VIEW}`,
    );

    // act
    await user.click(screen.getByRole("link", { name: "New recipe" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "New recipe" }),
    ).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ library: RECIPES_VIEW });
  });

  it("goes with her to a recipe she edits", async () => {
    // arrange
    const { router, user } = await renderLibrary(
      { foods: [], tags: TAGS, recipes: [LIGHT_RECIPE] },
      `${COACH_NUTRITION_PATH}${RECIPES_VIEW}`,
    );

    // act
    await chooseEdit(user, LIGHT_RECIPE.name);

    // assert
    expect(
      await screen.findByRole("heading", {
        name: `Building ${LIGHT_RECIPE.id}`,
      }),
    ).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ library: RECIPES_VIEW });
  });
});

async function chooseEdit(user: UserEvent, name: string) {
  await user.click(screen.getByRole("button", { name: `Actions for ${name}` }));
  await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
}

function recipeNamed(
  name: string,
  {
    kcal,
    minutes,
    tagIds,
  }: { kcal: number; minutes: number; tagIds: string[] },
): RecipeCardView {
  return {
    ...SALMON_BOWL,
    id: `recipe-${name}`,
    macros: { ...SALMON_BOWL.macros, kcal },
    name,
    tagIds,
    totalMinutes: minutes,
  };
}

function renderRecipes({
  recipes = TWELVE_RECIPES,
  search = "",
  shellLoader,
}: {
  recipes?: RecipeCardView[];
  search?: string;
  shellLoader?: ShellLoader;
} = {}) {
  return renderLibrary(
    { foods: [], tags: TAGS, recipes },
    `${COACH_RECIPES_PATH}${search}`,
    shellLoader,
  );
}

function shownRecipeNames(): (string | null)[] {
  return screen
    .queryAllByRole("article")
    .map((card) => card.getAttribute("aria-label"));
}

function recipeSearchBox(): HTMLElement {
  return screen.getByRole("searchbox", { name: "Search recipes" });
}

function caloriesFilter(): HTMLElement {
  return screen.getByRole("combobox", { name: "Calories" });
}

function sortTrigger(): HTMLElement {
  return screen.getByRole("combobox", { name: "Sort by" });
}

function openOptions(): (string | null)[] {
  return screen.getAllByRole("option").map((option) => option.textContent);
}

async function chooseCalories(user: UserEvent, name: RegExp) {
  await user.click(caloriesFilter());
  await user.click(screen.getByRole("option", { name }));
}

async function chooseSort(user: UserEvent, name: string) {
  await user.click(sortTrigger());
  await user.click(screen.getByRole("option", { name }));
}

function foodNamed(name: string, values: Partial<FoodView>): FoodView {
  return { ...SALMON, id: `food-${name}`, name, ...values };
}

function renderFoods(
  foods: FoodView[] = TWELVE_FOODS,
  search = "",
  shellLoader?: ShellLoader,
) {
  return renderLibrary(
    { foods, tags: TAGS, recipes: [] },
    `${COACH_NUTRITION_PATH}${search}`,
    shellLoader,
  );
}

function searchBox(): HTMLElement {
  return screen.getByRole("searchbox", { name: "Search foods" });
}

function optionsOf(filter: string): (string | null)[] {
  return within(screen.getByRole("list", { name: filter }))
    .getAllByRole("listitem")
    .map((option) => option.textContent);
}

function toggleCategories(user: UserEvent, ...options: RegExp[]) {
  return toggleOptions(user, "Category", ...options);
}

async function toggleOptions(
  user: UserEvent,
  filter: string,
  ...options: RegExp[]
) {
  await user.click(
    screen.getByRole("button", { name: new RegExp(`^${filter}`) }),
  );
  for (const name of options) {
    await user.click(screen.getByRole("checkbox", { name }));
  }
  await user.keyboard("{Escape}");
}

async function pickHead(user: UserEvent, column: string) {
  await user.click(
    within(screen.getByRole("columnheader", { name: column })).getByRole(
      "button",
    ),
  );
}

function sortOf(column: string): string | null {
  return screen
    .getByRole("columnheader", { name: column })
    .getAttribute("aria-sort");
}

function shownFoodNames(): string[] {
  return screen
    .queryAllByRole("button", { name: /^Actions for / })
    .map((button) =>
      (button.getAttribute("aria-label") ?? "").replace(/^Actions for /, ""),
    );
}

function addressOf(
  router: ReturnType<typeof createMemoryRouter>,
): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(router.state.location.search));
}

function EditorStandIn() {
  const { foodId } = useParams();

  return <h1>{`Editing ${foodId}`}</h1>;
}

function BuilderStandIn() {
  const { recipeId } = useParams();

  return <h1>{`Building ${recipeId}`}</h1>;
}

function macroTilesOf(card: HTMLElement): string[][] {
  const terms = within(card).getAllByRole("term");

  return terms.map((term) => [
    term.textContent ?? "",
    term.nextElementSibling?.textContent ?? "",
  ]);
}

function rowTexts(): string[][] {
  const [, ...rows] = screen.getAllByRole("row");

  return rows.map((row) =>
    within(row)
      .getAllByRole("cell")
      .map((cell) => cell.textContent ?? ""),
  );
}

function swapGroupCells(): (string | undefined)[] {
  const column = screen
    .getAllByRole("columnheader")
    .findIndex((header) => header.textContent === "Swap group");

  return rowTexts().map((cells) => cells[column]);
}

function shellHeldAfterFirstRead() {
  let release = () => {};
  const held = new Promise<null>((resolve) => {
    release = () => resolve(null);
  });
  const loader = vi.fn<ShellLoader>(() => held).mockResolvedValueOnce(null);

  return { loader, release: () => release() };
}

async function renderLibrary(
  { swapGroups = [], ...library }: NutritionLibrary,
  entry: string = COACH_NUTRITION_PATH,
  shellLoader?: ShellLoader,
) {
  const user = userEvent.setup();
  const loader = vi.fn(() => ({ ...library, swapGroups }));
  const router = createMemoryRouter(
    [
      {
        children: [
          {
            Component: NutritionRoute,
            loader,
            path: COACH_NUTRITION_PATH,
            shouldRevalidate,
          },
          {
            Component: () => <h1>New food</h1>,
            path: NEW_FOOD_PATH,
          },
          {
            Component: () => <h1>New recipe</h1>,
            path: NEW_RECIPE_PATH,
          },
          {
            Component: EditorStandIn,
            path: `/coach/${FOOD_EDITOR_ROUTE_SEGMENT}`,
          },
          {
            Component: BuilderStandIn,
            path: `/coach/${RECIPE_EDITOR_ROUTE_SEGMENT}`,
          },
        ],
        loader: shellLoader,
      },
    ],
    { initialEntries: [entry] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Nutrition" });

  return { libraryReads: () => loader.mock.calls.length, router, user };
}
