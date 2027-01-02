// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DailyTargetsCalculation,
  MealFilling,
  WEEKDAYS,
  type DailyTargets,
  type FilledMeal,
  type MealPlan,
  type MealSlot,
  type PlaceableNutrition,
  type PlacedAlternative,
  type PlacedFood,
  type PlacedItem,
  type PlacedRecipe,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { SidePanelPresentation } from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";
import { stubBrowserApis } from "~test-support/program-session-harness";

import type { MealPanelClient } from "./alternatives";
import type { OpenMealPanel } from "./copy-wording";
import { EditorAnnouncerProvider } from "./editor-announcer";
import { MealPanel } from "./meal-panel";
import { MealWeek } from "./meal-week";
import { usePendingFocus } from "./use-pending-focus";

const MEALS = [
  { id: "breakfast", name: "Breakfast", time: "08:00" },
  { id: "lunch", name: "Lunch", time: "12:30" },
];
const MONDAY_LUNCH: MealSlot = { day: "mon", mealId: "lunch" };
const TUESDAY_LUNCH: MealSlot = { day: "tue", mealId: "lunch" };
const PRESENTATIONS: SidePanelPresentation[] = ["pane", "drawer"];
const GRAMS_PROBLEM = "Enter whole grams from 1 to 99,999";
const SERVINGS_PROBLEM =
  "Enter servings from 0.1 to 20, with up to two decimals";
const CHICKEN_IN_PILAF = "Chicken breast in Chicken pilaf";
const RICE_IN_PILAF = "Rice in Chicken pilaf";

const PILAF: PlacedRecipe = {
  id: "item-pilaf",
  kind: "recipe",
  recipeId: "pilaf",
  name: "Chicken pilaf",
  icon: null,
  prepMinutes: 10,
  cookMinutes: 20,
  instructions: "",
  ingredients: [
    {
      foodId: "chicken",
      name: "Chicken breast",
      grams: 140,
      method: "grilled",
      per100g: { kcal: 300, protein: 35, carb: 10, fat: 10 },
    },
    {
      foodId: "rice",
      name: "Rice",
      grams: 50,
      method: "raw",
      per100g: { kcal: 352, protein: 6, carb: 76, fat: 12 },
    },
  ],
};

const PILAF_WITH_LOCKED_RICE: PlacedRecipe = {
  ...PILAF,
  ingredients: [
    PILAF.ingredients[0]!,
    { ...PILAF.ingredients[1]!, locked: true },
  ],
};

const APPLE: PlacedFood = {
  id: "item-apple",
  kind: "food",
  foodId: "apple",
  name: "Apple",
  icon: "apple",
  grams: 100,
  per100g: { kcal: 48, protein: 0, carb: 12, fat: 0 },
};

const SOUP: PlacedRecipe = {
  id: "item-soup",
  kind: "recipe",
  recipeId: "soup",
  name: "Tomato soup",
  icon: "soup",
  prepMinutes: 5,
  cookMinutes: 20,
  instructions: "",
  ingredients: [],
};

const LIBRARY: PlaceableNutrition = {
  recipes: [
    {
      recipeId: "soup",
      name: "Tomato soup",
      icon: "soup",
      prepMinutes: 5,
      cookMinutes: 20,
      instructions: "",
      tagIds: [],
      ingredients: [
        {
          foodId: "tomato",
          name: "Tomato",
          grams: 300,
          method: "boiled",
          kcal: 20,
          protein: 1,
          carb: 4,
          fat: 0,
          allergens: [],
        },
      ],
    },
  ],
  foods: [],
  mealTimeTags: [],
};

const CLIENT: MealPanelClient = {
  firstName: "Mara",
  allergens: { status: "none" },
};

function pilafOf(
  [chicken, rice]: [chicken: number, rice: number],
  changes: Partial<PlacedRecipe> = {},
): PlacedRecipe {
  return {
    ...PILAF,
    ingredients: [
      { ...PILAF.ingredients[0]!, grams: chicken },
      { ...PILAF.ingredients[1]!, grams: rice },
    ],
    ...changes,
  };
}

function mondayLunchOf(...items: PlacedItem[]): FilledMeal {
  return { ...MONDAY_LUNCH, items };
}

function markedMealOf(open: OpenMealPanel | null): MealSlot | null {
  if (open?.kind === "meal") return open.slot;
  if (open?.kind === "copy" && open.source.kind === "meal") {
    return open.source.slot;
  }

  return null;
}

function copiedDayOf(open: OpenMealPanel | null): Weekday | null {
  return open?.kind === "copy" && open.source.kind === "day"
    ? open.source.day
    : null;
}

function apples(count: number): PlacedFood[] {
  return Array.from({ length: count }, (_, index) => ({
    ...APPLE,
    id: `apple-${index}`,
    name: `Apple ${index + 1}`,
  }));
}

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

type PanelStart = {
  dailyTargets?: DailyTargets;
  filledMeals?: FilledMeal[];
  nutritionLibrary?: PlaceableNutrition;
  presentation?: SidePanelPresentation;
  startsOpen?: OpenMealPanel | null;
  changeNews?: string[];
};

function renderPanel({
  dailyTargets,
  filledMeals = [mondayLunchOf(PILAF, APPLE)],
  nutritionLibrary = LIBRARY,
  presentation = "pane",
  startsOpen = { kind: "meal", slot: MONDAY_LUNCH },
  changeNews = [],
}: PanelStart = {}) {
  const saved = vi.fn<(plan: MealPlan) => void>();
  const onOpenMeal = vi.fn<(slot: MealSlot) => void>();

  function HeldPanel() {
    const [mealPlan, setMealPlan] = useState<MealPlan>({
      meals: MEALS,
      filledMeals,
    });
    const [openPanel, setOpenPanel] = useState<OpenMealPanel | null>(
      startsOpen,
    );
    const title = useRef<HTMLDivElement>(null);
    const focusLater = usePendingFocus();

    function open(panel: OpenMealPanel) {
      setOpenPanel(panel);
      focusLater(() => title.current);
    }

    function openMeal(slot: MealSlot) {
      onOpenMeal(slot);
      open({ kind: "meal", slot });
    }

    return (
      <>
        <MealWeek
          copiedDay={copiedDayOf(openPanel)}
          dailyTargets={dailyTargets}
          mealPlan={mealPlan}
          onCopyDay={(day) =>
            open({ kind: "copy", source: { kind: "day", day } })
          }
          onOpenMeal={openMeal}
          openMeal={markedMealOf(openPanel)}
          phaseWeek={null}
        />
        {openPanel && (
          <MealPanel
            arrival={null}
            changeNewsOf={() => changeNews}
            client={CLIENT}
            dailyTargets={dailyTargets}
            mealPlan={mealPlan}
            nutritionLibrary={nutritionLibrary}
            onChange={(update) => {
              const next = update(mealPlan);
              saved(next);
              setMealPlan(next);
            }}
            onClose={() => setOpenPanel(null)}
            onOpenCopy={(source) => open({ kind: "copy", source })}
            onOpenMeal={openMeal}
            open={openPanel}
            presentation={presentation}
            titleRef={title}
          />
        )}
      </>
    );
  }

  render(
    <EditorAnnouncerProvider>
      <HeldPanel />
    </EditorAnnouncerProvider>,
  );

  return {
    onOpenMeal,
    saved,
    storedItems: () => {
      const plan = saved.mock.lastCall?.[0];

      return plan && MealFilling.itemsOf(plan, MONDAY_LUNCH);
    },
    user: userEvent.setup(),
  };
}

