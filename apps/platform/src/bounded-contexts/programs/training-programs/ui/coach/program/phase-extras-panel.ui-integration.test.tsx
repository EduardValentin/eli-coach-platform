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
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  DailyTargets,
  Meal,
  MealPlan,
  PhaseExtra,
  PlaceableFood,
  PlaceableNutrition,
  PlaceableRecipe,
  PlacedFood,
  PlacedRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { SidePanelPresentation } from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";
import { stubBrowserApis } from "~test-support/program-session-harness";

import type { MealPanelClient } from "./alternatives";
import { EditorAnnouncerProvider } from "./editor-announcer";
import { PhaseExtrasPanel } from "./phase-extras-panel";
import type { PhaseWeek } from "./phase-week";
import { closestFirst } from "./placing";

type User = ReturnType<typeof userEvent.setup>;

const PRESENTATIONS: SidePanelPresentation[] = ["pane", "drawer"];
const ADD_TO_SNACK = "Add recipe or food to Extra snack";

const MEALS: Meal[] = [
  { id: "breakfast", name: "Breakfast", time: "08:00" },
  { id: "lunch", name: "Lunch", time: "12:30" },
  { id: "dinner", name: "Dinner", time: "19:30" },
];

const BASE_TARGETS: DailyTargets = {
  facts: { ageYears: 34, heightCm: 170, weightKg: 70 },
  formulaVersion: null,
  restingRateKcal: null,
  activityLevel: null,
  maintenanceKcal: null,
  adjustmentPercent: null,
  dailyCalories: 2160,
  macroShares: { protein: 30, carbs: 40, fat: 30 },
};

const LUTEAL: PhaseWeek = {
  phase: "luteal",
  change: 180,
  targets: { ...BASE_TARGETS, dailyCalories: 2340 },
  takesExtras: true,
};

const YOGURT: PlacedRecipe = {
  id: "item-yogurt",
  kind: "recipe",
  recipeId: "yogurt",
  name: "Cocoa yogurt",
  icon: null,
  prepMinutes: 5,
  cookMinutes: 0,
  instructions: "",
  ingredients: [
    {
      foodId: "skyr",
      name: "Skyr",
      grams: 200,
      method: "raw",
      per100g: { kcal: 50, protein: 10, carb: 4, fat: 0 },
    },
  ],
};

const BANANA: PlacedFood = {
  id: "item-banana",
  kind: "food",
  foodId: "banana",
  name: "Banana",
  icon: "fruit",
  grams: 100,
  per100g: { kcal: 90, protein: 1, carb: 23, fat: 0 },
};

function recipeOf(name: string, kcal: number): PlaceableRecipe {
  return {
    recipeId: name,
    name,
    icon: null,
    prepMinutes: 5,
    cookMinutes: 0,
    instructions: "",
    tagIds: [],
    ingredients: [
      {
        foodId: `food of ${name}`,
        name: "Oats",
        grams: 100,
        method: "raw",
        kcal,
        protein: 4,
        carb: 12,
        fat: 2,
        allergens: [],
      },
    ],
  };
}

const PLACEABLE_BANANA: PlaceableFood = {
  foodId: "banana",
  name: "Banana",
  category: "carb",
  icon: "fruit",
  kcal: 90,
  protein: 1,
  carb: 23,
  fat: 0,
  defaultPortionGrams: 120,
};

const LIBRARY: PlaceableNutrition = {
  recipes: [
    recipeOf("Protein shake", 300),
    recipeOf("Oat bar", 85),
    recipeOf("Rice cake", 40),
  ],
  foods: [PLACEABLE_BANANA],
  mealTimeTags: [],
};

const CLIENT: MealPanelClient = {
  firstName: "Mara",
  allergens: { status: "none" },
};

function extraOf(changes: Partial<PhaseExtra> = {}): PhaseExtra {
  return {
    id: "extra-snack",
    phase: "luteal",
    name: "Extra snack",
    time: "21:00",
    items: [],
    ...changes,
  };
}

const SNACK_WITH_YOGURT = extraOf({ items: [YOGURT] });
const EMPTY_LATE_BITE = extraOf({
  id: "extra-late",
  name: "Late bite",
  time: "22:00",
});
const FOLLICULAR_EXTRA = extraOf({
  id: "extra-follicular",
  phase: "follicular",
  name: "Morning fruit",
  time: "10:00",
  items: [{ ...BANANA, id: "item-follicular-banana" }],
});

