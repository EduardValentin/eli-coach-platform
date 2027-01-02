// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DailyTargetsCalculation,
  type DailyTargets,
  type Meal,
  type MealPlan,
  type PlaceableFood,
  type PlaceableNutrition,
  type PlaceableRecipe,
  type PlacedItem,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { stubBrowserApis } from "~test-support/program-session-harness";

import { MealPicker } from "./meal-picker";
import {
  closestFirst,
  placedFoodFrom,
  placedRecipeFrom,
  remainingShare,
} from "./placing";

const BREAKFAST: Meal = { id: "breakfast", name: "Breakfast", time: "08:00" };
const AFTERNOON: Meal = {
  id: "afternoon",
  name: "Afternoon meal",
  time: "15:00",
};
const DINNER: Meal = { id: "dinner", name: "Dinner", time: "19:00" };
const MEALS = [BREAKFAST, AFTERNOON, DINNER];

const LUNCH_TAG = { id: "tag-lunch", label: "Lunch" };
const DINNER_TAG = { id: "tag-dinner", label: "Dinner" };
const SNACK_TAG = { id: "tag-snack", label: "Snack" };

const GRAMS_PROBLEM = "Enter whole grams from 1 to 99,999";

type RecipeFacts = { name: string; kcal: number; tagIds?: string[] };

function recipeOf({
  name,
  kcal,
  tagIds = [DINNER_TAG.id],
}: RecipeFacts): PlaceableRecipe {
  return {
    recipeId: name,
    name,
    icon: "fish",
    prepMinutes: 10,
    cookMinutes: 20,
    instructions: "Bake it.",
    tagIds,
    ingredients: [
      {
        foodId: `food of ${name}`,
        name: "Salmon",
        grams: 100,
        method: "baked",
        kcal,
        protein: 20,
        carb: 0,
        fat: 10,
        allergens: [],
      },
    ],
  };
}

const SALMON = recipeOf({ name: "Salmon & potatoes", kcal: 692 });
const TROUT = recipeOf({ name: "Baked trout", kcal: 500 });
const STEW = recipeOf({ name: "Chicken stew", kcal: 700 });
const TROUT_SALAD = recipeOf({
  name: "Trout salad",
  kcal: 690,
  tagIds: [LUNCH_TAG.id],
});

const CHICKEN: PlaceableFood = {
  foodId: "chicken",
  name: "Chicken breast",
  category: "protein",
  icon: "poultry",
  kcal: 120,
  protein: 22.5,
  carb: 0,
  fat: 2.6,
  defaultPortionGrams: 140,
};
const APPLE: PlaceableFood = {
  foodId: "apple",
  name: "Apple",
  category: "carb",
  icon: "apple",
  kcal: 52,
  protein: 0.3,
  carb: 14,
  fat: 0.2,
  defaultPortionGrams: 100,
};

const LIBRARY: PlaceableNutrition = {
  recipes: [SALMON, TROUT, STEW, TROUT_SALAD],
  foods: [CHICKEN, APPLE],
  mealTimeTags: [LUNCH_TAG, DINNER_TAG, SNACK_TAG],
};

function targetsOf(dailyCalories: number): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    ageYears: 34,
    heightCm: null,
    weightKg: null,
    gender: "female",
    activityLevel: null,
  });

  return calculation.withDailyCalories(
    calculation.shown(undefined),
    dailyCalories,
  );
}

const SHARE = 692;
const TARGETS = targetsOf(SHARE * MEALS.length);

function planHolding(...breakfast: PlacedItem[]): MealPlan {
  return {
    meals: MEALS,
    filledMeals: breakfast.length
      ? [{ day: "mon", mealId: BREAKFAST.id, items: breakfast }]
      : [],
  };
}

type PickerStart = {
  meal?: Meal;
  mealPlan?: MealPlan;
  dailyTargets?: DailyTargets | null;
  nutritionLibrary?: Partial<PlaceableNutrition>;
  back?: { label: string; onBack: () => void };
};

