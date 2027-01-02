// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  OwnRecipe as OwnRecipeContent,
  OwnRecipeView,
} from "~/bounded-contexts/programs/training-programs/public/own-recipe";
import {
  CLIENT_PROGRAM_PATH,
  ownRecipePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";

import { OwnRecipe } from "./own-recipe";

const PHOTO_PATH = "/api/client/program/recipes/pilaf/photo/dish";

const PILAF: OwnRecipeContent = {
  name: "Chicken pilaf",
  icon: "pot",
  weekday: "mon",
  mealName: "Lunch",
  servings: 1,
  minutes: 35,
  macros: { kcal: 596, protein: 52, carb: 52, fat: 20 },
  ingredients: [
    { name: "Chicken breast", grams: 140, method: "pan-fried" },
    { name: "Rice", grams: 60, method: "boiled" },
    { name: "Carrot", grams: 80, method: "steamed" },
    { name: "Olive oil", grams: 10, method: "raw" },
  ],
  steps: [
    "Brown the chicken.",
    "Add the carrot.",
    "Stir in the rice.",
    "Simmer until tender.",
  ],
  photoPath: PHOTO_PATH,
};

const SIXTY_CHARACTERS =
  "Slow roasted chicken with lemon, thyme, garlic and rice pila";

function renderView(view: OwnRecipeView, week: number | null = null) {
  return render(
    <MemoryRouter
      initialEntries={[
        ownRecipePath({ placedRecipeId: "placed", versionNumber: 2, week }),
      ]}
    >
      <OwnRecipe view={view} />
    </MemoryRouter>,
  );
}

function renderRecipe(change: Partial<OwnRecipeContent> = {}) {
  return renderView({ state: "recipe", recipe: { ...PILAF, ...change } });
}

function card(name: string): HTMLElement {
  return screen.getByRole("region", { name });
}

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("her recipe page", () => {
  it("is headed by the recipe's name, which takes focus on arrival", () => {
    renderRecipe();

    expect(
      screen.getByRole("heading", { level: 1, name: "Chicken pilaf" }),
    ).toHaveFocus();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 });
  });

  it("shows where the recipe sits, its servings and time, and its calories and macros", () => {
    renderRecipe();

    expect(screen.getByText("Monday · Lunch")).toBeVisible();
    expect(screen.getByText("1 serving · 35 min")).toBeVisible();
    expect(
      screen
        .getAllByRole("term")
        .map((term) => [
          term.textContent,
          term.nextElementSibling?.textContent,
        ]),
    ).toEqual([
      ["kcal", "596"],
      ["P", "52g"],
      ["C", "52g"],
      ["F", "20g"],
    ]);
  });

  it("writes calories as her day card does", () => {
    renderRecipe({ macros: { ...PILAF.macros, kcal: 1040 } });

    expect(screen.getByText("1,040")).toBeVisible();
  });

  it("lists each ingredient with its cooking method and her grams, and nothing to press", () => {
    renderRecipe();

    const ingredients = card("Ingredients");
    const rows = within(within(ingredients).getByRole("list"))
      .getAllByRole("listitem")
      .map((row) =>
        [...row.querySelectorAll("p")].map((text) => text.textContent),
      );
    expect(rows).toEqual([
      ["Chicken breast", "Pan-fried", "140 g"],
      ["Rice", "Boiled", "60 g"],
      ["Carrot", "Steamed", "80 g"],
      ["Olive oil", "Raw", "10 g"],
    ]);
    expect(within(ingredients).queryByRole("button")).toBeNull();
  });
});

describe("the method", () => {
  it("numbers two or more steps", () => {
    renderRecipe();

    const steps = within(card("Method")).getByRole("list");
    expect(steps.tagName).toBe("OL");
    expect(
      within(steps)
        .getAllByRole("listitem")
        .map((step) => step.textContent),
    ).toEqual(PILAF.steps);
  });

  it("writes one step as a paragraph", () => {
    renderRecipe({ steps: ["Mix everything."] });

    const method = card("Method");
    expect(within(method).getByText("Mix everything.").tagName).toBe("P");
    expect(within(method).queryByRole("list")).toBeNull();
  });

  it("is left out without steps", () => {
    renderRecipe({ steps: [] });

    expect(screen.queryByRole("heading", { name: "Method" })).toBeNull();
    expect(card("Ingredients")).toBeVisible();
  });
});

describe("going back to her program", () => {
  it.each([
    [3, "/client/program?week=3&day=mon&view=nutrition"],
    [null, "/client/program?day=mon&view=nutrition"],
  ])("with week %s in the address leads to %s", (week, address) => {
    renderView({ state: "recipe", recipe: PILAF }, week);

    expect(screen.getByRole("link", { name: "Program" })).toHaveAttribute(
      "href",
      address,
    );
  });

  it("leaves out a week that is no week", () => {
    render(
      <MemoryRouter initialEntries={["/client/recipes/placed?week=soon"]}>
        <OwnRecipe view={{ state: "recipe", recipe: PILAF }} />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Program" })).toHaveAttribute(
      "href",
      "/client/program?day=mon&view=nutrition",
    );
  });
});

describe("the recipe's visual", () => {
  it("is its photo, and its icon once the photo fails to load", () => {
    const { container } = renderRecipe();
    const photo = container.querySelector("img");
    expect(photo).toHaveAttribute("src", PHOTO_PATH);

    fireEvent.error(photo!);

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("header svg")).toBeInTheDocument();
  });

  it("is its icon without a photo", () => {
    const { container } = renderRecipe({ photoPath: null });

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("header svg")).toBeInTheDocument();
  });

  it.each([PHOTO_PATH, null])(
    "is hidden from screen readers with photo %s",
    (photoPath) => {
      renderRecipe({ photoPath });

      expect(screen.queryByRole("img")).toBeNull();
      expect(screen.queryByRole("presentation")).toBeNull();
    },
  );
});

describe("long names", () => {
  it("are written in full", () => {
    renderRecipe({
      name: SIXTY_CHARACTERS,
      ingredients: [
        { name: SIXTY_CHARACTERS, grams: 140, method: "pan-fried" },
      ],
    });

    const names = screen.getAllByText(SIXTY_CHARACTERS);
    expect(names).toHaveLength(2);
    for (const name of names) {
      expect(name.className).not.toMatch(/truncate|line-clamp/);
    }
  });
});

describe("a recipe that is not found", () => {
  it("says so and leads to her program", () => {
    renderView({ state: "not-found" });

    expect(
      screen.getByRole("heading", { level: 1, name: "Recipe" }),
    ).toHaveFocus();
    expect(screen.getByText("We couldn't find this recipe")).toBeVisible();
    expect(
      screen.getByText(
        "It may have changed since your program was shared. Your program always has the latest.",
      ),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Go to your program" }),
    ).toHaveAttribute("href", CLIENT_PROGRAM_PATH);
    expect(screen.queryByRole("link", { name: "Program" })).toBeNull();
  });
});