function bananas(count: number): PlacedFood[] {
  return Array.from({ length: count }, (_, index) => ({
    ...BANANA,
    id: `banana-${index}`,
    name: `Banana ${index + 1}`,
  }));
}

type PanelStart = {
  phaseExtras?: PhaseExtra[];
  presentation?: SidePanelPresentation;
  changeNews?: string[];
};

function renderPanel({
  phaseExtras = [SNACK_WITH_YOGURT],
  presentation = "pane",
  changeNews = [],
}: PanelStart = {}) {
  const saved = vi.fn<(plan: MealPlan) => void>();
  const onClose = vi.fn();

  function HeldPanel() {
    const [mealPlan, setMealPlan] = useState<MealPlan>({
      meals: MEALS,
      ...(phaseExtras.length > 0 && { phaseExtras }),
    });
    const title = useRef<HTMLDivElement>(null);

    return (
      <PhaseExtrasPanel
        baseCalories={2160}
        changeNewsOf={() => changeNews}
        client={CLIENT}
        mealPlan={mealPlan}
        nutritionLibrary={LIBRARY}
        onChange={(update) => {
          const next = update(mealPlan);
          saved(next);
          setMealPlan(next);
        }}
        onClose={onClose}
        phaseWeek={LUTEAL}
        presentation={presentation}
        titleRef={title}
      />
    );
  }

  render(
    <EditorAnnouncerProvider>
      <HeldPanel />
    </EditorAnnouncerProvider>,
  );

  return {
    onClose,
    saved,
    storedExtras: () => saved.mock.lastCall?.[0].phaseExtras,
    user: userEvent.setup(),
  };
}

function panelTitle(name: string): HTMLElement {
  return screen.getByRole("heading", { level: 2, name });
}

function summary(): Record<string, string | null> {
  return Object.fromEntries(
    ["Daily target", "Base week", "Luteal", "In extras"].map((term) => [
      term,
      screen.getByText(term, { selector: "dt" }).nextElementSibling!
        .textContent,
    ]),
  );
}

function nameField(name: string): HTMLInputElement {
  return screen.getByRole("textbox", { name: `Name of ${name}` });
}

function timeSelect(name: string): HTMLElement {
  return screen.getByRole("combobox", { name: `Time of ${name}` });
}

function removeButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Remove ${name}` });
}

function addExtraButton(): HTMLElement {
  return screen.getByRole("button", { name: "Add extra" });
}

function addItemButton(extraName: string): HTMLElement {
  return screen.getByRole("button", {
    name: `Add recipe or food to ${extraName}`,
  });
}

function extraBlock(name: string): HTMLElement {
  return nameField(name).closest<HTMLElement>("[data-extra-id]")!;
}

function namesInOrder(): string[] {
  return screen
    .getAllByRole<HTMLInputElement>("textbox", { name: /^Name of/ })
    .map((field) => field.value);
}

function itemsOf(extraName: string): (string | null)[] {
  return within(extraBlock(extraName))
    .queryAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
}

function pickerTitles(): (string | null)[] {
  return within(screen.getByRole("list", { name: "Recipes" }))
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
}

function removalQuestion(name: string): HTMLElement {
  return screen.getByRole("group", { name: `Remove ${name}?` });
}

function cancelButton(): HTMLElement {
  return screen.getByRole("button", { name: "Cancel" });
}

async function chooseTime(user: User, name: string, time: string) {
  await user.click(timeSelect(name));
  await user.click(await screen.findByRole("option", { name: time }));
}

async function retype(user: User, name: string, text: string) {
  await user.clear(nameField(name));
  if (text) await user.type(nameField(name), text);
}

async function expectStatus(message: string) {
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(message),
  );
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("what the phase's extras hold", () => {
  it("is titled with the phase and sums up its target, the base week, the change and the extras", () => {
    // arrange, act
    renderPanel({
      phaseExtras: [
        FOLLICULAR_EXTRA,
        SNACK_WITH_YOGURT,
        extraOf({ id: "extra-late", time: "22:00", items: [BANANA] }),
      ],
    });

    // assert
    expect(
      screen.getByRole("complementary", { name: "Luteal extras" }),
    ).toContainElement(panelTitle("Luteal extras"));
    expect(summary()).toEqual({
      "Daily target": "2,340 kcal",
      "Base week": "2,160 kcal",
      Luteal: "+180 kcal",
      "In extras": "190 kcal",
    });
  });

  it("shows only the summary and Add extra while the phase has no extras", () => {
    // arrange, act
    renderPanel({ phaseExtras: [FOLLICULAR_EXTRA] });

    // assert
    expect(summary()["In extras"]).toBe("0 kcal");
    expect(addExtraButton()).toBeVisible();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button").map(({ textContent }) => textContent),
    ).toEqual(["", "Add extra"]);
  });

  it("lists each extra in time order with its name, time, totals, days and items", () => {
    // arrange, act
    renderPanel({
      phaseExtras: [EMPTY_LATE_BITE, SNACK_WITH_YOGURT, FOLLICULAR_EXTRA],
    });

    // assert
    expect(namesInOrder()).toEqual(["Extra snack", "Late bite"]);
    expect(timeSelect("Extra snack")).toHaveTextContent("21:00");
    const snack = within(extraBlock("Extra snack"));
    expect(
      ["kcal", "P", "C", "F"].map(
        (label) =>
          snack.getByText(label, { selector: "dt" }).nextElementSibling!
            .textContent,
      ),
    ).toEqual(["100", "20g", "8g", "0g"]);
    expect(snack.getByText("Days").nextElementSibling).toHaveTextContent(
      "Monday – Sunday",
    );
    expect(itemsOf("Extra snack")).toEqual(["Cocoa yogurt"]);
    expect(itemsOf("Late bite")).toEqual([]);
    expect(
      within(extraBlock("Late bite")).queryByRole("list"),
    ).not.toBeInTheDocument();
    expect(addItemButton("Late bite")).toBeVisible();
  });
});

describe("adding an extra", () => {
  it("adds Extra snack after the day's food, with its name ready to type over, and says so", async () => {
    // arrange
    const { storedExtras, user } = renderPanel({ phaseExtras: [] });

    // act
    await user.click(addExtraButton());

    // assert
    const added = nameField("Extra snack");
    expect(timeSelect("Extra snack")).toHaveTextContent("21:00");
    expect(added).toHaveFocus();
    expect([added.selectionStart, added.selectionEnd]).toEqual([0, 11]);
    expect(storedExtras()).toEqual([
      {
        id: expect.stringMatching(/.+/),
        phase: "luteal",
        name: "Extra snack",
        time: "21:00",
        items: [],
      },
    ]);
    await expectStatus("Extra snack added at 21:00");
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
      added,
    );
  });

  it("offers no more than 5 extras in a phase", async () => {
    // arrange
    const four = Array.from({ length: 4 }, (_, index) =>
      extraOf({
        id: `extra-${index}`,
        name: `Extra ${index + 1}`,
        time: `2${index}:00`,
      }),
    );
    const { user } = renderPanel({ phaseExtras: [...four, FOLLICULAR_EXTRA] });

    // act
    await user.click(addExtraButton());

    // assert
    expect(namesInOrder()).toHaveLength(5);
    expect(
      screen.queryByRole("button", { name: "Add extra" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("A phase holds 5 extras at most.")).toBeVisible();
  });
});

describe("an extra's name", () => {
  it("renames the extra when she leaves the field", async () => {
    // arrange
    const { saved, storedExtras, user } = renderPanel();

    // act
    await retype(user, "Extra snack", "  Evening yogurt ");
    expect(saved).not.toHaveBeenCalled();
    await user.tab();

    // assert
    expect(saved).toHaveBeenCalledOnce();
    expect(storedExtras()).toEqual([
      { ...SNACK_WITH_YOGURT, name: "Evening yogurt" },
    ]);
    expect(nameField("Evening yogurt")).toHaveValue("Evening yogurt");
  });

  it.each([
    { typed: "", problem: "Give this extra a name." },
    { typed: "x".repeat(41), problem: "Use 40 characters at most." },
  ])(
    "explains the name “$typed” and keeps the old one",
    async ({ typed, problem }) => {
      // arrange
      const { saved, user } = renderPanel();

      // act
      await retype(user, "Extra snack", typed);
      await user.tab();

      // assert
      expect(screen.getByRole("alert")).toHaveTextContent(problem);
      expect(nameField("Extra snack")).toBeInvalid();
      expect(nameField("Extra snack")).toHaveAccessibleDescription(problem);
      expect(saved).not.toHaveBeenCalled();
    },
  );
});

describe("an extra's time", () => {
  it("refuses a time another extra of the phase has and keeps the old one", async () => {
    // arrange
    const { saved, user } = renderPanel({
      phaseExtras: [SNACK_WITH_YOGURT, EMPTY_LATE_BITE],
    });
    const problem = "21:00 is taken by Extra snack. Choose another time.";

    // act
    await chooseTime(user, "Late bite", "21:00");

    // assert
    expect(screen.getByRole("alert")).toHaveTextContent(problem);
    expect(timeSelect("Late bite")).toHaveTextContent("22:00");
    expect(timeSelect("Late bite")).toHaveAttribute("aria-invalid", "true");
    expect(timeSelect("Late bite")).toHaveAccessibleDescription(problem);
    expect(saved).not.toHaveBeenCalled();

    // act
    await chooseTime(user, "Late bite", "22:15");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(timeSelect("Late bite")).toHaveTextContent("22:15");
  });

  it("takes the time of a base meal or of another phase's extra", async () => {
    // arrange
    const { storedExtras, user } = renderPanel({
      phaseExtras: [SNACK_WITH_YOGURT, FOLLICULAR_EXTRA],
    });

    // act
    await chooseTime(user, "Extra snack", "19:30");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(storedExtras()?.[0].time).toBe("19:30");

    // act
    await chooseTime(user, "Extra snack", "10:00");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(storedExtras()?.[0].time).toBe("10:00");
  });

  it("moves a retimed extra to its place in time order and says so", async () => {
    // arrange
    const { user } = renderPanel({
      phaseExtras: [SNACK_WITH_YOGURT, EMPTY_LATE_BITE],
    });

    // act
    await chooseTime(user, "Late bite", "20:00");

    // assert
    expect(namesInOrder()).toEqual(["Late bite", "Extra snack"]);
    await expectStatus("Late bite moved to 20:00, extra 1 of 2");
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
      timeSelect("Late bite"),
    );
  });
});

describe("filling an extra", () => {
  it("names each add button by its extra", () => {
    // arrange, act
    renderPanel({ phaseExtras: [SNACK_WITH_YOGURT, EMPTY_LATE_BITE] });

    // assert
    expect(addItemButton("Extra snack")).toHaveTextContent(
      "Add recipe or food",
    );
    expect(addItemButton("Late bite")).toHaveTextContent("Add recipe or food");
  });

  it("shows the picker under the extra's name and time, with a way back to the extras", async () => {
    // arrange
    const { saved, user } = renderPanel({
      phaseExtras: [EMPTY_LATE_BITE, SNACK_WITH_YOGURT],
    });

    // act
    await user.click(addItemButton("Late bite"));

    // assert
    expect(panelTitle("Late bite · 22:00")).toBeVisible();
    expect(document.activeElement).toHaveTextContent(/^Late bite · 22:00$/);
    expect(screen.queryByText("Daily target")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Next empty meal" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(screen.getByRole("button", { name: "Back to extras" }));

    // assert
    expect(panelTitle("Luteal extras")).toBeVisible();
    expect(addItemButton("Late bite")).toHaveFocus();
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
      addItemButton("Late bite"),
    );
    expect(saved).not.toHaveBeenCalled();
  });

  it("returns to the extra with the recipe she places, and says so", async () => {
    // arrange
    const { storedExtras, user } = renderPanel({
      phaseExtras: [SNACK_WITH_YOGURT, EMPTY_LATE_BITE],
    });
    await user.click(addItemButton("Late bite"));

    // act
    await user.click(screen.getByRole("button", { name: "Add Oat bar" }));

    // assert
    expect(panelTitle("Luteal extras")).toBeVisible();
    expect(itemsOf("Late bite")).toEqual(["Oat bar"]);
    expect(itemsOf("Extra snack")).toEqual(["Cocoa yogurt"]);
    expect(storedExtras()).toEqual([
      SNACK_WITH_YOGURT,
      {
        ...EMPTY_LATE_BITE,
        items: [
          expect.objectContaining({ kind: "recipe", recipeId: "Oat bar" }),
        ],
      },
    ]);
    expect(addItemButton("Late bite")).toHaveFocus();
    await expectStatus("Oat bar added");
  });

  it("places a food with the grams she types", async () => {
    // arrange
    const { storedExtras, user } = renderPanel();
    await user.click(screen.getByRole("button", { name: ADD_TO_SNACK }));
    await user.click(screen.getByRole("tab", { name: "Foods" }));

    // act
    await user.click(screen.getByRole("button", { name: "Add Banana" }));
    await user.click(screen.getByRole("button", { name: "Add food" }));

    // assert
    expect(itemsOf("Extra snack")).toEqual(["Cocoa yogurt", "Banana"]);
    expect(storedExtras()?.[0].items[1]).toEqual(
      expect.objectContaining({ kind: "food", foodId: "banana", grams: 120 }),
    );
  });

  it("orders the picker's recipes by the calories the phase still lacks", async () => {
    // arrange
    const { user } = renderPanel({
      phaseExtras: [SNACK_WITH_YOGURT, EMPTY_LATE_BITE, FOLLICULAR_EXTRA],
    });

    // act
    await user.click(addItemButton("Late bite"));

    // assert
    expect(screen.getByText("Closest to 80 kcal")).toBeVisible();
    expect(pickerTitles()).toEqual(
      closestFirst(LIBRARY.recipes, 80).map(({ name }) => name),
    );
    expect(pickerTitles()).toEqual(["Oat bar", "Rice cake", "Protein shake"]);
  });

  it("orders the picker's recipes by name once the extras hold the whole change", async () => {
    // arrange
    const { user } = renderPanel({
      phaseExtras: [extraOf({ items: [YOGURT, BANANA] })],
    });

    // act
    await user.click(addItemButton("Extra snack"));

    // assert
    expect(screen.queryByText(/^Closest to/)).not.toBeInTheDocument();
    expect(pickerTitles()).toEqual(["Oat bar", "Protein shake", "Rice cake"]);
  });

  it("puts a line in place of the add button at 8 items", () => {
    // arrange, act
    renderPanel({
      phaseExtras: [extraOf({ items: bananas(8) }), EMPTY_LATE_BITE],
    });

    // assert
    expect(
      screen.queryByRole("button", { name: ADD_TO_SNACK }),
    ).not.toBeInTheDocument();
    expect(
      within(extraBlock("Extra snack")).getByText(
        "This extra is full. It holds 8 items at most.",
      ),
    ).toBeVisible();
    expect(addItemButton("Late bite")).toBeVisible();
  });

  it("returns to the last item's amount when the placed item fills the extra", async () => {
    // arrange
    const { user } = renderPanel({
      phaseExtras: [extraOf({ items: bananas(7) })],
    });
    await user.click(addItemButton("Extra snack"));

    // act
    await user.click(screen.getByRole("button", { name: "Add Oat bar" }));

    // assert
    expect(
      screen.getByRole("textbox", { name: "Servings of Oat bar" }),
    ).toHaveFocus();
  });
});

describe("the items of an extra", () => {
  it("change a food's grams", async () => {
    // arrange
    const { storedExtras, user } = renderPanel({
      phaseExtras: [extraOf({ items: [BANANA] })],
    });
    const grams = screen.getByRole("textbox", { name: "Grams of Banana" });

    // act
    await user.clear(grams);
    await user.type(grams, "150");

    // assert
    expect(storedExtras()?.[0].items).toEqual([{ ...BANANA, grams: 150 }]);
    expect(summary()["In extras"]).toBe("135 kcal");
  });

  it("scale a recipe to its servings", async () => {
    // arrange
    const { storedExtras, user } = renderPanel();
    const servings = screen.getByRole("textbox", {
      name: "Servings of Cocoa yogurt",
    });

    // act
    await user.clear(servings);
    await user.type(servings, "2");

    // assert
    expect(storedExtras()?.[0].items).toEqual([
      {
        ...YOGURT,
        servings: 2,
        ingredients: [{ ...YOGURT.ingredients[0], grams: 400 }],
      },
    ]);
  });

  it("lock an ingredient", async () => {
    // arrange
    const { storedExtras, user } = renderPanel();

    // act
    await user.click(
      screen.getByRole("button", {
        name: "Client can't swap Skyr in Cocoa yogurt",
      }),
    );

    // assert
    expect(storedExtras()?.[0].items).toEqual([
      { ...YOGURT, ingredients: [{ ...YOGURT.ingredients[0], locked: true }] },
    ]);
  });

  it("take alternatives and return to the extra they belong to", async () => {
    // arrange
    const { storedExtras, user } = renderPanel({
      phaseExtras: [EMPTY_LATE_BITE, SNACK_WITH_YOGURT],
    });

    // act
    await user.click(
      screen.getByRole("button", {
        name: "Add an alternative to Cocoa yogurt",
      }),
    );

    // assert
    expect(panelTitle("Alternatives")).toBeVisible();
    expect(document.activeElement).toHaveTextContent(/^Alternatives$/);
    expect(screen.getByText("Extra snack · 100 kcal")).toBeVisible();
    expect(screen.queryByText("Daily target")).not.toBeInTheDocument();

    // act
    await user.click(
      screen.getByRole("button", { name: "Add Oat bar as an alternative" }),
    );

    // assert
    expect(storedExtras()?.[1].items).toEqual([
      {
        ...YOGURT,
        alternatives: [expect.objectContaining({ recipeId: "Oat bar" })],
      },
    ]);
    await expectStatus("Oat bar added as an alternative to Cocoa yogurt");

    // act
    await user.click(screen.getByRole("button", { name: "Done" }));

    // assert
    expect(panelTitle("Luteal extras")).toBeVisible();
    expect(
      screen.getByRole("list", { name: "Alternatives to Cocoa yogurt" }),
    ).toHaveTextContent("Oat bar");
    expect(addItemButton("Extra snack")).toHaveFocus();
  });

  it("are removed one by one, leaving the extra when the last one goes", async () => {
    // arrange
    const { storedExtras, user } = renderPanel({
      phaseExtras: [extraOf({ items: [YOGURT, BANANA] })],
    });

    // act
    await user.click(removeButton("Cocoa yogurt"));

    // assert
    expect(removeButton("Banana")).toHaveFocus();
    await expectStatus("Cocoa yogurt removed");

    // act
    await user.click(removeButton("Banana"));

    // assert
    expect(storedExtras()).toEqual([extraOf()]);
    expect(addItemButton("Extra snack")).toHaveFocus();
  });
});

describe("what a change to the extras ends elsewhere", () => {
  it.each(PRESENTATIONS)(
    "is said before the change's own message in the %s",
    async (presentation) => {
      // arrange
      const { user } = renderPanel({
        phaseExtras: [EMPTY_LATE_BITE],
        presentation,
        changeNews: ["Refit can no longer be undone"],
      });

      // act
      await user.click(removeButton("Late bite"));

      // assert
      expect(
        await screen.findByText(
          "Refit can no longer be undone. Late bite removed",
        ),
      ).toHaveRole("status");
    },
  );
});

describe("removing an extra", () => {
  it("asks in the row of an extra that holds food, with the focus on Cancel", async () => {
    // arrange
    const { saved, user } = renderPanel();

    // act
    await user.click(removeButton("Extra snack"));

    // assert
    const question = removalQuestion("Extra snack");
    expect(extraBlock("Extra snack")).toContainElement(question);
    expect(question).toHaveAccessibleDescription(
      "The food it holds is removed too.",
    );
    expect(cancelButton()).toHaveFocus();
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
      question,
    );
    expect(itemsOf("Extra snack")).toEqual(["Cocoa yogurt"]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it.each(PRESENTATIONS)(
    "Escape closes the question and not the %s",
    async (presentation) => {
      // arrange
      const { onClose, saved, user } = renderPanel({ presentation });
      await user.click(removeButton("Extra snack"));

      // act
      await user.keyboard("{Escape}");

      // assert
      expect(screen.queryByRole("group")).not.toBeInTheDocument();
      expect(removeButton("Extra snack")).toHaveFocus();
      expect(onClose).not.toHaveBeenCalled();
      expect(saved).not.toHaveBeenCalled();
    },
  );

  it("Cancel keeps the extra and its food", async () => {
    // arrange
    const { saved, user } = renderPanel();
    await user.click(removeButton("Extra snack"));

    // act
    await user.click(cancelButton());

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(removeButton("Extra snack")).toHaveFocus();
    expect(saved).not.toHaveBeenCalled();
  });

  it("asks about one extra at a time", async () => {
    // arrange
    const { user } = renderPanel({
      phaseExtras: [
        SNACK_WITH_YOGURT,
        extraOf({ ...EMPTY_LATE_BITE, items: [BANANA] }),
      ],
    });
    await user.click(removeButton("Extra snack"));

    // act
    await user.click(removeButton("Late bite"));

    // assert
    expect(screen.getAllByRole("group")).toEqual([
      removalQuestion("Late bite"),
    ]);
    expect(cancelButton()).toHaveFocus();
  });

  it("returns to Cancel when the same Remove is pressed again", async () => {
    // arrange
    const { user } = renderPanel();
    await user.click(removeButton("Extra snack"));
    await user.tab({ shift: true });
    expect(cancelButton()).not.toHaveFocus();

    // act
    await user.click(removeButton("Extra snack"));

    // assert
    expect(cancelButton()).toHaveFocus();
  });

  it("removes the extra once she confirms and moves on to the next one's name", async () => {
    // arrange
    const { saved, storedExtras, user } = renderPanel({
      phaseExtras: [SNACK_WITH_YOGURT, EMPTY_LATE_BITE, FOLLICULAR_EXTRA],
    });
    await user.click(removeButton("Extra snack"));

    // act
    await user.click(screen.getByRole("button", { name: "Remove extra" }));

    // assert
    expect(namesInOrder()).toEqual(["Late bite"]);
    expect(saved).toHaveBeenCalledOnce();
    expect(storedExtras()).toEqual([EMPTY_LATE_BITE, FOLLICULAR_EXTRA]);
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    await expectStatus("Extra snack removed");
    expect(nameField("Late bite")).toHaveFocus();
  });

  it("moves on to Add extra when the last extra goes", async () => {
    // arrange
    const { saved, user } = renderPanel();
    await user.click(removeButton("Extra snack"));

    // act
    await user.click(screen.getByRole("button", { name: "Remove extra" }));

    // assert
    expect(saved.mock.lastCall?.[0]).toEqual({ meals: MEALS });
    expect(addExtraButton()).toHaveFocus();
  });

  it("removes an extra that holds nothing at once", async () => {
    // arrange
    const { storedExtras, user } = renderPanel({
      phaseExtras: [SNACK_WITH_YOGURT, EMPTY_LATE_BITE],
    });

    // act
    await user.click(removeButton("Late bite"));

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(storedExtras()).toEqual([SNACK_WITH_YOGURT]);
    expect(nameField("Extra snack")).toHaveFocus();
  });
});

describe("closing the panel", () => {
  it("closes from its Close button", async () => {
    // arrange
    const { onClose, user } = renderPanel();

    // act
    await user.click(screen.getByRole("button", { name: "Close" }));

    // assert
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("the panel as a drawer", () => {
  it("opens on its title", () => {
    // arrange, act
    renderPanel({ presentation: "drawer" });

    // assert
    expect(document.activeElement).toHaveTextContent(/^Luteal extras$/);
  });

  it("announces from inside the drawer, which hides the page", async () => {
    // arrange
    const { user } = renderPanel({
      phaseExtras: [EMPTY_LATE_BITE],
      presentation: "drawer",
    });

    // act
    await user.click(removeButton("Late bite"));

    // assert
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getByRole("status"),
      ).toHaveTextContent("Late bite removed"),
    );
  });

  it("Escape takes back a half-typed name before it closes the drawer", async () => {
    // arrange
    const { onClose, saved, user } = renderPanel({ presentation: "drawer" });
    await user.type(nameField("Extra snack"), "s");

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(nameField("Extra snack")).toHaveValue("Extra snack");
    expect(onClose).not.toHaveBeenCalled();

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(onClose).toHaveBeenCalledOnce();
    expect(saved).not.toHaveBeenCalled();
  });

  it("saves a half-typed name when a press beside the drawer closes it", async () => {
    // arrange
    const { onClose, storedExtras, user } = renderPanel({
      presentation: "drawer",
    });
    await user.type(nameField("Extra snack"), "s");
    const backdrop = screen.getByRole("dialog").previousElementSibling;
    if (!backdrop) throw new Error("The drawer has no backdrop");

    // act
    await user.click(backdrop);

    // assert
    expect(onClose).toHaveBeenCalledOnce();
    expect(storedExtras()?.[0].name).toBe("Extra snacks");
  });
});