function panel(name = "Monday · Lunch"): HTMLElement {
  return screen.getByRole("complementary", { name });
}

function tiles(): (string | null)[] {
  return ["kcal", "P", "C", "F"].map(
    (label) =>
      within(panel()).getByText(label, { selector: "dt" }).nextElementSibling!
        .textContent,
  );
}

function itemOf(name: string): HTMLElement {
  return screen.getByRole("heading", { level: 3, name }).closest("li")!;
}

function gramsOf(name: string): HTMLElement {
  return screen.getByRole("textbox", { name: `Grams of ${name}` });
}

function lockOf(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Client can't swap ${name}` });
}

function ingredientRow(name: string): HTMLElement {
  return gramsOf(name).closest("li")!;
}

function servingsOf(name: string): HTMLElement {
  return screen.getByRole("textbox", { name: `Servings of ${name}` });
}

function nextFrame(): Promise<void> {
  return act(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
}

function removeButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Remove ${name}` });
}

function addButton(): HTMLElement {
  return screen.getByRole("button", { name: "Add recipe or food" });
}

function pickerButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Add ${name}` });
}

function nextButton(): HTMLElement {
  return screen.getByRole("button", { name: "Next empty meal" });
}

function cell(name: RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

function copyMealButton(): HTMLElement {
  return screen.getByRole("button", { name: "Copy meal" });
}

function dayBox(name: string): HTMLElement {
  return screen.getByRole("checkbox", { name });
}

async function tabTo(user: UserEvent, find: () => HTMLElement) {
  for (let presses = 0; presses < 40; presses++) {
    if (document.activeElement === find()) return;
    await user.tab();
  }
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("what a meal holds", () => {
  it("heads the meal with its day, name, time and totals", () => {
    // arrange, act
    renderPanel();

    // assert
    expect(
      within(panel()).getByRole("heading", {
        level: 2,
        name: "Monday · Lunch",
      }),
    ).toBeInTheDocument();
    expect(within(panel()).getByText("12:30")).toBeInTheDocument();
    expect(tiles()).toEqual(["644", "52g", "64g", "20g"]);
  });

  it("lists a recipe's ingredients with their cooking method and grams", () => {
    // arrange, act
    renderPanel();

    // assert
    expect(within(itemOf("Chicken pilaf")).getByText("596 kcal")).toBeVisible();
    const ingredients = within(
      screen.getByRole("list", { name: "Ingredients of Chicken pilaf" }),
    ).getAllByRole("listitem");
    expect(ingredients).toHaveLength(2);
    expect(ingredients[0]).toHaveTextContent("Chicken breast · grilled");
    expect(gramsOf(CHICKEN_IN_PILAF)).toHaveValue("140");
    expect(ingredients[1]).toHaveTextContent("Rice · raw");
    expect(gramsOf(RICE_IN_PILAF)).toHaveValue("50");
  });

  it("shows only the servings of a recipe without ingredients", () => {
    // arrange, act
    renderPanel({
      filledMeals: [mondayLunchOf({ ...PILAF, ingredients: [] })],
    });

    // assert
    expect(
      within(itemOf("Chicken pilaf")).queryByRole("list"),
    ).not.toBeInTheDocument();
    expect(servingsOf("Chicken pilaf")).toHaveValue("1");
  });
});

const REFUSED_GRAMS = [
  { typed: "an empty field", keys: "", kept: null },
  { typed: "0", keys: "0", kept: null },
  { typed: "1.5", keys: "1.5", kept: 1 },
  { typed: "100000", keys: "100000", kept: 10_000 },
];

describe("a placed food's grams", () => {
  it("change its calories, the tiles and the plan as she types", async () => {
    // arrange
    const { storedItems, user } = renderPanel();
    expect(gramsOf("Apple")).toHaveValue("100");

    // act
    await user.clear(gramsOf("Apple"));
    await user.type(gramsOf("Apple"), "150");

    // assert
    expect(within(itemOf("Apple")).getByText("72 kcal")).toBeVisible();
    expect(tiles()).toEqual(["668", "52g", "70g", "20g"]);
    expect(storedItems()).toEqual([PILAF, { ...APPLE, grams: 150 }]);
    expect(gramsOf("Apple")).not.toHaveAttribute("aria-invalid");
  });

  it.each(REFUSED_GRAMS)(
    "refuses $typed and keeps the last valid amount",
    async ({ keys, kept }) => {
      // arrange
      const { saved, storedItems, user } = renderPanel();

      // act
      await user.clear(gramsOf("Apple"));
      if (keys) await user.type(gramsOf("Apple"), keys);

      // assert
      expect(gramsOf("Apple")).toHaveAttribute("aria-invalid", "true");
      expect(gramsOf("Apple")).toHaveAccessibleDescription(
        `g ${GRAMS_PROBLEM}`,
      );
      expect(screen.getByRole("alert")).toHaveTextContent(GRAMS_PROBLEM);
      expect(gramsOf("Apple")).toHaveValue(keys);
      if (kept === null) expect(saved).not.toHaveBeenCalled();
      else expect(storedItems()).toEqual([PILAF, { ...APPLE, grams: kept }]);

      // act
      await user.clear(gramsOf("Apple"));
      await user.type(gramsOf("Apple"), "0120");
      await user.tab();

      // assert
      expect(gramsOf("Apple")).toHaveValue("120");
      expect(gramsOf("Apple")).not.toHaveAttribute("aria-invalid");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );
});

describe("a placed recipe's servings", () => {
  it("start at one serving", () => {
    // arrange, act
    renderPanel();

    // assert
    expect(servingsOf("Chicken pilaf")).toHaveValue("1");
    expect(servingsOf("Chicken pilaf")).toHaveAccessibleDescription("serving");
  });

  it("scale every ingredient, the calories, the tiles, the week and the plan as she types", async () => {
    // arrange
    const { storedItems, user } = renderPanel();

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "1.5");

    // assert
    expect(gramsOf(CHICKEN_IN_PILAF)).toHaveValue("210");
    expect(gramsOf(RICE_IN_PILAF)).toHaveValue("75");
    expect(within(itemOf("Chicken pilaf")).getByText("894 kcal")).toBeVisible();
    expect(tiles()).toEqual(["942", "78g", "90g", "30g"]);
    expect(cell(/^Monday, Lunch:.*, 942 kcal$/)).toBeInTheDocument();
    expect(servingsOf("Chicken pilaf")).toHaveAccessibleDescription("servings");
    expect(storedItems()).toEqual([
      pilafOf([210, 75], { servings: 1.5 }),
      APPLE,
    ]);
  });

  it("take a decimal comma", async () => {
    // arrange
    const { storedItems, user } = renderPanel();

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "1,5");

    // assert
    expect(servingsOf("Chicken pilaf")).toHaveValue("1,5");
    expect(storedItems()).toEqual([
      pilafOf([210, 75], { servings: 1.5 }),
      APPLE,
    ]);

    // act
    await user.tab();

    // assert
    expect(servingsOf("Chicken pilaf")).toHaveValue("1.5");
  });

  it("scale once for one edit", async () => {
    // arrange
    const { storedItems, user } = renderPanel({
      filledMeals: [mondayLunchOf(pilafOf([140, 55]))],
    });

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "1.33");

    // assert
    expect(storedItems()).toEqual([pilafOf([186, 73], { servings: 1.33 })]);
  });

  it("scale the grams as they are after an edit", async () => {
    // arrange
    const { storedItems, user } = renderPanel();
    await user.clear(gramsOf(CHICKEN_IN_PILAF));
    await user.type(gramsOf(CHICKEN_IN_PILAF), "150");

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "2");

    // assert
    expect(storedItems()).toEqual([
      pilafOf([300, 100], { servings: 2 }),
      APPLE,
    ]);
  });

  it.each(["", "0", "20.1", "1.234"])(
    'explain the invalid value "%s" when she leaves the field',
    async (keys) => {
      // arrange
      const { user } = renderPanel();
      const servings = servingsOf("Chicken pilaf");

      // act
      await user.clear(servings);
      if (keys) await user.type(servings, keys);

      // assert
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(servings).not.toHaveAttribute("aria-invalid");

      // act
      await user.tab();

      // assert
      expect(servings).toHaveAttribute("aria-invalid", "true");
      expect(servings).toHaveAccessibleDescription(
        expect.stringContaining(SERVINGS_PROBLEM),
      );
      expect(screen.getByRole("alert")).toHaveTextContent(SERVINGS_PROBLEM);
      expect(servings).toHaveValue(keys);

      // act
      await user.clear(servings);

      // assert
      expect(screen.getByRole("alert")).toHaveTextContent(SERVINGS_PROBLEM);

      // act
      await user.type(servings, "2");

      // assert
      expect(servings).not.toHaveAttribute("aria-invalid");
      expect(servings).toHaveAccessibleDescription("servings");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it("explain an invalid value only once the click that leaves the field has landed", async () => {
    // arrange
    const { user } = renderPanel();
    const servings = servingsOf("Chicken pilaf");
    const lock = lockOf(CHICKEN_IN_PILAF);
    await user.clear(servings);
    await user.type(servings, "0");

    // act
    await user.pointer({ keys: "[MouseLeft>]", target: lock });

    // assert
    expect(servings).not.toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // act
    await user.pointer({ keys: "[/MouseLeft]", target: lock });

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      SERVINGS_PROBLEM,
    );
    expect(lock).toHaveAttribute("aria-pressed", "true");
  });

  it("keep the last valid servings behind an invalid value", async () => {
    // arrange
    const { storedItems, user } = renderPanel();

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "20.1");
    await user.tab();

    // assert
    expect(storedItems()).toEqual([
      pilafOf([2_800, 1_000], { servings: 20 }),
      APPLE,
    ]);
  });

  it.each([
    {
      start: PILAF,
      keys: "1.5",
      announced: "Chicken pilaf: 1.5 servings, 894 kcal",
    },
    {
      start: pilafOf([280, 100], { servings: 2 }),
      keys: "1",
      announced: "Chicken pilaf: 1 serving, 596 kcal",
    },
  ])(
    'announce "$announced" once when she leaves the field',
    async ({ start, keys, announced }) => {
      // arrange
      const { user } = renderPanel({ filledMeals: [mondayLunchOf(start)] });
      const status = screen.getByRole("status");

      // act
      await user.clear(servingsOf("Chicken pilaf"));
      await user.type(servingsOf("Chicken pilaf"), keys);
      await nextFrame();

      // assert
      expect(status).toBeEmptyDOMElement();

      // act
      await user.tab();

      // assert
      await waitFor(() => expect(status).toHaveTextContent(announced));

      // arrange
      const rewritten = vi.fn();
      const observer = new MutationObserver(rewritten);
      observer.observe(status, {
        characterData: true,
        childList: true,
        subtree: true,
      });

      // act
      await user.click(servingsOf("Chicken pilaf"));
      await user.tab();
      await nextFrame();
      observer.disconnect();

      // assert
      expect(servingsOf("Chicken pilaf")).not.toHaveFocus();
      expect(rewritten).not.toHaveBeenCalled();
      expect(status).toHaveTextContent(announced);
    },
  );

  it.each([
    {
      invalid: "20.1",
      corrected: "20",
      announced: "Chicken pilaf: 20 servings, 11,920 kcal",
    },
    {
      invalid: "25",
      corrected: "2",
      announced: "Chicken pilaf: 2 servings, 1,192 kcal",
    },
  ])(
    'announce "$announced" when she corrects "$invalid" to the servings already saved',
    async ({ invalid, corrected, announced }) => {
      // arrange
      const { user } = renderPanel();
      const status = screen.getByRole("status");
      await user.clear(servingsOf("Chicken pilaf"));
      await user.type(servingsOf("Chicken pilaf"), invalid);
      await user.tab();
      await nextFrame();
      expect(status).toBeEmptyDOMElement();

      // act
      await user.clear(servingsOf("Chicken pilaf"));
      await user.type(servingsOf("Chicken pilaf"), corrected);
      await user.tab();

      // assert
      await waitFor(() => expect(status).toHaveTextContent(announced));
    },
  );

  it("save and announce nothing when she leaves the field unchanged", async () => {
    // arrange
    const { saved, user } = renderPanel();

    // act
    await user.click(servingsOf("Chicken pilaf"));
    await user.tab();
    await nextFrame();

    // assert
    expect(servingsOf("Chicken pilaf")).not.toHaveFocus();
    expect(saved).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("change only this meal", async () => {
    // arrange
    const tuesdayLunch: FilledMeal = {
      day: "tue",
      mealId: "lunch",
      items: [{ ...PILAF, id: "item-pilaf-tuesday" }],
    };
    const { saved, user } = renderPanel({
      filledMeals: [mondayLunchOf(PILAF), tuesdayLunch],
    });

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "2");

    // assert
    expect(saved.mock.lastCall?.[0].filledMeals).toEqual([
      mondayLunchOf(pilafOf([280, 100], { servings: 2 })),
      tuesdayLunch,
    ]);
  });
});

