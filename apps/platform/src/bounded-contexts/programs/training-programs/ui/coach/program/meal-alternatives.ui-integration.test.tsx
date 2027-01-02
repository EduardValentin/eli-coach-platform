// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MOST_ALTERNATIVES,
  type ClientAllergens,
  type Meal,
  type PlaceableRecipe,
  type PlacedAlternative,
  type PlacedRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { stubBrowserApis } from "~test-support/program-session-harness";

import type { AlternativesList } from "./alternatives";
import { MealAlternatives } from "./meal-alternatives";
import { placedRecipeFrom } from "./placing";

const LUNCH: Meal = { id: "lunch", name: "Lunch", time: "13:00" };
const SECOND_MEAL: Meal = { id: "second", name: "Second meal", time: "15:00" };

const LUNCH_TAG = { id: "tag-lunch", label: "Lunch" };
const DINNER_TAG = { id: "tag-dinner", label: "Dinner" };

const SESAME_ALLERGY: ClientAllergens = {
  status: "recorded",
  known: ["sesame"],
  inOwnWords: [],
};

type Ingredient = { name: string; allergens: string[] | null };
type RecipeFacts = {
  name: string;
  kcal: number;
  tagIds?: string[];
  foods?: Ingredient[];
};

const RICE: Ingredient = { name: "Rice", allergens: [] };
const TAHINI: Ingredient = { name: "Tahini", allergens: ["sesame"] };
const STOCK: Ingredient = { name: "Chicken stock", allergens: null };

function recipeOf({
  name,
  kcal,
  tagIds = [LUNCH_TAG.id],
  foods = [RICE],
}: RecipeFacts): PlaceableRecipe {
  return {
    recipeId: name,
    name,
    icon: "fish",
    prepMinutes: 10,
    cookMinutes: 20,
    instructions: "Cook it.",
    tagIds,
    ingredients: foods.map((food, index) => ({
      ...food,
      foodId: food.name,
      grams: 100,
      method: "boiled",
      kcal: index === 0 ? kcal : 0,
      protein: 20,
      carb: 0,
      fat: 10,
    })),
  };
}

const PILAF = recipeOf({ name: "Chicken pilaf", kcal: 596 });
const TURKEY = recipeOf({ name: "Turkey bowl", kcal: 644 });
const LENTILS = recipeOf({ name: "Lentil salad", kcal: 585 });
const BEANS = recipeOf({ name: "Bean salad", kcal: 607 });
const SALMON = recipeOf({
  name: "Salmon plate",
  kcal: 596,
  tagIds: [DINNER_TAG.id],
});
const HUMMUS = recipeOf({ name: "Hummus wrap", kcal: 600, foods: [TAHINI] });
const SOUP = recipeOf({ name: "Chicken soup", kcal: 580, foods: [STOCK] });
const NOODLES = recipeOf({
  name: "Sesame noodles",
  kcal: 700,
  foods: [STOCK, TAHINI],
});
const SAFE_LUNCHES = ["Bean salad", "Lentil salad", "Turkey bowl"];

type ViewStart = {
  original?: Partial<PlacedRecipe>;
  meal?: Meal;
  list?: AlternativesList;
  recipes?: PlaceableRecipe[];
  allergens?: ClientAllergens;
};

function renderAlternatives({
  original,
  meal = LUNCH,
  list: firstList = "suggested",
  recipes = [PILAF, TURKEY, LENTILS, BEANS, SALMON, HUMMUS, SOUP, NOODLES],
  allergens = SESAME_ALLERGY,
}: ViewStart = {}) {
  const onAdd = vi.fn<(alternative: PlacedAlternative) => void>();
  const onList = vi.fn<(list: AlternativesList) => void>();
  const onDone = vi.fn();

  function View() {
    const [list, setList] = useState(firstList);
    const [recipe, setRecipe] = useState<PlacedRecipe>({
      ...placedRecipeFrom(PILAF, "original"),
      ...original,
    });

    return (
      <MealAlternatives
        client={{ firstName: "Mara", allergens }}
        list={list}
        meal={meal}
        nutritionLibrary={{
          recipes,
          foods: [],
          mealTimeTags: [LUNCH_TAG, DINNER_TAG],
        }}
        onAdd={(alternative) => {
          onAdd(alternative);
          setRecipe({
            ...recipe,
            alternatives: [...(recipe.alternatives ?? []), alternative],
          });
        }}
        onDone={onDone}
        onList={(next) => {
          onList(next);
          setList(next);
        }}
        original={recipe}
      />
    );
  }

  render(<View />);

  return { onAdd, onDone, onList, user: userEvent.setup() };
}

function numbered(
  count: number,
  facts: Partial<RecipeFacts> = {},
): PlaceableRecipe[] {
  return Array.from({ length: count }, (_, index) =>
    recipeOf({
      kcal: 596,
      ...facts,
      name: `Item ${String(index + 1).padStart(2, "0")}`,
    }),
  );
}

function names(list: string): (string | null)[] {
  return within(screen.getByRole("list", { name: list }))
    .getAllByRole("heading")
    .map((heading) => heading.textContent);
}

