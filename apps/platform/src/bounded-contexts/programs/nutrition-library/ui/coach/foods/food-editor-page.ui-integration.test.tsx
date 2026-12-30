// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { Toaster } from "~/shared/design-system/toast";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, redirect, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { clientAction as editFood } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/foods/food";
import { clientAction as createFood } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/foods/foods";
import type {
  FoodRequest,
  FoodView,
  NutritionTagView,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  COACH_NUTRITION_PATH,
  FOOD_EDITOR_ROUTE_SEGMENT,
  foodEditorPath,
  NEW_FOOD_PATH,
  NUTRITION_LIBRARY_API_PATHS,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import FoodEditorRoute from "./food-editor-page";
import NutritionRoute from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/nutrition-page";
import { stubMatchMedia } from "~test-support/viewport";

const TAGS: NutritionTagView[] = [
  { id: "mt-breakfast", family: "meal-time", label: "Breakfast" },
  { id: "mt-lunch", family: "meal-time", label: "Lunch" },
  { id: "cp-luteal", family: "cycle-phase", label: "Luteal" },
  { id: "nu-omega3", family: "nutrient", label: "Omega-3" },
  { id: "di-vegetarian", family: "dietary", label: "Vegetarian" },
  { id: "di-lactose-free", family: "dietary", label: "Lactose-free" },
];

const OATS: FoodView = {
  id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  name: "Oats",
  category: "carb",
  icon: "grain",
  kcal: 389,
  protein: 16.9,
  carb: 66.3,
  fat: 6.9,
  defaultPortionGrams: 40,
  tagIds: ["mt-breakfast", "di-vegetarian"],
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
  tagIds: ["nu-omega3"],
  allergens: null,
};

const YOGURT: FoodView = {
  id: "3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f",
  name: "Yogurt",
  category: "protein",
  icon: "dairy",
  kcal: 59,
  protein: 10,
  carb: 3.6,
  fat: 0.4,
  defaultPortionGrams: 150,
  tagIds: [],
  allergens: ["milk"],
};

const RICE: FoodView = {
  id: "4d5e6f7a-8b9c-4d1e-9f2a-3b4c5d6e7f8a",
  name: "Rice",
  category: "carb",
  icon: "grain",
  kcal: 130,
  protein: 2.7,
  carb: 28,
  fat: 0.3,
  defaultPortionGrams: 180,
  tagIds: [],
  allergens: [],
};

const LIBRARY = [OATS, SALMON, YOGURT, RICE];
const UNKNOWN_ID = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";
const SAVE_FAILED = "We couldn't save the food. Try again in a moment.";
const MACRO_PROBLEM = "Enter a value from 0 to 9,999.99";
const PORTION_PROBLEM = "Enter whole grams up to 99,999";
const NOT_CHECKED = "Not checked";
const ALLERGEN_PROBLEM = "Pick an allergen from the list, or clear this text";

const server = setupServer();

let sentBodies: { method: string; path: string; body: unknown }[] = [];

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
  stubMatchMedia(() => false);
});