describe("an ingredient's grams", () => {
  it("change the recipe, the tiles, the week and the plan as she types", async () => {
    // arrange
    const { storedItems, user } = renderPanel({
      filledMeals: [mondayLunchOf({ ...PILAF, servings: 1.5 }, APPLE)],
    });

    // act
    await user.clear(gramsOf(CHICKEN_IN_PILAF));
    await user.type(gramsOf(CHICKEN_IN_PILAF), "200");

    // assert
    expect(within(itemOf("Chicken pilaf")).getByText("776 kcal")).toBeVisible();
    expect(tiles()).toEqual(["824", "73g", "70g", "26g"]);
    expect(cell(/^Monday, Lunch:.*, 824 kcal$/)).toBeInTheDocument();
    expect(servingsOf("Chicken pilaf")).toHaveValue("1.5");
    expect(storedItems()).toEqual([
      pilafOf([200, 50], { servings: 1.5 }),
      APPLE,
    ]);
  });

  it.each(REFUSED_GRAMS)(
    "refuses $typed and keeps the last valid amount",
    async ({ keys, kept }) => {
      // arrange
      const { saved, storedItems, user } = renderPanel();
      const rice = gramsOf(RICE_IN_PILAF);

      // act
      await user.clear(rice);
      if (keys) await user.type(rice, keys);

      // assert
      expect(rice).toHaveAttribute("aria-invalid", "true");
      expect(rice).toHaveAccessibleDescription(`g ${GRAMS_PROBLEM}`);
      expect(screen.getByRole("alert")).toHaveTextContent(GRAMS_PROBLEM);
      expect(rice).toHaveValue(keys);
      if (kept === null) expect(saved).not.toHaveBeenCalled();
      else expect(storedItems()).toEqual([pilafOf([140, kept]), APPLE]);

      // act
      await user.clear(rice);
      await user.type(rice, "0120");
      await user.tab();

      // assert
      expect(rice).toHaveValue("120");
      expect(rice).not.toHaveAttribute("aria-invalid");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it("keep an invalid text while the servings change", async () => {
    // arrange
    const { storedItems, user } = renderPanel();
    await user.clear(gramsOf(RICE_IN_PILAF));
    await user.type(gramsOf(RICE_IN_PILAF), "0");

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "2");

    // assert
    expect(gramsOf(RICE_IN_PILAF)).toHaveValue("0");
    expect(gramsOf(RICE_IN_PILAF)).toHaveAccessibleDescription(
      `g ${GRAMS_PROBLEM}`,
    );
    expect(storedItems()).toEqual([
      pilafOf([280, 100], { servings: 2 }),
      APPLE,
    ]);
  });

  it("name each field by its recipe", () => {
    // arrange, act
    renderPanel({
      filledMeals: [
        mondayLunchOf(
          PILAF,
          pilafOf([100, 80], { id: "item-risotto", name: "Risotto" }),
        ),
      ],
    });

    // assert
    expect(gramsOf(RICE_IN_PILAF)).toHaveValue("50");
    expect(gramsOf("Rice in Risotto")).toHaveValue("80");
  });
});

describe("locking an ingredient", () => {
  it("starts every ingredient unlocked", () => {
    // arrange, act
    renderPanel();

    // assert
    expect(lockOf(CHICKEN_IN_PILAF)).toHaveAttribute("aria-pressed", "false");
    expect(lockOf(RICE_IN_PILAF)).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("Client can't swap")).not.toBeInTheDocument();
  });

  it("locks and unlocks one ingredient", async () => {
    // arrange
    const { storedItems, user } = renderPanel();

    // act
    await user.click(lockOf(RICE_IN_PILAF));

    // assert
    expect(lockOf(RICE_IN_PILAF)).toHaveAttribute("aria-pressed", "true");
    expect(lockOf(CHICKEN_IN_PILAF)).toHaveAttribute("aria-pressed", "false");
    expect(
      within(ingredientRow(RICE_IN_PILAF)).getByText("Client can't swap"),
    ).toBeVisible();
    expect(
      within(ingredientRow(CHICKEN_IN_PILAF)).queryByText("Client can't swap"),
    ).not.toBeInTheDocument();
    expect(storedItems()).toEqual([PILAF_WITH_LOCKED_RICE, APPLE]);

    // act
    await user.click(lockOf(RICE_IN_PILAF));

    // assert
    expect(lockOf(RICE_IN_PILAF)).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("Client can't swap")).not.toBeInTheDocument();
    expect(storedItems()).toEqual([PILAF, APPLE]);
  });

  it("works from the keyboard and keeps the focus", async () => {
    // arrange
    const { user } = renderPanel();
    const lock = lockOf(CHICKEN_IN_PILAF);
    await user.click(servingsOf("Chicken pilaf"));

    // act
    await user.tab();
    expect(removeButton("Chicken pilaf")).toHaveFocus();
    await user.tab();

    // assert
    expect(lock).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Lock");

    // act
    await user.keyboard(" ");

    // assert
    expect(lock).toHaveAttribute("aria-pressed", "true");
    expect(lock).toHaveFocus();

    // act
    await user.tab();

    // assert
    expect(gramsOf(CHICKEN_IN_PILAF)).toHaveFocus();

    // act
    await user.tab({ shift: true });

    // assert
    expect(lock).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Unlock");

    // act
    await user.keyboard(" ");

    // assert
    expect(lock).toHaveAttribute("aria-pressed", "false");
    expect(lock).toHaveFocus();
  });

  it("keeps a lock when the servings change", async () => {
    // arrange
    const { storedItems, user } = renderPanel({
      filledMeals: [mondayLunchOf(PILAF_WITH_LOCKED_RICE)],
    });

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "2");

    // assert
    expect(lockOf(RICE_IN_PILAF)).toHaveAttribute("aria-pressed", "true");
    expect(storedItems()).toEqual([
      {
        ...PILAF,
        servings: 2,
        ingredients: [
          { ...PILAF.ingredients[0]!, grams: 280 },
          { ...PILAF.ingredients[1]!, grams: 100, locked: true },
        ],
      },
    ]);
  });

  it("puts a locked ingredient's method on its own line", async () => {
    // arrange
    const { user } = renderPanel();
    expect(ingredientRow(RICE_IN_PILAF)).toHaveTextContent("Rice · raw");

    // act
    await user.click(lockOf(RICE_IN_PILAF));

    // assert
    expect(within(ingredientRow(RICE_IN_PILAF)).getByText("Raw")).toBeVisible();
    expect(ingredientRow(RICE_IN_PILAF)).not.toHaveTextContent("· raw");
  });

  it("names each lock by its recipe", async () => {
    // arrange
    const risotto = pilafOf([100, 80], { id: "item-risotto", name: "Risotto" });
    const { storedItems, user } = renderPanel({
      filledMeals: [mondayLunchOf(PILAF, risotto)],
    });

    // act
    await user.click(lockOf(RICE_IN_PILAF));

    // assert
    expect(lockOf(RICE_IN_PILAF)).toHaveAttribute("aria-pressed", "true");
    expect(lockOf("Rice in Risotto")).toHaveAttribute("aria-pressed", "false");
    expect(storedItems()).toEqual([PILAF_WITH_LOCKED_RICE, risotto]);
  });
});