function renderPicker({
  meal = DINNER,
  mealPlan = planHolding(),
  dailyTargets = TARGETS,
  nutritionLibrary,
  back,
}: PickerStart = {}) {
  const onPlace = vi.fn<(item: PlacedItem) => void>();
  render(
    <MealPicker
      back={back}
      mealName={meal.name}
      nutritionLibrary={{ ...LIBRARY, ...nutritionLibrary }}
      onPlace={onPlace}
      share={remainingShare(mealPlan, "mon", dailyTargets ?? undefined)}
    />,
  );

  return { onPlace, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;

function titles(): (string | null)[] {
  return screen
    .queryAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
}

function rowOf(name: string): HTMLElement {
  return screen.getByRole("heading", { level: 3, name }).closest("li")!;
}

function addTo(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Add ${name}` });
}

function mealTime(): HTMLElement {
  return screen.getByRole("combobox", { name: "Meal time" });
}

function search(kind: "recipes" | "foods"): HTMLElement {
  return screen.getByRole("searchbox", { name: `Search ${kind}` });
}

function gramsOf(name: string): HTMLElement {
  return screen.getByRole("textbox", { name: `Grams of ${name}` });
}

async function chooseMealTime(user: User, name: string) {
  await user.click(mealTime());
  await user.click(await screen.findByRole("option", { name }));
}

async function openFoods(user: User) {
  await user.click(screen.getByRole("tab", { name: "Foods" }));
}

function numbered<Item>(count: number, itemOf: (name: string) => Item): Item[] {
  return Array.from({ length: count }, (_, index) =>
    itemOf(`Item ${String(index + 1).padStart(2, "0")}`),
  );
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the recipes offered for a meal", () => {
  it("start on the meal's own meal time", () => {
    // arrange, act
    renderPicker();

    // assert
    expect(mealTime()).toHaveTextContent("Dinner");
    expect(titles()).not.toContain("Trout salad");
    expect(titles()).toHaveLength(3);
  });

  it("start on all meals when no meal time has the meal's name", () => {
    // arrange, act
    renderPicker({ meal: AFTERNOON });

    // assert
    expect(mealTime()).toHaveTextContent("All meals");
    expect(titles()).toHaveLength(4);
  });

  it("read closest first to the calories left for the meal", () => {
    // arrange, act
    renderPicker({ meal: AFTERNOON });

    // assert
    expect(screen.getByText("Closest to 692 kcal")).toBeVisible();
    expect(titles()).toEqual(
      closestFirst(LIBRARY.recipes, SHARE).map(({ name }) => name),
    );
    expect(titles()).toEqual([
      "Salmon & potatoes",
      "Trout salad",
      "Chicken stew",
      "Baked trout",
    ]);
    expect(
      within(rowOf("Salmon & potatoes")).getByText("692 kcal · 30 min"),
    ).toBeVisible();
  });

  it.each([
    { day: "has no daily calories", dailyTargets: null, eaten: 0 },
    { day: "is over its target", dailyTargets: TARGETS, eaten: 3_000 },
  ])("read by name when the day $day", ({ dailyTargets, eaten }) => {
    // arrange, act
    renderPicker({
      dailyTargets,
      mealPlan: planHolding(
        placedFoodFrom({ ...APPLE, kcal: eaten }, { id: "eaten", grams: 100 }),
      ),
    });

    // assert
    expect(screen.queryByText(/^Closest to/)).not.toBeInTheDocument();
    expect(titles()).toEqual([
      "Baked trout",
      "Chicken stew",
      "Salmon & potatoes",
    ]);
  });

  it("are searched within the chosen meal time", async () => {
    // arrange
    const { user } = renderPicker();

    // act
    await user.type(search("recipes"), "trout");

    // assert
    expect(titles()).toEqual(["Baked trout"]);

    // act
    await chooseMealTime(user, "All meals");

    // assert
    expect(titles()).toEqual(["Trout salad", "Baked trout"]);
  });

  it("are placed as a copy", async () => {
    // arrange
    const { onPlace, user } = renderPicker();

    // act
    await user.click(addTo("Salmon & potatoes"));

    // assert
    expect(onPlace).toHaveBeenCalledExactlyOnceWith({
      ...placedRecipeFrom(SALMON, "any"),
      id: expect.stringMatching(/.+/),
    });
  });
});

describe("the foods offered for a meal", () => {
  it("read by name with their calories per 100 g", async () => {
    // arrange
    const { user } = renderPicker();

    // act
    await openFoods(user);

    // assert
    expect(titles()).toEqual(["Apple", "Chicken breast"]);
    expect(
      within(rowOf("Chicken breast")).getByText("120 kcal / 100 g"),
    ).toBeVisible();
    expect(
      screen.queryByRole("combobox", { name: "Meal time" }),
    ).not.toBeInTheDocument();
  });

  it("open on their usual portion and are placed with the grams she types", async () => {
    // arrange
    const { onPlace, user } = renderPicker();
    await openFoods(user);

    // act
    await user.click(addTo("Chicken breast"));

    // assert
    const grams = gramsOf("Chicken breast");
    expect(addTo("Chicken breast")).toHaveAttribute("aria-expanded", "true");
    expect(grams).toHaveFocus();
    expect(grams).toHaveValue("140");
    expect(within(rowOf("Chicken breast")).getByText("168 kcal")).toBeVisible();

    // act
    await user.keyboard("150");

    // assert
    expect(grams).toHaveValue("150");
    expect(within(rowOf("Chicken breast")).getByText("180 kcal")).toBeVisible();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(onPlace).toHaveBeenCalledExactlyOnceWith({
      ...placedFoodFrom(CHICKEN, { id: "any", grams: 150 }),
      id: expect.stringMatching(/.+/),
    });
  });

  it.each(["", "0", "1.5", "100000"])(
    "are not placed with %j grams",
    async (typed) => {
      // arrange
      const { onPlace, user } = renderPicker();
      await openFoods(user);
      await user.click(addTo("Chicken breast"));
      const grams = gramsOf("Chicken breast");

      // act
      await user.clear(grams);
      if (typed) await user.type(grams, typed);
      await user.click(screen.getByRole("button", { name: "Add food" }));

      // assert
      expect(onPlace).not.toHaveBeenCalled();
      expect(grams).toHaveFocus();
      expect(grams).toHaveAttribute("aria-invalid", "true");
      expect(grams).toHaveAccessibleDescription(`g ${GRAMS_PROBLEM}`);
      expect(screen.getByRole("alert")).toHaveTextContent(GRAMS_PROBLEM);
      expect(
        within(rowOf("Chicken breast")).queryByText(/^\d+ kcal$/),
      ).not.toBeInTheDocument();
    },
  );

  it("open one at a time and close on a second press", async () => {
    // arrange
    const { user } = renderPicker();
    await openFoods(user);
    await user.click(addTo("Chicken breast"));

    // act
    await user.click(addTo("Apple"));

    // assert
    expect(screen.getAllByRole("textbox")).toEqual([gramsOf("Apple")]);
    expect(gramsOf("Apple")).toHaveFocus();
    expect(addTo("Chicken breast")).toHaveAttribute("aria-expanded", "false");

    // act
    await user.click(addTo("Apple"));

    // assert
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(addTo("Apple")).toHaveFocus();
  });

  it("keep the focus in the search when a hidden food comes back", async () => {
    // arrange
    const { user } = renderPicker();
    await openFoods(user);
    await user.click(addTo("Chicken breast"));

    // act
    await user.type(search("foods"), "apple");
    await user.clear(search("foods"));

    // assert
    expect(titles()).toEqual(["Apple", "Chicken breast"]);
    expect(search("foods")).toHaveFocus();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});

describe("moving around the picker", () => {
  it("says in the search field what each tab searches", async () => {
    // arrange
    const { user } = renderPicker();
    const recipesHint = search("recipes").getAttribute("placeholder");

    // act
    await openFoods(user);

    // assert
    expect(recipesHint).toBe("Search recipes");
    expect(search("foods")).toHaveAttribute("placeholder", "Search foods");
  });

  it("keeps each tab's own search", async () => {
    // arrange
    const { user } = renderPicker();
    await user.type(search("recipes"), "trout");

    // act
    await openFoods(user);
    await user.type(search("foods"), "apple");
    await user.click(screen.getByRole("tab", { name: "Recipes" }));

    // assert
    expect(search("recipes")).toHaveValue("trout");
    expect(titles()).toEqual(["Baked trout"]);

    // act
    await openFoods(user);

    // assert
    expect(search("foods")).toHaveValue("apple");
    expect(titles()).toEqual(["Apple"]);
  });

  it("pages a long list ten at a time and starts a new search on its first page", async () => {
    // arrange
    const { user } = renderPicker({
      nutritionLibrary: {
        recipes: numbered(34, (name) => recipeOf({ name, kcal: SHARE })),
      },
    });
    expect(titles()).toHaveLength(10);
    expect(screen.getByText("Showing 1–10 of 34")).toBeVisible();
    const firstRow = rowOf("Item 01");
    const next = screen.getByRole("button", { name: "Go to next page" });

    // act
    await user.click(next);

    // assert
    expect(screen.getByText("Showing 11–20 of 34")).toBeVisible();
    expect(titles()[0]).toBe("Item 11");
    expect(next).toHaveFocus();
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
      firstRow,
    );

    // act
    await user.type(search("recipes"), "item");

    // assert
    expect(screen.getByText("Showing 1–10 of 34")).toBeVisible();
  });

  it("pages foods too", async () => {
    // arrange
    const { user } = renderPicker({
      nutritionLibrary: {
        foods: numbered(12, (name) => ({ ...APPLE, foodId: name, name })),
      },
    });
    await openFoods(user);

    // act
    await user.click(screen.getByRole("button", { name: "Go to next page" }));

    // assert
    expect(titles()).toEqual(["Item 11", "Item 12"]);
  });

  it("has no pager for ten or fewer", () => {
    // arrange, act
    renderPicker();

    // assert
    expect(
      screen.queryByRole("navigation", { name: "pagination" }),
    ).not.toBeInTheDocument();
  });

  it("offers a way back, named by its panel, only when there is one", async () => {
    // arrange
    const onBack = vi.fn();
    const { user } = renderPicker({ back: { label: "Back to meal", onBack } });

    // act
    await user.click(screen.getByRole("button", { name: "Back to meal" }));

    // assert
    expect(onBack).toHaveBeenCalledOnce();

    // act
    cleanup();
    renderPicker();

    // assert
    expect(
      screen.queryByRole("button", { name: /^Back to/ }),
    ).not.toBeInTheDocument();
  });
});

describe("a picker with nothing to show", () => {
  it("says when the library is empty", async () => {
    // arrange
    const { user } = renderPicker({
      nutritionLibrary: { recipes: [], foods: [] },
    });

    // assert
    expect(screen.getByText("No recipes yet")).toBeVisible();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    // act
    await openFoods(user);

    // assert
    expect(screen.getByText("No foods yet")).toBeVisible();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it.each(["recipes", "foods"] as const)(
    "clears a search that matches no %s",
    async (kind) => {
      // arrange
      const { user } = renderPicker();
      if (kind === "foods") await openFoods(user);
      await user.type(search(kind), "zzz");
      expect(screen.getByText(`No ${kind} match`)).toBeVisible();

      // act
      await user.click(screen.getByRole("button", { name: "Clear search" }));

      // assert
      expect(search(kind)).toHaveValue("");
      expect(search(kind)).toHaveFocus();
      expect(titles()).not.toHaveLength(0);
    },
  );

  it("switches to all meals when the meal time has no recipes", async () => {
    // arrange
    const { user } = renderPicker({
      nutritionLibrary: { recipes: [TROUT_SALAD] },
    });
    expect(screen.getByText("No recipes for Dinner")).toBeVisible();

    // act
    await user.click(screen.getByRole("button", { name: "Show all meals" }));

    // assert
    expect(mealTime()).toHaveTextContent("All meals");
    await waitFor(() => expect(mealTime()).toHaveFocus());
    expect(titles()).toEqual(["Trout salad"]);
  });
});
