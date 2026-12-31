// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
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
  MealFilling,
  WEEKDAYS,
  type FilledMeal,
  type MealPlan,
  type MealSlot,
  type PlaceableNutrition,
  type PlacedFood,
  type PlacedItem,
  type PlacedRecipe,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { SidePanelPresentation } from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";
import { stubBrowserApis } from "~test-support/program-session-harness";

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
        },
      ],
    },
  ],
  foods: [],
  mealTimeTags: [],
};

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

type PanelStart = {
  filledMeals?: FilledMeal[];
  presentation?: SidePanelPresentation;
  startsOpen?: OpenMealPanel | null;
};

function renderPanel({
  filledMeals = [mondayLunchOf(PILAF, APPLE)],
  presentation = "pane",
  startsOpen = { kind: "meal", slot: MONDAY_LUNCH },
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
          dailyTargets={undefined}
          mealPlan={mealPlan}
          onCopyDay={(day) =>
            open({ kind: "copy", source: { kind: "day", day } })
          }
          onOpenMeal={openMeal}
          openMeal={markedMealOf(openPanel)}
        />
        {openPanel && (
          <MealPanel
            dailyTargets={undefined}
            mealPlan={mealPlan}
            nutritionLibrary={LIBRARY}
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
    expect(ingredients[0]).toHaveTextContent("Chicken breast · grilled 140 g");
    expect(ingredients[1]).toHaveTextContent("Rice · raw 50 g");
  });

  it("shows no ingredient list for a recipe without ingredients", () => {
    // arrange, act
    renderPanel({
      filledMeals: [mondayLunchOf({ ...PILAF, ingredients: [] })],
    });

    // assert
    expect(
      within(itemOf("Chicken pilaf")).queryByRole("list"),
    ).not.toBeInTheDocument();
  });
});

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

  it.each([
    { typed: "an empty field", keys: "", kept: 100 },
    { typed: "0", keys: "0", kept: 100 },
    { typed: "1.5", keys: "1.5", kept: 1 },
    { typed: "100000", keys: "100000", kept: 10_000 },
  ])(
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
      if (kept === APPLE.grams) expect(saved).not.toHaveBeenCalled();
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