describe("a food used twice in one recipe", () => {
  it("is told apart by its method", async () => {
    // arrange
    const [chicken, rice] = PILAF.ingredients;
    const boiledRice = { ...rice!, method: "boiled" };
    const { storedItems, user } = renderPanel({
      filledMeals: [
        mondayLunchOf({ ...PILAF, ingredients: [chicken!, rice!, boiledRice] }),
      ],
    });

    // act
    await user.click(lockOf("Rice (boiled) in Chicken pilaf"));
    await user.clear(gramsOf("Rice (raw) in Chicken pilaf"));
    await user.type(gramsOf("Rice (raw) in Chicken pilaf"), "70");

    // assert
    expect(lockOf("Rice (raw) in Chicken pilaf")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(gramsOf(CHICKEN_IN_PILAF)).toHaveValue("140");
    expect(storedItems()).toEqual([
      {
        ...PILAF,
        ingredients: [
          chicken,
          { ...rice, grams: 70 },
          { ...boiledRice, locked: true },
        ],
      },
    ]);
  });
});

describe("removing from a meal", () => {
  it("removes an item at once and moves on to the next one", async () => {
    // arrange
    const { storedItems, user } = renderPanel();

    // act
    await user.click(removeButton("Chicken pilaf"));

    // assert
    expect(storedItems()).toEqual([APPLE]);
    expect(tiles()).toEqual(["48", "0g", "12g", "0g"]);
    expect(removeButton("Apple")).toHaveFocus();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Chicken pilaf removed",
      ),
    );
  });

  it("stays on the meal when its last item goes", async () => {
    // arrange
    const { saved, user } = renderPanel({
      filledMeals: [mondayLunchOf(APPLE)],
    });

    // act
    await user.click(removeButton("Apple"));

    // assert
    expect(saved.mock.lastCall?.[0].filledMeals).toEqual([]);
    expect(tiles()).toEqual(["0", "0g", "0g", "0g"]);
    expect(addButton()).toHaveFocus();
  });

  it("offers no more than 8 items", async () => {
    // arrange
    const { user } = renderPanel({
      filledMeals: [mondayLunchOf(...apples(8))],
    });
    expect(
      screen.queryByRole("button", { name: "Add recipe or food" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("This meal is full. It holds 8 items at most."),
    ).toBeVisible();

    // act
    await user.click(removeButton("Apple 8"));

    // assert
    expect(addButton()).toHaveFocus();
  });
});

describe("adding to a meal", () => {
  it("opens an empty meal on the picker, with no meal to go back to", () => {
    // arrange, act
    renderPanel({ filledMeals: [] });

    // assert
    expect(pickerButton("Tomato soup")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Back to meal" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add recipe or food" }),
    ).not.toBeInTheDocument();
  });

  it("orders the picker's recipes by the calories left for each empty meal of the day", () => {
    // arrange, act
    renderPanel({ dailyTargets: targetsOf(1_200), filledMeals: [] });

    // assert
    expect(screen.getByText("Closest to 600 kcal")).toBeVisible();
  });

  it("goes from a filled meal to the picker and back", async () => {
    // arrange
    const { saved, user } = renderPanel();

    // act
    await user.click(addButton());

    // assert
    expect(pickerButton("Tomato soup")).toBeVisible();
    expect(document.activeElement).toHaveTextContent(/^Monday · Lunch$/);

    // act
    await user.click(screen.getByRole("button", { name: "Back to meal" }));

    // assert
    expect(itemOf("Chicken pilaf")).toBeVisible();
    expect(document.activeElement).toHaveTextContent(/^Monday · Lunch$/);
    expect(saved).not.toHaveBeenCalled();
  });

  it("shows the meal with the recipe she places and announces it", async () => {
    // arrange
    const { storedItems, user } = renderPanel({ filledMeals: [] });

    // act
    await user.click(pickerButton("Tomato soup"));

    // assert
    expect(itemOf("Tomato soup")).toBeVisible();
    expect(tiles()).toEqual(["60", "3g", "12g", "0g"]);
    expect(storedItems()).toEqual([
      expect.objectContaining({ kind: "recipe", recipeId: "soup" }),
    ]);
    expect(addButton()).toBeVisible();
    expect(document.activeElement).toHaveTextContent(/^Monday · Lunch$/);
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Tomato soup added"),
    );
  });

  it("goes from the picker to the next empty meal's picker", async () => {
    // arrange
    const { user } = renderPanel();
    await user.click(addButton());

    // act
    await user.click(nextButton());

    // assert
    expect(panel("Tuesday · Breakfast")).toBeInTheDocument();
    expect(pickerButton("Tomato soup")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Back to meal" }),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^Tuesday · Breakfast$/);
  });
});