function rowOf(name: string) {
  return within(screen.getByRole("heading", { name }).closest("li")!);
}

function addTo(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Add ${name} as an alternative` });
}

function addButtons(): HTMLElement[] {
  return screen.queryAllByRole("button", { name: /as an alternative$/ });
}

function search(): HTMLElement {
  return screen.getByRole("searchbox", { name: "Search recipes" });
}

function done(): HTMLElement {
  return screen.getByRole("button", { name: "Done" });
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the alternatives view", () => {
  it("names the original with its meal and calories and ends with Done", async () => {
    // arrange
    const { onDone, user } = renderAlternatives();

    // assert
    expect(
      screen.getByRole("heading", { name: "Chicken pilaf" }),
    ).toBeVisible();
    expect(screen.getByText("Lunch · 596 kcal")).toBeVisible();
    expect(search()).toHaveAttribute("placeholder", "Search recipes");

    // act
    await user.click(done());

    // assert
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("pages more than ten recipes and starts a search on its first page", async () => {
    // arrange
    const { user } = renderAlternatives({ recipes: numbered(12) });
    expect(names("Suggested for lunch")).toHaveLength(10);

    // act
    await user.click(screen.getByRole("button", { name: "Go to next page" }));

    // assert
    expect(names("Suggested for lunch")).toEqual(["Item 11", "Item 12"]);

    // act
    await user.type(search(), "item");

    // assert
    expect(names("All recipes")[0]).toBe("Item 01");
  });

  it.each([
    { library: "is empty", recipes: [], title: "No recipes yet" },
    {
      library: "holds only the original",
      recipes: [PILAF],
      title: "No other recipes yet",
    },
  ])(
    "says there is nothing to add when the library $library",
    ({ recipes, title }) => {
      // arrange, act
      renderAlternatives({ recipes });

      // assert
      expect(screen.getByText(title)).toBeVisible();
      expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /^Suggested|^All recipes/ }),
      ).not.toBeInTheDocument();
      expect(done()).toBeVisible();
    },
  );
});

describe("suggestions", () => {
  it("are the safe recipes of the meal, closest in calories first", () => {
    // arrange, act
    renderAlternatives();

    // assert
    expect(
      screen.getByRole("heading", { name: "Suggested for lunch" }),
    ).toBeVisible();
    expect(names("Suggested for lunch")).toEqual(SAFE_LUNCHES);
    expect(rowOf("Turkey bowl").getByText("644 kcal")).toBeVisible();
    expect(rowOf("Turkey bowl").getByText("+48 kcal")).toBeVisible();
    expect(rowOf("Lentil salad").getByText("\u221211 kcal")).toBeVisible();
  });

  it("are measured against the original as it is fitted now", () => {
    // arrange
    const [rice] = placedRecipeFrom(PILAF, "original").ingredients;

    // act
    renderAlternatives({
      original: { servings: 2, ingredients: [{ ...rice!, grams: 200 }] },
    });

    // assert
    expect(screen.getByText("Lunch · 1,192 kcal")).toBeVisible();
    expect(names("Suggested for lunch")[0]).toBe("Turkey bowl");
    expect(rowOf("Turkey bowl").getByText("\u2212548 kcal")).toBeVisible();
  });

  it("come from every safe recipe when no meal time has the meal's name", () => {
    // arrange, act
    renderAlternatives({ meal: SECOND_MEAL });

    // assert
    expect(names("Suggested")).toEqual(["Salmon plate", ...SAFE_LUNCHES]);
  });

  it.each([
    {
      reason: "the meal's recipes are all unsafe",
      meal: LUNCH,
      recipes: [PILAF, HUMMUS, SOUP, SALMON],
      description: "None of your recipes for lunch is safe for Mara.",
    },
    {
      reason: "no recipe is for the meal",
      meal: LUNCH,
      recipes: [SALMON],
      description: "None of your recipes is for lunch.",
    },
    {
      reason: "only the original is for the meal",
      meal: LUNCH,
      recipes: [PILAF, SALMON],
      description: "None of your other recipes is for lunch.",
    },
    {
      reason: "the meal has no meal time and every recipe is unsafe",
      meal: SECOND_MEAL,
      recipes: [HUMMUS, SOUP],
      description: "None of your recipes is safe for Mara.",
    },
  ])(
    "give way to all recipes when $reason",
    async ({ meal, recipes, description }) => {
      // arrange
      const { onList, user } = renderAlternatives({ meal, recipes });
      expect(screen.getByText("Nothing fits")).toBeVisible();
      expect(screen.getByText(description)).toBeVisible();
      expect(screen.queryByRole("list")).not.toBeInTheDocument();

      // act
      await user.click(
        screen.getByRole("button", { name: "Show all recipes" }),
      );

      // assert
      expect(onList).toHaveBeenCalledExactlyOnceWith("all");
      expect(screen.getByRole("list", { name: "All recipes" })).toBeVisible();
      expect(search()).toHaveFocus();
    },
  );
});

describe("all recipes", () => {
  it("list unsafe ones without an add button and say why", () => {
    // arrange, act
    renderAlternatives({ list: "all" });

    // assert
    expect(screen.getByRole("heading", { name: "All recipes" })).toBeVisible();
    expect(names("All recipes")).toEqual([
      "Salmon plate",
      "Hummus wrap",
      "Bean salad",
      "Lentil salad",
      "Chicken soup",
      "Turkey bowl",
      "Sesame noodles",
    ]);
    expect(rowOf("Hummus wrap").getByText("Contains sesame")).toBeVisible();
    expect(
      rowOf("Chicken soup").getByText("Chicken stock · Not checked"),
    ).toBeVisible();
    expect(
      rowOf("Sesame noodles")
        .getAllByText(/^Contains|Not checked$/)
        .map((line) => line.textContent),
    ).toEqual(["Contains sesame", "Chicken stock · Not checked"]);
    for (const name of ["Hummus wrap", "Chicken soup", "Sesame noodles"]) {
      expect(rowOf(name).queryByRole("button")).not.toBeInTheDocument();
    }
  });

  it.each(["suggested", "all"] as const)(
    "are searched from the %s list",
    async (list) => {
      // arrange
      const { user } = renderAlternatives({ list });

      // act
      await user.type(search(), "SAL");

      // assert
      expect(names("All recipes")).toEqual([
        "Salmon plate",
        "Bean salad",
        "Lentil salad",
      ]);

      // act
      await user.clear(search());
      await user.type(search(), "hummus");

      // assert
      expect(rowOf("Hummus wrap").getByText("Contains sesame")).toBeVisible();
      expect(addButtons()).toHaveLength(0);
    },
  );

  it("come back when a search without a match is cleared", async () => {
    // arrange
    const { user } = renderAlternatives();
    await user.type(search(), "zzz");
    expect(screen.getByText("No recipes match")).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "All recipes" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(screen.getByRole("button", { name: "Clear search" }));

    // assert
    expect(search()).toHaveValue("");
    expect(search()).toHaveFocus();
    expect(names("Suggested for lunch")).toEqual(SAFE_LUNCHES);
  });
});

describe("adding an alternative", () => {
  it("gives a copy of the recipe under a new id", async () => {
    // arrange
    const { onAdd, user } = renderAlternatives();

    // act
    await user.click(addTo("Turkey bowl"));

    // assert
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({
      ...placedRecipeFrom(TURKEY, "any"),
      id: expect.stringMatching(/.+/),
    });
    const [alternative] = onAdd.mock.calls[0]!;
    expect(alternative.id).not.toBe(TURKEY.recipeId);
    expect(alternative).not.toHaveProperty("servings");
    for (const ingredient of alternative.ingredients) {
      expect(ingredient).not.toHaveProperty("allergens");
    }
  });

  it("marks the recipe as added and moves the focus to the next one", async () => {
    // arrange
    const { user } = renderAlternatives({
      list: "all",
      recipes: [SALMON, HUMMUS, BEANS],
    });

    // act
    await user.click(addTo("Salmon plate"));

    // assert
    expect(rowOf("Salmon plate").getByText("Added")).toBeVisible();
    expect(rowOf("Salmon plate").queryByRole("button")).not.toBeInTheDocument();
    expect(addTo("Bean salad")).toHaveFocus();

    // act
    await user.click(addTo("Bean salad"));

    // assert
    expect(done()).toHaveFocus();
  });

  it("stops at the most alternatives a recipe holds", async () => {
    // arrange
    const limit = "A recipe holds 5 alternatives at most.";
    const { user } = renderAlternatives({
      list: "all",
      original: {
        alternatives: numbered(MOST_ALTERNATIVES - 1).map((recipe) =>
          placedRecipeFrom(recipe, recipe.recipeId),
        ),
      },
      recipes: [SALMON, HUMMUS, BEANS],
    });
    expect(screen.queryByText(limit)).not.toBeInTheDocument();

    // act
    await user.click(addTo("Salmon plate"));

    // assert
    expect(screen.getByText(limit)).toBeVisible();
    expect(addButtons()).toHaveLength(0);
    expect(rowOf("Hummus wrap").getByText("Contains sesame")).toBeVisible();
    expect(done()).toHaveFocus();
  });
});

describe("a client without recorded allergens", () => {
  const notice =
    "Mara hasn't been asked about allergies yet, so recipes aren't checked against them.";

  it.each([
    { status: "not-asked", notices: 1 },
    { status: "none", notices: 0 },
  ] as const)(
    "can be given every recipe when $status",
    async ({ status, notices }) => {
      // arrange
      const { user } = renderAlternatives({
        allergens: { status },
        recipes: [HUMMUS, SOUP, NOODLES],
      });

      // assert
      expect(names("Suggested for lunch")).toEqual([
        "Hummus wrap",
        "Chicken soup",
        "Sesame noodles",
      ]);
      expect(addButtons()).toHaveLength(3);
      expect(screen.queryAllByText(notice)).toHaveLength(notices);

      // act
      await user.type(search(), "zzz");

      // assert
      expect(screen.queryAllByText(notice)).toHaveLength(notices);
    },
  );
});