beforeEach(() => {
  sentBodies = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

describe("a new food", () => {
  it("starts as a Protein with the neutral icon, blank values, a 100 g portion, no tag and nothing flagged", async () => {
    // arrange, act
    await renderEditor(NEW_FOOD_PATH);

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "New food" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Name (required)" }),
    ).toHaveValue("");
    expect(
      screen.getByRole("combobox", { name: "Category" }),
    ).toHaveTextContent("Protein");
    expect(screen.getByRole("button", { name: "Other" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen
        .getAllByRole("button", { pressed: true })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Other"]);
    for (const amount of ["Calories", "Protein (g)", "Carbs (g)", "Fat (g)"]) {
      expect(screen.getByRole("spinbutton", { name: amount })).toHaveValue(
        null,
      );
    }
    expect(
      screen.getByRole("spinbutton", { name: "Default portion (g)" }),
    ).toHaveValue(100);
    expect(
      screen.getByRole("spinbutton", { name: "Default portion (g)" }),
    ).toHaveAccessibleDescription("Proposed when the food enters a recipe.");
    for (const tag of TAGS) {
      expect(
        screen.getByRole("checkbox", { name: tag.label }),
      ).not.toBeChecked();
    }
    expect(screen.queryByText("Give the food a name")).toBeNull();
    expect(screen.getByRole("button", { name: "Create food" })).toBeDisabled();
  });

  it("groups the tags under their four families", async () => {
    // arrange, act
    await renderEditor(NEW_FOOD_PATH);

    // assert
    const tags = within(
      screen.getByRole("region", { name: "Tags" }),
    ).getAllByRole("group");
    expect(
      tags.map((family) => [
        family.querySelector("legend")?.textContent,
        within(family)
          .getAllByRole("checkbox")
          .map((tag) => tag.getAttribute("aria-label")),
      ]),
    ).toEqual([
      ["Meal-time", ["Breakfast", "Lunch"]],
      ["Cycle phase", ["Luteal"]],
      ["Nutrient / benefit", ["Omega-3"]],
      ["Dietary", ["Vegetarian", "Lactose-free"]],
    ]);
  });

  it("shows a problem under its field once she starts filling the form", async () => {
    // arrange
    const user = await renderEditor(NEW_FOOD_PATH);

    // act
    await user.type(
      screen.getByRole("textbox", { name: "Name (required)" }),
      "O",
    );
    await user.clear(screen.getByRole("textbox", { name: "Name (required)" }));

    // assert
    const name = screen.getByRole("textbox", { name: "Name (required)" });
    expect(name).toHaveAccessibleDescription("Give the food a name");
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Create food" })).toBeDisabled();
  });

  it.each([
    { entered: "  SALMON ", problem: "A food with this name already exists" },
    { entered: "n".repeat(81), problem: "Keep the name to 80 characters" },
  ])(
    "refuses the name $entered with “$problem” and keeps Create disabled",
    async ({ entered, problem }) => {
      // arrange
      const user = await renderEditor(NEW_FOOD_PATH);

      // act
      await enter(user, "Name (required)", entered);

      // assert
      expect(
        screen.getByRole("textbox", { name: "Name (required)" }),
      ).toHaveAccessibleDescription(problem);
      expect(
        screen.getByRole("button", { name: "Create food" }),
      ).toBeDisabled();
    },
  );

  it("counts the name's length after trimming the spaces around it", async () => {
    // arrange
    const user = await renderEditor(NEW_FOOD_PATH);

    // act
    await enter(user, "Name (required)", `  ${"n".repeat(80)}  `);

    // assert
    expect(
      screen.getByRole("textbox", { name: "Name (required)" }),
    ).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("button", { name: "Create food" })).toBeEnabled();
  });

  it.each([
    { field: "Calories", entered: "10000", problem: MACRO_PROBLEM },
    { field: "Protein (g)", entered: "1.234", problem: MACRO_PROBLEM },
    { field: "Carbs (g)", entered: "-1", problem: MACRO_PROBLEM },
    { field: "Fat (g)", entered: "9999.991", problem: MACRO_PROBLEM },
    { field: "Default portion (g)", entered: "0.5", problem: PORTION_PROBLEM },
    {
      field: "Default portion (g)",
      entered: "100000",
      problem: PORTION_PROBLEM,
    },
  ])(
    "refuses $entered in $field with “$problem”, keeping what she typed",
    async ({ field, entered, problem }) => {
      // arrange
      const user = await renderEditor(NEW_FOOD_PATH);
      await enter(user, "Name (required)", "Chicken breast");

      // act
      await enterAmount(user, field, entered);

      // assert
      const amount = screen.getByRole("spinbutton", { name: field });
      expect(amount).toHaveAccessibleDescription(
        expect.stringContaining(problem),
      );
      expect(amount).toHaveAttribute("aria-invalid", "true");
      expect(amount).toHaveValue(Number(entered));
      expect(
        screen.getByRole("button", { name: "Create food" }),
      ).toBeDisabled();
    },
  );

  it("accepts the highest values, two decimals and whole grams", async () => {
    // arrange
    const user = await renderEditor(NEW_FOOD_PATH);
    await enter(user, "Name (required)", "Chicken breast");

    // act
    await enterAmount(user, "Calories", "9999.99");
    await enterAmount(user, "Protein (g)", "0.01");
    await enterAmount(user, "Default portion (g)", "99999");

    // assert
    expect(screen.queryByText(MACRO_PROBLEM)).toBeNull();
    expect(screen.queryByText(PORTION_PROBLEM)).toBeNull();
    expect(screen.getByRole("button", { name: "Create food" })).toBeEnabled();
  });

  it("chooses the icon and the tags from the keyboard", async () => {
    // arrange
    const user = await renderEditor(NEW_FOOD_PATH);
    screen.getByRole("button", { name: "Poultry" }).focus();

    // act
    await user.keyboard("{Enter}");
    screen.getByRole("checkbox", { name: "Lunch" }).focus();
    await user.keyboard(" ");

    // assert
    expect(screen.getByRole("button", { name: "Poultry" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Other" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("checkbox", { name: "Lunch" })).toBeChecked();
  });

  it("creates the food with blank values as 0 and returns to the library with a confirmation", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(NEW_FOOD_PATH);
    await enter(user, "Name (required)", "  Chicken breast ");
    await choose(user, "Category", "Fat");
    await user.click(screen.getByRole("button", { name: "Poultry" }));
    await enterAmount(user, "Calories", "165");
    await enterAmount(user, "Protein (g)", "31");
    await enterAmount(user, "Fat (g)", "3.6");
    await enterAmount(user, "Default portion (g)", "");
    await user.click(screen.getByRole("checkbox", { name: "Lactose-free" }));
    await user.click(screen.getByRole("checkbox", { name: "Lunch" }));

    // act
    await user.click(screen.getByRole("button", { name: "Create food" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Food created")).toBeInTheDocument();
    expect(sentBodies).toEqual([
      {
        method: "POST",
        path: NUTRITION_LIBRARY_API_PATHS.foods,
        body: {
          name: "  Chicken breast ",
          category: "fat",
          icon: "poultry",
          kcal: 165,
          protein: 31,
          carb: 0,
          fat: 3.6,
          defaultPortionGrams: 0,
          tagIds: ["di-lactose-free", "mt-lunch"],
          allergens: null,
        },
      },
    ]);
  });

  it("shows a name taken while she was filling the form on the name field and keeps her entries", async () => {
    // arrange
    server.use(
      http.post(`*${NUTRITION_LIBRARY_API_PATHS.foods}`, () =>
        HttpResponse.json({ problems: { name: "taken" } }, { status: 422 }),
      ),
    );
    const user = await renderEditor(NEW_FOOD_PATH);
    await enter(user, "Name (required)", "Quinoa");
    await enterAmount(user, "Calories", "368");
    await user.click(screen.getByRole("checkbox", { name: "Vegetarian" }));

    // act
    await user.click(screen.getByRole("button", { name: "Create food" }));

    // assert
    const name = screen.getByRole("textbox", { name: "Name (required)" });
    expect(
      await screen.findByText("A food with this name already exists"),
    ).toBeInTheDocument();
    expect(name).toHaveAccessibleDescription(
      "A food with this name already exists",
    );
    expect(name).toHaveFocus();
    expect(name).toHaveValue("Quinoa");
    expect(screen.getByRole("spinbutton", { name: "Calories" })).toHaveValue(
      368,
    );
    expect(screen.getByRole("checkbox", { name: "Vegetarian" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Create food" })).toBeDisabled();

    // act
    await enter(user, "Name (required)", "Red quinoa");

    // assert
    expect(name).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("button", { name: "Create food" })).toBeEnabled();
  });

  it("words a save the server could not make as a failure and keeps her entries", async () => {
    // arrange
    server.use(
      http.post(
        `*${NUTRITION_LIBRARY_API_PATHS.foods}`,
        () => new HttpResponse("Internal Server Error", { status: 500 }),
      ),
    );
    const user = await renderEditor(NEW_FOOD_PATH);
    await enter(user, "Name (required)", "Quinoa");

    // act
    await user.click(screen.getByRole("button", { name: "Create food" }));

    // assert
    expect(await screen.findByText(SAVE_FAILED)).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Name (required)" }),
    ).toHaveValue("Quinoa");
    expect(screen.getByRole("button", { name: "Create food" })).toBeEnabled();
  });
});

describe("editing a food", () => {
  it("opens with the food's saved values", async () => {
    // arrange, act
    await renderEditor(foodEditorPath(OATS.id));

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Edit food" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Name (required)" }),
    ).toHaveValue("Oats");
    expect(
      screen.getByRole("combobox", { name: "Category" }),
    ).toHaveTextContent("Carb");
    expect(screen.getByRole("button", { name: "Grain" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("spinbutton", { name: "Calories" })).toHaveValue(
      389,
    );
    expect(screen.getByRole("spinbutton", { name: "Protein (g)" })).toHaveValue(
      16.9,
    );
    expect(screen.getByRole("spinbutton", { name: "Carbs (g)" })).toHaveValue(
      66.3,
    );
    expect(screen.getByRole("spinbutton", { name: "Fat (g)" })).toHaveValue(
      6.9,
    );
    expect(
      screen.getByRole("spinbutton", { name: "Default portion (g)" }),
    ).toHaveValue(40);
    expect(screen.getByRole("checkbox", { name: "Breakfast" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Vegetarian" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Lunch" })).not.toBeChecked();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Save changes" }),
      ).toBeEnabled(),
    );
  });

  it("keeps its own name free while flagging another food's", async () => {
    // arrange
    const user = await renderEditor(foodEditorPath(OATS.id));

    // act
    await enter(user, "Name (required)", " oats ");

    // assert
    expect(
      screen.getByRole("textbox", { name: "Name (required)" }),
    ).not.toHaveAttribute("aria-invalid");

    // act
    await enter(user, "Name (required)", "salmon");

    // assert
    expect(
      screen.getByRole("textbox", { name: "Name (required)" }),
    ).toHaveAccessibleDescription("A food with this name already exists");
  });

  it("saves the whole food and returns to the library with a confirmation", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(foodEditorPath(OATS.id));
    await enter(user, "Name (required)", "Rolled oats");
    await user.click(screen.getByRole("checkbox", { name: "Breakfast" }));
    await enterAmount(user, "Calories", "375");

    // act
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Food updated")).toBeInTheDocument();
    expect(sentBodies).toEqual([
      {
        method: "PUT",
        path: `${NUTRITION_LIBRARY_API_PATHS.foods}/${OATS.id}`,
        body: {
          name: "Rolled oats",
          category: "carb",
          icon: "grain",
          kcal: 375,
          protein: 16.9,
          carb: 66.3,
          fat: 6.9,
          defaultPortionGrams: 40,
          tagIds: ["di-vegetarian"],
          allergens: null,
        },
      },
    ]);
  });

  it("returns to the library for a food the library does not hold", async () => {
    // arrange, act
    await renderEditor(foodEditorPath(UNKNOWN_ID), "Nutrition");

    // assert
    expect(screen.getByRole("link", { name: "New food" })).toBeVisible();
  });

  it.each(["Cancel", "Back to foods"])(
    "returns to the library through %s without saving",
    async (leave) => {
      // arrange
      const user = await renderEditor(foodEditorPath(SALMON.id));
      await enter(user, "Name (required)", "Wild salmon");

      // act
      await user.click(screen.getByRole("link", { name: leave }));

      // assert
      expect(
        await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
      ).toBeInTheDocument();
      expect(sentBodies).toEqual([]);
    },
  );
});

describe("the way back to the library", () => {
  const LIBRARY_VIEW = "?category=protein&page=2";
  const LIBRARY_VIEW_PATH = `${COACH_NUTRITION_PATH}${LIBRARY_VIEW}`;

  it.each(["Cancel", "Back to foods"])(
    "leads %s to the library view she opened the editor from",
    async (leave) => {
      // arrange
      const { router, user } = await openEditor({
        pathname: foodEditorPath(SALMON.id),
        state: { library: LIBRARY_VIEW },
      });

      // act
      await user.click(screen.getByRole("link", { name: leave }));

      // assert
      expect(
        await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
      ).toBeInTheDocument();
      expect(addressOf(router)).toBe(LIBRARY_VIEW_PATH);
    },
  );

  it("leads Cancel and Back to foods to the plain library when the editor was opened by its address", async () => {
    // arrange, act
    await renderEditor(foodEditorPath(SALMON.id));

    // assert
    for (const leave of ["Cancel", "Back to foods"]) {
      expect(screen.getByRole("link", { name: leave })).toHaveAttribute(
        "href",
        COACH_NUTRITION_PATH,
      );
    }
  });

  it.each([
    {
      opened: "from a library view",
      state: { library: LIBRARY_VIEW },
      landing: LIBRARY_VIEW_PATH,
    },
    {
      opened: "by its address",
      state: null,
      landing: COACH_NUTRITION_PATH,
    },
  ])(
    "lands a save on $landing when the editor was opened $opened",
    async ({ state, landing }) => {
      // arrange
      acceptSaves();
      const { router, user } = await openEditor({
        pathname: foodEditorPath(SALMON.id),
        state,
      });
      await enter(user, "Name (required)", "Wild salmon");

      // act
      await saveChanges(user);

      // assert
      expect(
        await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
      ).toBeInTheDocument();
      expect(addressOf(router)).toBe(landing);
    },
  );

  it("follows a save that redirects outside the library", async () => {
    // arrange
    server.use(
      http.put(`*${NUTRITION_LIBRARY_API_PATHS.foods}/:foodId`, () =>
        HttpResponse.json({ redirectTo: foodEditorPath(OATS.id) }),
      ),
    );
    const { router, user } = await openEditor({
      pathname: foodEditorPath(SALMON.id),
      state: { library: LIBRARY_VIEW },
    });
    await enter(user, "Name (required)", "Wild salmon");

    // act
    await saveChanges(user);

    // assert
    expect(await screen.findByDisplayValue("Oats")).toBeInTheDocument();
    expect(addressOf(router)).toBe(foodEditorPath(OATS.id));
  });
});

describe("a food's allergens", () => {
  it("starts a new food as not checked, which can be saved", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(NEW_FOOD_PATH);

    // assert
    expect(screen.getByText(NOT_CHECKED)).toBeInTheDocument();
    expect(allergensField()).toHaveAccessibleDescription(NOT_CHECKED);
    expect(noAllergens()).not.toBeChecked();

    // act
    await enter(user, "Name (required)", "Chicken breast");
    await user.click(screen.getByRole("button", { name: "Create food" }));

    // assert
    await waitFor(() => expect(sentAllergens()).toEqual([null]));
  });

  it("picks several allergens by their related words", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(NEW_FOOD_PATH);
    await enter(user, "Name (required)", "Seafood chowder");

    // act
    await user.type(allergensField(), "shrimp{Enter}");
    await user.type(allergensField(), "lactose{Enter}");

    // assert
    expect(chosenAllergens()).toEqual(["Crustaceans", "Milk"]);
    expect(screen.queryByText(NOT_CHECKED)).not.toBeInTheDocument();
    expect(allergensField()).not.toHaveAccessibleDescription();

    // act
    await user.click(screen.getByRole("button", { name: "Create food" }));

    // assert
    await waitFor(() =>
      expect(sentAllergens()).toEqual([["crustaceans", "milk"]]),
    );
  });

  it("returns to not checked when the last allergen is removed", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(foodEditorPath(YOGURT.id));

    // act
    await user.click(screen.getByRole("button", { name: "Remove Milk" }));

    // assert
    expect(chosenAllergens()).toEqual([]);
    expect(screen.getByText(NOT_CHECKED)).toBeInTheDocument();

    // act
    await saveChanges(user);

    // assert
    await waitFor(() => expect(sentAllergens()).toEqual([null]));
  });

  it("removes the picked allergens when “No allergens” is ticked", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(foodEditorPath(YOGURT.id));

    // act
    await user.click(noAllergens());

    // assert
    expect(noAllergens()).toBeChecked();
    expect(chosenAllergens()).toEqual([]);
    expect(screen.queryByText(NOT_CHECKED)).not.toBeInTheDocument();

    // act
    await saveChanges(user);

    // assert
    await waitFor(() => expect(sentAllergens()).toEqual([[]]));
  });

  it("unticks “No allergens” when an allergen is picked", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(foodEditorPath(YOGURT.id));
    await user.click(noAllergens());

    // act
    await user.type(allergensField(), "fish{Enter}");

    // assert
    expect(noAllergens()).not.toBeChecked();
    expect(chosenAllergens()).toEqual(["Fish"]);

    // act
    await saveChanges(user);

    // assert
    await waitFor(() => expect(sentAllergens()).toEqual([["fish"]]));
  });

  it("returns to not checked when “No allergens” is unticked", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(foodEditorPath(YOGURT.id));
    await user.click(noAllergens());

    // act
    await user.click(noAllergens());

    // assert
    expect(noAllergens()).not.toBeChecked();
    expect(screen.getByText(NOT_CHECKED)).toBeInTheDocument();

    // act
    await saveChanges(user);

    // assert
    await waitFor(() => expect(sentAllergens()).toEqual([null]));
  });

  it("keeps a stored “No allergens” through a change to another field", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(foodEditorPath(RICE.id));

    // assert
    expect(noAllergens()).toBeChecked();
    expect(screen.queryByText(NOT_CHECKED)).not.toBeInTheDocument();

    // act
    await enter(user, "Name (required)", "White rice");
    await saveChanges(user);

    // assert
    await waitFor(() => expect(sentAllergens()).toEqual([[]]));
  });

  it("holds the save while the field has unfinished text and says why once she tries", async () => {
    // arrange
    acceptSaves();
    const user = await renderEditor(foodEditorPath(YOGURT.id));
    await waitFor(() => expect(saveButton()).toBeEnabled());

    // act
    await user.type(allergensField(), "shelfish");

    // assert
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(screen.queryByText(ALLERGEN_PROBLEM)).not.toBeInTheDocument();

    // act
    await user.click(saveButton());

    // assert
    expect(await screen.findByText(ALLERGEN_PROBLEM)).toBeInTheDocument();
    expect(allergensField()).toHaveAttribute("aria-invalid", "true");
    expect(allergensField()).toHaveAccessibleDescription(ALLERGEN_PROBLEM);
    expect(allergensField()).toHaveValue("shelfish");
    expect(sentBodies).toEqual([]);

    // act
    await user.type(allergensField(), "{Backspace}");

    // assert
    expect(allergensField()).toHaveValue("shelfis");
    expect(screen.getByText(ALLERGEN_PROBLEM)).toBeInTheDocument();

    // act
    await user.clear(allergensField());

    // assert
    expect(screen.queryByText(ALLERGEN_PROBLEM)).not.toBeInTheDocument();
    expect(allergensField()).not.toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it("shows the problem at once when Enter picks nothing, beside “Not checked”", async () => {
    // arrange
    const user = await renderEditor(NEW_FOOD_PATH);

    // act
    await user.type(allergensField(), "kiwi{Enter}");

    // assert
    expect(screen.getByText(ALLERGEN_PROBLEM)).toBeInTheDocument();
    expect(allergensField()).toHaveAccessibleDescription(
      `${NOT_CHECKED} ${ALLERGEN_PROBLEM}`,
    );
  });

  it("drops the problem once she picks an allergen", async () => {
    // arrange
    const user = await renderEditor(foodEditorPath(YOGURT.id));
    await user.type(allergensField(), "shelfish{Enter}");

    // act
    await user.type(allergensField(), "{Backspace>5/}llfish{Enter}");

    // assert
    expect(chosenAllergens()).toEqual(["Milk", "Crustaceans"]);
    expect(screen.queryByText(ALLERGEN_PROBLEM)).not.toBeInTheDocument();
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it.each(["shelfish", "lactose"])(
    "ticks “No allergens” in one press over the unfinished text “%s” without ever showing the problem",
    async (unfinished) => {
      // arrange
      acceptSaves();
      const user = await renderEditor(foodEditorPath(YOGURT.id));
      await user.type(allergensField(), unfinished);
      const problemsSeen = watchForText(ALLERGEN_PROBLEM);

      // act
      await user.click(noAllergens());

      // assert
      expect(noAllergens()).toBeChecked();
      expect(allergensField()).toHaveValue("");
      await waitFor(() => expect(saveButton()).toBeEnabled());

      // act
      await saveChanges(user);

      // assert
      await waitFor(() => expect(sentAllergens()).toEqual([[]]));
      expect(problemsSeen()).toBe(0);
    },
  );

  it("announces each change and stays silent on load", async () => {
    // arrange
    const user = await renderEditor(NEW_FOOD_PATH);
    const announcement = within(
      screen.getByRole("region", { name: "Food allergens" }),
    ).getByRole("status");

    // assert
    expect(announcement).toBeEmptyDOMElement();

    // act
    await user.type(allergensField(), "milk{Enter}");

    // assert
    expect(announcement).toHaveTextContent(/^Food allergens: Milk$/);

    // act
    await user.click(noAllergens());

    // assert
    expect(announcement).toHaveTextContent(/^Food allergens: None$/);

    // act
    await user.click(noAllergens());

    // assert
    expect(announcement).toHaveTextContent(/^Food allergens: Not checked$/);
  });

  it("works from the keyboard alone", async () => {
    // arrange
    const user = await renderEditor(NEW_FOOD_PATH);
    screen.getByRole("spinbutton", { name: "Default portion (g)" }).focus();

    // act
    await user.tab();

    // assert
    expect(allergensField()).toHaveFocus();

    // act
    await user.keyboard("{ArrowDown}{Enter}");

    // assert
    expect(chosenAllergens()).toEqual(["Celery"]);

    // act
    await user.tab();

    // assert
    expect(noAllergens()).toHaveFocus();

    // act
    await user.keyboard(" ");

    // assert
    expect(noAllergens()).toBeChecked();
    expect(chosenAllergens()).toEqual([]);
  });

  it("words an allergen the server refuses as a failure and keeps her entries", async () => {
    // arrange
    server.use(
      http.put(`*${NUTRITION_LIBRARY_API_PATHS.foods}/:foodId`, () =>
        HttpResponse.json(
          { problems: { allergens: "unknown" } },
          { status: 422 },
        ),
      ),
    );
    const user = await renderEditor(foodEditorPath(YOGURT.id));
    await enter(user, "Name (required)", "Greek yogurt");
    await user.type(allergensField(), "fish{Enter}");

    // act
    await saveChanges(user);

    // assert
    expect(await screen.findByText(SAVE_FAILED)).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Name (required)" }),
    ).toHaveValue("Greek yogurt");
    expect(chosenAllergens()).toEqual(["Milk", "Fish"]);
  });
});

function allergensField() {
  return screen.getByRole("combobox", { name: "Food allergens" });
}

function noAllergens() {
  return screen.getByRole("checkbox", { name: "No allergens" });
}

function chosenAllergens() {
  const chosen = screen.queryByRole("list", { name: "Chosen allergens" });

  return chosen
    ? within(chosen)
        .getAllByRole("listitem")
        .map((allergen) => allergen.textContent)
    : [];
}

function saveButton() {
  return screen.getByRole("button", { name: "Save changes" });
}

async function saveChanges(user: UserEvent) {
  await waitFor(() => expect(saveButton()).toBeEnabled());
  await user.click(saveButton());
}

function sentAllergens() {
  return sentBodies.map(({ body }) => (body as FoodRequest).allergens);
}

function watchForText(text: string) {
  let sightings = 0;
  const observer = new MutationObserver(() => {
    if (screen.queryByText(text)) sightings += 1;
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    return sightings;
  };
}

function acceptSaves() {
  const record = async ({ request }: { request: Request }) => {
    sentBodies.push({
      method: request.method,
      path: new URL(request.url).pathname,
      body: await request.json(),
    });

    return HttpResponse.json({ redirectTo: COACH_NUTRITION_PATH });
  };

  server.use(
    http.post(`*${NUTRITION_LIBRARY_API_PATHS.foods}`, record),
    http.put(`*${NUTRITION_LIBRARY_API_PATHS.foods}/:foodId`, record),
  );
}

async function enter(user: UserEvent, field: string, text: string) {
  const entry = screen.getByRole("textbox", { name: field });
  await user.clear(entry);
  await user.click(entry);
  await user.paste(text);
}

async function enterAmount(user: UserEvent, field: string, amount: string) {
  const entry = screen.getByRole("spinbutton", { name: field });
  await user.clear(entry);
  if (amount !== "") {
    await user.type(entry, amount);
  }
}

async function choose(user: UserEvent, field: string, option: string) {
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}

type EditorEntry = string | { pathname: string; state: unknown };

function addressOf(router: ReturnType<typeof createMemoryRouter>): string {
  const { pathname, search } = router.state.location;

  return `${pathname}${search}`;
}

async function renderEditor(entry: EditorEntry, heading?: string) {
  const { user } = await openEditor(entry, heading);

  return user;
}

async function openEditor(entry: EditorEntry, heading?: string) {
  const user = userEvent.setup();
  const router = createMemoryRouter(
    [
      {
        Component: NutritionRoute,
        loader: () => ({
          foods: LIBRARY,
          tags: TAGS,
          recipes: [],
          swapGroups: [],
        }),
        path: COACH_NUTRITION_PATH,
      },
      {
        Component: FoodEditorRoute,
        loader: () => ({
          food: null,
          otherNames: LIBRARY.map(({ name }) => name),
          tags: TAGS,
        }),
        path: NEW_FOOD_PATH,
      },
      {
        Component: FoodEditorRoute,
        loader: ({ params }) => {
          const food = LIBRARY.find(({ id }) => id === params.foodId);

          if (!food) {
            throw redirect(COACH_NUTRITION_PATH);
          }

          return {
            food,
            otherNames: LIBRARY.filter(({ id }) => id !== food.id).map(
              ({ name }) => name,
            ),
            tags: TAGS,
          };
        },
        path: `/coach/${FOOD_EDITOR_ROUTE_SEGMENT}`,
      },
      {
        action: frameworkModeAction(createFood),
        path: NUTRITION_LIBRARY_API_PATHS.foods,
      },
      {
        action: frameworkModeAction(editFood),
        path: NUTRITION_LIBRARY_API_PATHS.food,
      },
    ],
    { initialEntries: [entry] },
  );

  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );
  await screen.findByRole("heading", {
    level: 1,
    name: heading ?? /food$/,
  });

  return { router, user };
}