describe("moving between meals", () => {
  it("opens the next empty meal on its title", async () => {
    // arrange
    const { onOpenMeal, user } = renderPanel();

    // act
    await user.click(nextButton());

    // assert
    expect(onOpenMeal).toHaveBeenCalledExactlyOnceWith({
      day: "tue",
      mealId: "breakfast",
    });
    expect(panel("Tuesday · Breakfast")).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^Tuesday · Breakfast$/);
  });

  it("has no next empty meal in a full week", () => {
    // arrange, act
    renderPanel({
      filledMeals: WEEKDAYS.flatMap((day) =>
        MEALS.map(({ id }) => ({
          day,
          mealId: id,
          items: [{ ...APPLE, id: `${day}-${id}` }],
        })),
      ),
    });

    // assert
    expect(
      screen.queryByRole("button", { name: "Next empty meal" }),
    ).not.toBeInTheDocument();
  });

  it("returns to the cell of the meal last shown when the pane closes", async () => {
    // arrange
    const { user } = renderPanel();
    await user.click(nextButton());

    // act
    await user.click(screen.getByRole("button", { name: "Close" }));

    // assert
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(cell(/^Tuesday, Breakfast,/)).toHaveFocus();
  });
});

describe("the meal as a drawer", () => {
  it("opens on its title and returns to the cell of the meal last shown", async () => {
    // arrange
    const { user } = renderPanel({ presentation: "drawer" });
    expect(
      screen.getByRole("dialog", { name: "Monday · Lunch" }),
    ).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^Monday · Lunch$/);
    await user.click(nextButton());
    expect(document.activeElement).toHaveTextContent(/^Tuesday · Breakfast$/);

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => expect(cell(/^Tuesday, Breakfast,/)).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("announces from inside the drawer, which hides the page", async () => {
    // arrange
    const { user } = renderPanel({ presentation: "drawer" });

    // act
    await user.click(removeButton("Chicken pilaf"));

    // assert
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getByRole("status"),
      ).toHaveTextContent("Chicken pilaf removed"),
    );
  });

  it("says the news of a change before its own message", async () => {
    // arrange
    const { user } = renderPanel({
      changeNews: ["Refit can no longer be undone"],
    });

    // act
    await user.click(removeButton("Chicken pilaf"));

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /^Refit can no longer be undone\. Chicken pilaf removed$/,
      ),
    );
  });

  it("says the news of a change from inside the drawer", async () => {
    // arrange
    const { user } = renderPanel({
      presentation: "drawer",
      changeNews: ["Refit can no longer be undone"],
    });

    // act
    await user.click(removeButton("Chicken pilaf"));

    // assert
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getByRole("status"),
      ).toHaveTextContent(
        /^Refit can no longer be undone\. Chicken pilaf removed$/,
      ),
    );
  });

  it("says the news of a copy on the page, which the closed drawer no longer hides", async () => {
    // arrange
    const { user } = renderPanel({
      presentation: "drawer",
      startsOpen: {
        kind: "copy",
        source: { kind: "meal", slot: MONDAY_LUNCH },
      },
      changeNews: ["Refit can no longer be undone"],
    });
    await user.click(dayBox("Tuesday"));

    // act
    await user.click(
      screen.getByRole("button", { name: "Copy lunch to 1 day" }),
    );

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /^Refit can no longer be undone\. Lunch copied to Tuesday$/,
      ),
    );
  });
});

function expectNoPanel() {
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
}

describe("copying a meal", () => {
  const COPY_TITLE = "Copy Monday’s lunch";
  const MONDAY_LUNCH_CELL = /^Monday, Lunch:/;

  async function openCopy(start: PanelStart = {}) {
    const rendered = renderPanel({
      filledMeals: [
        mondayLunchOf(PILAF, APPLE),
        { ...TUESDAY_LUNCH, items: [SOUP] },
      ],
      ...start,
    });
    await rendered.user.click(copyMealButton());

    return rendered;
  }

  it("offers to copy a filled meal only", async () => {
    // arrange
    const { user } = renderPanel({ filledMeals: [mondayLunchOf(APPLE)] });
    expect(copyMealButton()).toBeVisible();

    // act
    await user.click(addButton());

    // assert
    expect(
      screen.queryByRole("button", { name: "Copy meal" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(screen.getByRole("button", { name: "Back to meal" }));
    await user.click(removeButton("Apple"));

    // assert
    expect(
      screen.queryByRole("button", { name: "Copy meal" }),
    ).not.toBeInTheDocument();
  });

  it("lists the other six days with what each holds, none chosen", async () => {
    // arrange, act
    await openCopy();

    // assert
    expect(
      within(panel(COPY_TITLE)).getByText("Chicken pilaf + Apple · 644 kcal"),
    ).toBeVisible();
    const days = within(
      screen.getByRole("group", { name: "Copy to" }),
    ).getAllByRole("checkbox");
    expect(days).toHaveLength(6);
    [
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ].forEach((name, index) => {
      expect(days[index]).toHaveAccessibleName(name);
      expect(days[index]).not.toBeChecked();
    });
    expect(dayBox("Tuesday")).toHaveAccessibleDescription("Tomato soup");
    expect(dayBox("Sunday")).toHaveAccessibleDescription("Empty");
    expect(screen.getByRole("button", { name: "Copy lunch" })).toBeDisabled();
    expect(cell(MONDAY_LUNCH_CELL)).toHaveAttribute("aria-current", "true");
  });

  it("says what will be replaced as she chooses days", async () => {
    // arrange
    const { user } = await openCopy();
    const note = within(panel(COPY_TITLE)).getByRole("status");
    expect(note).toBeEmptyDOMElement();

    // act
    await user.click(dayBox("Sunday"));

    // assert
    expect(note).toBeEmptyDOMElement();

    // act
    await user.click(dayBox("Tuesday"));

    // assert
    expect(note).toHaveTextContent(/^Tuesday’s lunch will be replaced\.$/);
    expect(within(panel(COPY_TITLE)).getByRole("status")).toBe(note);
  });

  it.each(PRESENTATIONS)(
    "copies to the days she chooses and returns to the meal, as a %s",
    async (presentation) => {
      // arrange
      const { saved, user } = await openCopy({ presentation });
      await user.click(dayBox("Tuesday"));
      await user.click(dayBox("Sunday"));

      // act
      await user.click(
        screen.getByRole("button", { name: "Copy lunch to 2 days" }),
      );

      // assert
      expect(saved).toHaveBeenCalledOnce();
      const plan = saved.mock.lastCall![0];
      const copies = (["tue", "sun"] as const).map((day) =>
        MealFilling.itemsOf(plan, { day, mealId: "lunch" }),
      );
      for (const items of copies) {
        expect(items).toEqual([
          { ...PILAF, id: expect.any(String) },
          { ...APPLE, id: expect.any(String) },
        ]);
      }
      const ids = [...copies.flat(), PILAF, APPLE].map((item) => item.id);
      expect(new Set(ids).size).toBe(6);
      expect(MealFilling.itemsOf(plan, MONDAY_LUNCH)).toEqual([PILAF, APPLE]);
      expectNoPanel();
      await waitFor(() => expect(cell(MONDAY_LUNCH_CELL)).toHaveFocus());
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Lunch copied to Tuesday and Sunday",
        ),
      );
    },
  );

  it("keeps one drawer while the meal gives way to the copy", async () => {
    // arrange
    const { user } = renderPanel({ presentation: "drawer" });
    const drawer = screen.getByRole("dialog", { name: "Monday · Lunch" });

    // act
    await user.click(copyMealButton());

    // assert
    expect(screen.getByRole("dialog", { name: COPY_TITLE })).toBe(drawer);
    expect(document.activeElement).toHaveTextContent(/^Copy Monday’s lunch$/);
  });

  it.each(PRESENTATIONS)(
    "changes nothing when it is closed without copying, as a %s",
    async (presentation) => {
      // arrange
      const { saved, user } = await openCopy({ presentation });
      await user.click(dayBox("Tuesday"));

      // act
      await user.click(screen.getByRole("button", { name: "Close" }));

      // assert
      expectNoPanel();
      expect(saved).not.toHaveBeenCalled();
      await waitFor(() => expect(cell(MONDAY_LUNCH_CELL)).toHaveFocus());
    },
  );

  it("works from the keyboard", async () => {
    // arrange
    const { saved, user } = renderPanel({
      filledMeals: [
        mondayLunchOf(PILAF, APPLE),
        { ...TUESDAY_LUNCH, items: [SOUP] },
      ],
    });
    await tabTo(user, copyMealButton);

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(document.activeElement).toHaveTextContent(/^Copy Monday’s lunch$/);

    // act
    await tabTo(user, () => dayBox("Tuesday"));
    await user.keyboard(" ");

    // assert
    expect(dayBox("Tuesday")).toBeChecked();

    // act
    await tabTo(user, () =>
      screen.getByRole("button", { name: "Copy lunch to 1 day" }),
    );
    await user.keyboard("{Enter}");

    // assert
    expect(saved).toHaveBeenCalledOnce();
    expect(MealFilling.itemsOf(saved.mock.lastCall![0], TUESDAY_LUNCH)).toEqual(
      [
        { ...PILAF, id: expect.any(String) },
        { ...APPLE, id: expect.any(String) },
      ],
    );
    expect(cell(MONDAY_LUNCH_CELL)).toHaveFocus();
  });
});

describe("copying a day", () => {
  const COPY_TITLE = "Copy Monday";

  function copyMondayButton(): HTMLElement {
    return screen.getByRole("button", { name: COPY_TITLE });
  }

  async function openCopy(presentation: SidePanelPresentation = "pane") {
    const rendered = renderPanel({
      filledMeals: [
        mondayLunchOf(PILAF, APPLE),
        {
          day: "fri",
          mealId: "breakfast",
          items: [{ ...APPLE, id: "friday-apple" }],
        },
        { day: "fri", mealId: "lunch", items: [SOUP] },
      ],
      presentation,
      startsOpen: null,
    });
    await rendered.user.click(copyMondayButton());

    return rendered;
  }

  it.each(PRESENTATIONS)(
    "copies a whole day and returns to its copy button, as a %s",
    async (presentation) => {
      // arrange
      const { saved, user } = await openCopy(presentation);
      expect(document.activeElement).toHaveTextContent(/^Copy Monday$/);
      expect(screen.getByText("1 meal · 644 kcal")).toBeVisible();
      expect(dayBox("Friday")).toHaveAccessibleDescription("2 meals");

      // act
      await user.click(dayBox("Friday"));

      // assert
      expect(
        screen.getByText(
          "Friday’s 2 meals will be replaced. Meals that are empty on Monday will be left empty.",
        ),
      ).toBeVisible();

      // act
      await user.click(
        screen.getByRole("button", { name: "Copy day to 1 day" }),
      );

      // assert
      expect(saved).toHaveBeenCalledOnce();
      const plan = saved.mock.lastCall![0];
      expect(
        MealFilling.itemsOf(plan, { day: "fri", mealId: "breakfast" }),
      ).toEqual([]);
      expect(
        MealFilling.itemsOf(plan, { day: "fri", mealId: "lunch" }),
      ).toEqual([
        { ...PILAF, id: expect.any(String) },
        { ...APPLE, id: expect.any(String) },
      ]);
      expectNoPanel();
      await waitFor(() => expect(copyMondayButton()).toHaveFocus());
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Monday copied to Friday",
        ),
      );
    },
  );

  it("keeps the chosen days when the same day is opened again", async () => {
    // arrange
    const { user } = await openCopy();
    await user.click(dayBox("Tuesday"));

    // act
    await user.click(copyMondayButton());

    // assert
    expect(dayBox("Tuesday")).toBeChecked();
    expect(document.activeElement).toHaveTextContent(/^Copy Monday$/);
    expect(document.activeElement).not.toBe(copyMondayButton());
  });
});

describe("alternatives", () => {
  const LUNCH_TAG = { id: "tag-lunch", label: "Lunch" };
  const TURKEY_WRAP: PlacedAlternative = {
    id: "alternative-turkey",
    kind: "recipe",
    recipeId: "turkey-wrap",
    name: "Turkey wrap",
    icon: null,
    prepMinutes: 10,
    cookMinutes: 5,
    instructions: "",
    ingredients: [
      {
        foodId: "turkey",
        name: "Turkey",
        grams: 200,
        method: "grilled",
        per100g: { kcal: 322, protein: 20, carb: 30, fat: 10 },
      },
    ],
  };
  const LENTIL_SALAD: PlacedAlternative = {
    ...TURKEY_WRAP,
    id: "alternative-lentils",
    recipeId: "lentil-salad",
    name: "Lentil salad",
    ingredients: [
      {
        foodId: "lentils",
        name: "Lentils",
        grams: 100,
        method: "boiled",
        per100g: { kcal: 585, protein: 20, carb: 30, fat: 10 },
      },
    ],
  };
  const LIBRARY_WITH_LUNCHES: PlaceableNutrition = {
    ...LIBRARY,
    recipes: [
      ...LIBRARY.recipes,
      {
        recipeId: "turkey-wrap",
        name: "Turkey wrap",
        icon: null,
        prepMinutes: 10,
        cookMinutes: 5,
        instructions: "",
        tagIds: [LUNCH_TAG.id],
        ingredients: [
          {
            foodId: "turkey",
            name: "Turkey",
            grams: 200,
            method: "grilled",
            kcal: 322,
            protein: 20,
            carb: 30,
            fat: 10,
            allergens: [],
          },
        ],
      },
    ],
    mealTimeTags: [LUNCH_TAG],
  };
  const PILAF_WITH_TWO: PlacedRecipe = {
    ...PILAF,
    alternatives: [TURKEY_WRAP, LENTIL_SALAD],
  };

  function suggestButton(name = "Chicken pilaf"): HTMLElement {
    return screen.getByRole("button", {
      name: `Suggest alternatives to ${name}`,
    });
  }

  function addAlternativeButton(name = "Chicken pilaf"): HTMLElement {
    return screen.getByRole("button", {
      name: `Add an alternative to ${name}`,
    });
  }

  function rowOf(name: string): HTMLElement {
    return within(
      screen.getByRole("list", { name: "Alternatives to Chicken pilaf" }),
    )
      .getByText(name)
      .closest("li")!;
  }

  function removeAlternativeButton(name: string): HTMLElement {
    return screen.getByRole("button", {
      name: `Remove ${name} from alternatives`,
    });
  }

  function announcements(presentation: SidePanelPresentation): HTMLElement {
    return presentation === "drawer"
      ? within(screen.getByRole("dialog")).getByRole("status")
      : screen.getByRole("status");
  }

  it("are offered for every placed recipe and no placed food", () => {
    // arrange, act
    renderPanel({ filledMeals: [mondayLunchOf(PILAF, SOUP, APPLE)] });

    // assert
    for (const name of ["Chicken pilaf", "Tomato soup"]) {
      expect(
        within(itemOf(name)).getByRole("heading", {
          level: 4,
          name: "Alternatives",
        }),
      ).toBeVisible();
      expect(itemOf(name)).toContainElement(suggestButton(name));
      expect(itemOf(name)).toContainElement(addAlternativeButton(name));
    }
    expect(
      within(itemOf("Apple")).queryByRole("heading", { name: "Alternatives" }),
    ).not.toBeInTheDocument();
    expect(within(itemOf("Apple")).getAllByRole("button")).toEqual([
      removeButton("Apple"),
    ]);
  });

  describe.each(PRESENTATIONS)("as a %s", (presentation) => {
    it.each([
      { from: "Suggest", open: suggestButton, heading: "Suggested for lunch" },
      { from: "Add", open: addAlternativeButton, heading: "All recipes" },
    ])(
      'open from "$from" on "$heading" with the focus on the title',
      async ({ open, heading }) => {
        // arrange
        const { user } = renderPanel({
          nutritionLibrary: LIBRARY_WITH_LUNCHES,
          presentation,
        });

        // act
        await user.click(open());

        // assert
        expect(
          screen.getByRole(
            presentation === "drawer" ? "dialog" : "complementary",
            { name: "Alternatives" },
          ),
        ).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: heading })).toBeVisible();
        expect(document.activeElement).toHaveTextContent(/^Alternatives$/);
        expect(
          screen.queryByRole("button", { name: "Next empty meal" }),
        ).not.toBeInTheDocument();
      },
    );

    it("are added one after another, then listed in the meal", async () => {
      // arrange
      const { storedItems, user } = renderPanel({
        nutritionLibrary: LIBRARY_WITH_LUNCHES,
        presentation,
      });
      await user.click(suggestButton());

      // act
      await user.click(
        screen.getByRole("button", {
          name: "Add Turkey wrap as an alternative",
        }),
      );

      // assert
      expect(
        screen.getByRole("heading", { level: 2, name: "Alternatives" }),
      ).toBeVisible();
      expect(within(itemOf("Turkey wrap")).getByText("Added")).toBeVisible();
      expect(storedItems()).toEqual([
        {
          ...PILAF,
          alternatives: [{ ...TURKEY_WRAP, id: expect.any(String) }],
        },
        APPLE,
      ]);
      await waitFor(() =>
        expect(announcements(presentation)).toHaveTextContent(
          "Turkey wrap added as an alternative to Chicken pilaf",
        ),
      );

      // act
      await user.click(screen.getByRole("button", { name: "Done" }));

      // assert
      expect(
        screen.getByRole("heading", { level: 2, name: "Monday · Lunch" }),
      ).toBeVisible();
      expect(document.activeElement).toHaveTextContent(/^Monday · Lunch$/);
      expect(within(rowOf("Turkey wrap")).getByText("644 kcal")).toBeVisible();
      expect(within(rowOf("Turkey wrap")).getByText("+48 kcal")).toBeVisible();
    });

    it("are removed one by one, moving on to the next", async () => {
      // arrange
      const { storedItems, user } = renderPanel({
        filledMeals: [mondayLunchOf(PILAF_WITH_TWO)],
        presentation,
      });

      // act
      await user.click(removeAlternativeButton("Turkey wrap"));

      // assert
      expect(storedItems()).toEqual([
        { ...PILAF, alternatives: [LENTIL_SALAD] },
      ]);
      expect(removeAlternativeButton("Lentil salad")).toHaveFocus();
      await waitFor(() =>
        expect(announcements(presentation)).toHaveTextContent(
          "Turkey wrap removed from alternatives",
        ),
      );

      // act
      await user.click(removeAlternativeButton("Lentil salad"));

      // assert
      expect(storedItems()).toEqual([PILAF]);
      expect(addAlternativeButton()).toHaveFocus();
      expect(
        screen.queryByRole("list", { name: "Alternatives to Chicken pilaf" }),
      ).not.toBeInTheDocument();
    });

    it("close with the whole panel", async () => {
      // arrange
      const { user } = renderPanel({ presentation });
      await user.click(addAlternativeButton());

      // act
      await user.click(screen.getByRole("button", { name: "Close" }));

      // assert
      expectNoPanel();
      await waitFor(() => expect(cell(/^Monday, Lunch:/)).toHaveFocus());
    });
  });

  it("go to the recipe they were opened for", async () => {
    // arrange
    const { storedItems, user } = renderPanel({
      filledMeals: [mondayLunchOf(PILAF, SOUP)],
      nutritionLibrary: LIBRARY_WITH_LUNCHES,
    });

    // act
    await user.click(addAlternativeButton("Tomato soup"));
    await user.click(
      screen.getByRole("button", { name: "Add Turkey wrap as an alternative" }),
    );

    // assert
    expect(storedItems()).toEqual([
      PILAF,
      { ...SOUP, alternatives: [{ ...TURKEY_WRAP, id: expect.any(String) }] },
    ]);
  });

  it("show when none of her recipes is suggested, and lead to all of them", async () => {
    // arrange
    const { user } = renderPanel({
      nutritionLibrary: {
        ...LIBRARY_WITH_LUNCHES,
        recipes: LIBRARY.recipes,
      },
    });
    await user.click(suggestButton());

    // act
    await user.click(screen.getByRole("button", { name: "Show all recipes" }));

    // assert
    expect(screen.getByRole("heading", { name: "All recipes" })).toBeVisible();
    expect(itemOf("Tomato soup")).toBeVisible();
  });

  it("leave the meal's totals and the recipe's calories alone", () => {
    // arrange, act
    renderPanel({ filledMeals: [mondayLunchOf(PILAF_WITH_TWO, APPLE)] });

    // assert
    expect(rowOf("Turkey wrap")).toBeVisible();
    expect(tiles()).toEqual(["644", "52g", "64g", "20g"]);
    expect(within(itemOf("Chicken pilaf")).getByText("596 kcal")).toBeVisible();
  });

  it("show their difference from the recipe as it is fitted", async () => {
    // arrange
    const { user } = renderPanel({
      filledMeals: [mondayLunchOf(PILAF_WITH_TWO)],
    });
    expect(within(rowOf("Turkey wrap")).getByText("+48 kcal")).toBeVisible();
    expect(
      within(rowOf("Lentil salad")).getByText("\u221211 kcal"),
    ).toBeVisible();

    // act
    await user.clear(servingsOf("Chicken pilaf"));
    await user.type(servingsOf("Chicken pilaf"), "2");

    // assert
    expect(within(rowOf("Turkey wrap")).getByText("644 kcal")).toBeVisible();
    expect(
      within(rowOf("Turkey wrap")).getByText("\u2212548 kcal"),
    ).toBeVisible();
  });

  it("stay listed and removable when the library no longer has their recipe", async () => {
    // arrange
    const { storedItems, user } = renderPanel({
      filledMeals: [mondayLunchOf({ ...PILAF, alternatives: [LENTIL_SALAD] })],
    });
    expect(within(rowOf("Lentil salad")).getByText("585 kcal")).toBeVisible();

    // act
    await user.click(removeAlternativeButton("Lentil salad"));

    // assert
    expect(storedItems()).toEqual([PILAF]);
  });

  it("go with the recipe when it is removed", async () => {
    // arrange
    const { storedItems, user } = renderPanel({
      filledMeals: [mondayLunchOf(PILAF_WITH_TWO, APPLE)],
    });
    expect(rowOf("Turkey wrap")).toBeVisible();

    // act
    await user.click(removeButton("Chicken pilaf"));

    // assert
    expect(storedItems()).toEqual([APPLE]);
    expect(
      screen.queryByRole("heading", { name: "Alternatives" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Turkey wrap")).not.toBeInTheDocument();
  });
});
