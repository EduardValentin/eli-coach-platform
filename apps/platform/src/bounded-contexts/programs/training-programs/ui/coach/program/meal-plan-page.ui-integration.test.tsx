// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  WEEKDAY_LABELS,
  WEEKDAYS,
  type DailyTargets,
  type FilledMeal,
  type FoodValuesPer100g,
  type MealPlan,
  type PhaseExtra,
  type PlacedFood,
  type PlacedRecipe,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { stubBrowserApis } from "~test-support/program-session-harness";

import { MealPlanPage } from "./meal-plan-page";
import { dayHeaderOf } from "./meal-week";
import type { PhaseWeek } from "./phase-week";

const THREE_MEALS: MealPlan = {
  meals: [
    { id: "meal-1", name: "Breakfast", time: "08:00" },
    { id: "meal-2", name: "Lunch", time: "12:30" },
    { id: "meal-3", name: "Dinner", time: "19:30" },
  ],
};

const CLOSED_PANEL = {
  open: false,
  onToggle: () => {},
  button: createRef<HTMLButtonElement>(),
};

const TARGETS: DailyTargets = {
  facts: { ageYears: 34, heightCm: 170, weightKg: 70 },
  formulaVersion: null,
  restingRateKcal: null,
  activityLevel: null,
  maintenanceKcal: null,
  adjustmentPercent: null,
  dailyCalories: 2160,
  macroShares: { protein: 30, carbs: 40, fat: 30 },
};

const MENSTRUAL_WEEK: PhaseWeek = {
  phase: "menstrual",
  change: -100,
  targets: { ...TARGETS, dailyCalories: 2060 },
  takesExtras: false,
};

const LUTEAL_WEEK: PhaseWeek = {
  phase: "luteal",
  change: 180,
  targets: { ...TARGETS, dailyCalories: 2340 },
  takesExtras: true,
};

const ON_TARGET = { kcal: 2160, protein: 162, carb: 216, fat: 72 };
const NOTHING = { kcal: 0, protein: 0, carb: 0, fat: 0 };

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
      grams: 100,
      method: "grilled",
      per100g: { kcal: 596, protein: 52, carb: 52, fat: 20 },
    },
  ],
};

function foodGiving(
  name: string,
  given: Partial<FoodValuesPer100g>,
): PlacedFood {
  return {
    id: `item-${name}`,
    kind: "food",
    foodId: name,
    name,
    icon: "fruit",
    grams: 100,
    per100g: { ...NOTHING, ...given },
  };
}

const MONDAY_LUNCH: FilledMeal = {
  day: "mon",
  mealId: "meal-2",
  items: [PILAF, foodGiving("Apple", { kcal: 48, carb: 12 })],
};

function weekHolding(...filledMeals: FilledMeal[]): MealPlan {
  return { ...THREE_MEALS, filledMeals };
}

/** A day whose every meal holds something, giving these totals. */
function finishedDay(day: Weekday, totals: FoodValuesPer100g): FilledMeal[] {
  return THREE_MEALS.meals.map(({ id }, index) => ({
    day,
    mealId: id,
    items: [
      {
        ...foodGiving("Oats", index === 0 ? totals : NOTHING),
        id: `item-${day}-${id}`,
      },
    ],
  }));
}

function viewOf(
  shown: PhaseWeek | null,
  weeks: PhaseWeek[] = [MENSTRUAL_WEEK, LUTEAL_WEEK],
) {
  return { weeks, shown, onShow: vi.fn(), extrasPanel: CLOSED_PANEL };
}

function extraHolding(
  items: PlacedFood[],
  overrides: Partial<PhaseExtra> = {},
): PhaseExtra {
  return {
    id: "extra-1",
    phase: "luteal",
    name: "Extra snack",
    time: "21:00",
    items,
    ...overrides,
  };
}

const YOGURT = foodGiving("Cocoa yogurt", { kcal: 180 });

function renderPage(props: Partial<ComponentProps<typeof MealPlanPage>> = {}) {
  const onOpenMeal = vi.fn();
  const onCopyDay = vi.fn();
  const pageWith = (changed: typeof props) => (
    <MealPlanPage
      copiedDay={null}
      dailyTargets={undefined}
      mealPlan={THREE_MEALS}
      mealsPanel={CLOSED_PANEL}
      onCopyDay={onCopyDay}
      onOpenMeal={onOpenMeal}
      openMeal={null}
      phaseView={viewOf(null, [])}
      {...props}
      {...changed}
    />
  );
  const { rerender } = render(pageWith({}));

  return {
    onCopyDay,
    onOpenMeal,
    show: (changed: typeof props) => rerender(pageWith(changed)),
  };
}

function headerTexts(): (string | null)[] {
  return within(week())
    .getAllByRole("columnheader")
    .map((header) => header.textContent);
}

function rowHeader(day: string): HTMLElement {
  return screen.getByRole("rowheader", { name: day });
}

function rowOf(day: string): HTMLElement {
  return rowHeader(day).closest("tr")!;
}

/** The day's figures, between its meals and its copy cell. */
function totalsOf(day: string): HTMLElement[] {
  return within(rowOf(day))
    .getAllByRole("cell")
    .slice(0, -1)
    .filter((cell) => within(cell).queryByRole("button") === null);
}

function week(): HTMLElement {
  return screen.getByRole("table");
}

function layOutWeek({ card, content }: { card: number; content: number }) {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(card);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(content);
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the week of meals", () => {
  it("heads one column per meal with its name and time, in time order", () => {
    // arrange, act
    renderPage();

    // assert
    const headers = within(week()).getAllByRole("columnheader");
    expect(headers).toHaveLength(9);
    expect(headers[0]).toHaveAccessibleName("Day");
    expect(headers[1]).toHaveAccessibleName("Breakfast 08:00");
    expect(headers[2]).toHaveAccessibleName("Lunch 12:30");
    expect(headers[3]).toHaveAccessibleName("Dinner 19:30");
  });

  it("has a row for each day, Monday to Sunday", () => {
    // arrange, act
    renderPage();

    // assert
    const days = within(week()).getAllByRole("rowheader");
    expect(days).toHaveLength(WEEKDAYS.length);
    WEEKDAYS.forEach((weekday, index) =>
      expect(days[index]).toHaveAccessibleName(WEEKDAY_LABELS[weekday]),
    );
  });

  it("shows what a filled meal holds and opens it", async () => {
    // arrange
    const user = userEvent.setup();
    const { onOpenMeal } = renderPage({ mealPlan: weekHolding(MONDAY_LUNCH) });
    const lunch = screen.getByRole("button", {
      name: "Monday, Lunch: Chicken pilaf, Apple, 644 kcal",
    });
    expect(within(lunch).getByText("Chicken pilaf + Apple")).toBeVisible();
    expect(within(lunch).getByText("644 kcal")).toBeVisible();
    expect(lunch).toHaveTextContent("Chicken pilaf + Apple 644 kcal");

    // act
    await user.click(lunch);

    // assert
    expect(onOpenMeal).toHaveBeenCalledExactlyOnceWith({
      day: "mon",
      mealId: "meal-2",
    });
  });

  it("opens an empty meal", async () => {
    // arrange
    const user = userEvent.setup();
    const { onOpenMeal } = renderPage();

    // act
    await user.click(
      screen.getByRole("button", {
        name: "Sunday, Dinner, empty, add recipe or food",
      }),
    );

    // assert
    expect(onOpenMeal).toHaveBeenCalledExactlyOnceWith({
      day: "sun",
      mealId: "meal-3",
    });
  });

  it("marks only the open meal and brings it into view", () => {
    // arrange
    const { show } = renderPage({ mealPlan: weekHolding(MONDAY_LUNCH) });
    const scrollIntoView = vi.mocked(Element.prototype.scrollIntoView);
    expect(scrollIntoView).not.toHaveBeenCalled();

    // act
    show({ openMeal: { day: "mon", mealId: "meal-2" } });

    // assert
    const lunch = screen.getByRole("button", { name: /^Monday, Lunch/ });
    expect(lunch).toHaveAttribute("aria-current", "true");
    expect(week().querySelectorAll("[aria-current]")).toHaveLength(1);
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      behavior: "instant",
      block: "nearest",
      inline: "nearest",
    });
    expect(scrollIntoView.mock.contexts).toEqual([lunch]);
  });

  it("offers to copy a day that holds food, and no other", async () => {
    // arrange
    const user = userEvent.setup();
    const { onCopyDay } = renderPage({ mealPlan: weekHolding(MONDAY_LUNCH) });
    const copyButtons = screen.getAllByRole("button", { name: /^Copy / });
    expect(copyButtons).toHaveLength(1);
    expect(copyButtons[0]).toHaveAccessibleName("Copy Monday");
    expect(copyButtons[0]).not.toHaveAttribute("aria-current");

    // act
    await user.click(copyButtons[0]);

    // assert
    expect(onCopyDay).toHaveBeenCalledExactlyOnceWith("mon");
  });

  it("marks the day being copied and no meal of it", () => {
    // arrange, act
    renderPage({ copiedDay: "mon", mealPlan: weekHolding(MONDAY_LUNCH) });

    // assert
    const copyMonday = screen.getByRole("button", { name: "Copy Monday" });
    expect(copyMonday).toHaveAttribute("aria-current", "true");
    expect([...week().querySelectorAll("[aria-current]")]).toEqual([
      copyMonday,
    ]);
    expect(rowOf("Monday")).toHaveClass("bg-surface-brand-soft");
    expect(rowHeader("Monday")).toHaveClass("bg-surface-brand-soft");
    expect(rowOf("Tuesday")).not.toHaveClass("bg-surface-brand-soft");
    expect(rowHeader("Tuesday")).not.toHaveClass("bg-surface-brand-soft");
  });

  it("names each cell's day and meal for the focus to return to", () => {
    // arrange, act
    renderPage();

    // assert
    const dinner = screen.getByRole("button", { name: /^Sunday, Dinner/ });
    expect(dinner).toHaveAttribute("data-meal-cell");
    expect(dinner).toHaveAttribute("data-day", "sun");
    expect(dinner).toHaveAttribute("data-meal-id", "meal-3");
  });

  it("heads the totals with the day's targets", () => {
    // arrange, act
    renderPage({ dailyTargets: TARGETS });

    // assert
    expect(headerTexts().slice(4)).toEqual([
      "kcal ±",
      "kcal 2,160",
      "Protein 162g",
      "Carbs 216g",
      "Fat 72g",
      "Copy day",
    ]);
    expect(
      screen.getByRole("columnheader", {
        name: "Calories over or under target",
      }),
    ).toHaveTextContent("kcal ±");
  });

  it.each([
    { name: "no targets", dailyTargets: undefined },
    {
      name: "targets without daily calories",
      dailyTargets: { ...TARGETS, dailyCalories: null },
    },
  ])("shows totals only with $name", ({ dailyTargets }) => {
    // arrange, act
    renderPage({
      dailyTargets,
      mealPlan: weekHolding(...finishedDay("mon", ON_TARGET)),
    });

    // assert
    expect(headerTexts().slice(4)).toEqual([
      "kcal",
      "Protein",
      "Carbs",
      "Fat",
      "Copy day",
    ]);
    expect(totalsOf("Monday").map((cell) => cell.textContent)).toEqual([
      "2,160",
      "162g",
      "216g",
      "72g",
    ]);
  });

  it.each([
    { kcal: 2160, shown: "0", read: "on target" },
    { kcal: 2304, shown: "+144", read: "144 kcal over target" },
    { kcal: 2016, shown: "\u2212144", read: "144 kcal under target" },
  ])("shows a finished day of $kcal kcal as $read", ({ kcal, shown, read }) => {
    // arrange, act
    renderPage({
      dailyTargets: TARGETS,
      mealPlan: weekHolding(...finishedDay("mon", { ...ON_TARGET, kcal })),
    });

    // assert
    const [difference] = totalsOf("Monday");
    expect(within(difference).getByText(shown)).toBeVisible();
    expect(within(difference).getByText(read)).toBeInTheDocument();
  });

  it("shows an unfinished day's difference and totals without marks", () => {
    // arrange
    const [breakfast] = finishedDay("mon", { ...ON_TARGET, fat: 88 });

    // act
    renderPage({
      dailyTargets: TARGETS,
      mealPlan: weekHolding(breakfast, MONDAY_LUNCH),
    });

    // assert
    const [difference, , , , fat] = totalsOf("Monday");
    expect(within(difference).getByText("+644")).toBeVisible();
    expect(fat).toHaveTextContent(/^108g$/);
    expect(week().querySelector("tbody td:not(:has(button)) svg")).toBeNull();
  });

  it("does not call an unfinished day on target when its difference is 0", () => {
    // arrange
    const [breakfast] = finishedDay("mon", ON_TARGET);

    // act
    renderPage({ dailyTargets: TARGETS, mealPlan: weekHolding(breakfast) });

    // assert
    const [difference] = totalsOf("Monday");
    expect(difference).toHaveTextContent(/^0$/);
    expect(difference.querySelector("svg")).toBeNull();
  });

  it("marks a finished day's macros above and below target", () => {
    // arrange, act
    renderPage({
      dailyTargets: TARGETS,
      mealPlan: weekHolding(
        ...finishedDay("mon", { kcal: 2160, protein: 150, carb: 216, fat: 88 }),
      ),
    });

    // assert
    const [, , protein, carbs, fat] = totalsOf("Monday");
    expect(protein).toHaveTextContent(/^150g below target$/);
    expect(carbs).toHaveTextContent(/^216g$/);
    expect(fat).toHaveTextContent(/^88g above target$/);
    expect(protein.querySelector("svg")).toBeInTheDocument();
    expect(carbs.querySelector("svg")).toBeNull();
    expect(fat.querySelector("svg")).toBeInTheDocument();
  });

  it("lets a day's row header take the focus, which tints the whole row and says how far off target the day is", () => {
    // arrange
    renderPage({
      dailyTargets: TARGETS,
      mealPlan: weekHolding(
        ...finishedDay("tue", { ...ON_TARGET, kcal: 2304 }),
      ),
    });
    const tuesday = rowHeader("Tuesday");

    // act
    tuesday.focus();

    // assert
    expect(tuesday).toHaveFocus();
    expect(tuesday).toHaveAccessibleDescription("144 kcal over target");
    expect(rowOf("Tuesday")).toHaveClass(
      "has-[th:focus]:bg-surface-brand-soft",
    );
    expect(tuesday).toHaveClass("focus:bg-surface-brand-soft");
    expect(dayHeaderOf("tue")).toBe(tuesday);
  });

  it("describes no row header while the day has no calories to reach", () => {
    // arrange, act
    renderPage({ mealPlan: weekHolding(...finishedDay("tue", ON_TARGET)) });

    // assert
    expect(rowHeader("Tuesday")).not.toHaveAttribute("aria-describedby");
  });

  it("is walked meal by meal with Tab, day after day", async () => {
    // arrange
    const user = userEvent.setup();
    renderPage({ mealPlan: weekHolding(MONDAY_LUNCH) });
    screen.getByRole("button", { name: "Meals & times" }).focus();
    const walked: string[] = [];

    // act
    for (let step = 0; step < 22; step += 1) {
      await user.tab();
      const { day, mealId, copyDay } = (document.activeElement as HTMLElement)
        .dataset;
      walked.push(copyDay ? `copy ${copyDay}` : `${day} ${mealId}`);
    }

    // assert
    expect(walked).toEqual(
      WEEKDAYS.flatMap((day) => [
        ...THREE_MEALS.meals.map(({ id }) => `${day} ${id}`),
        ...(day === "mon" ? ["copy mon"] : []),
      ]),
    );
  });

  it("is a named place the keyboard can scroll while it is wider than its card", () => {
    // arrange
    layOutWeek({ card: 360, content: 472 });

    // act
    renderPage();

    // assert
    const region = screen.getByRole("region", { name: "Week of meals" });
    expect(region).toContainElement(week());
    expect(region).toHaveAttribute("tabindex", "0");
  });

  it("is no stop for the keyboard while it fits its card", () => {
    // arrange
    layOutWeek({ card: 960, content: 960 });

    // act
    renderPage();

    // assert
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(week().parentElement).not.toHaveAttribute("tabindex");
  });
});

describe("the week of a phase", () => {
  function cellOf(day: string, mealIndex: number): HTMLElement {
    return within(rowOf(day)).getAllByRole("cell")[mealIndex];
  }

  function showLuteal(phaseExtras: PhaseExtra[], ...filled: FilledMeal[]) {
    const extrasPanel = { ...CLOSED_PANEL, onToggle: vi.fn() };
    renderPage({
      dailyTargets: TARGETS,
      mealPlan: { ...weekHolding(...filled), phaseExtras },
      phaseView: { ...viewOf(LUTEAL_WEEK), extrasPanel },
    });

    return extrasPanel;
  }

  it("is not offered when no phase changes the targets", () => {
    // arrange, act
    renderPage({ dailyTargets: TARGETS });

    // assert
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Meals & times" })).toBeVisible();
  });

  it("is chosen from the base week and the phases in cycle order", async () => {
    // arrange
    const user = userEvent.setup();
    const phaseView = viewOf(null);
    renderPage({ dailyTargets: TARGETS, phaseView });
    const selector = screen.getByRole("combobox", { name: "Week shown" });
    expect(selector).toHaveTextContent(/^Base week$/);

    // act
    await user.click(selector);
    const offered = screen
      .getAllByRole("option")
      .map((option) => option.textContent);
    await user.click(screen.getByRole("option", { name: "Luteal +180 kcal" }));

    // assert
    expect(offered).toEqual([
      "Base week",
      "Menstrual \u2212100 kcal",
      "Luteal +180 kcal",
    ]);
    expect(phaseView.onShow).toHaveBeenCalledExactlyOnceWith("luteal");
  });

  it("gives way to the base week", async () => {
    // arrange
    const user = userEvent.setup();
    const phaseView = viewOf(LUTEAL_WEEK);
    renderPage({ dailyTargets: TARGETS, phaseView });
    const selector = screen.getByRole("combobox", { name: "Week shown" });
    expect(selector).toHaveTextContent("Luteal +180 kcal");

    // act
    await user.click(selector);
    await user.click(screen.getByRole("option", { name: "Base week" }));

    // assert
    expect(phaseView.onShow).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("heads the totals with the phase's targets, without a copy column", () => {
    // arrange, act
    showLuteal([]);

    // assert
    expect(headerTexts().slice(4)).toEqual([
      "kcal \u00b1",
      "kcal 2,340",
      "Protein 176g",
      "Carbs 234g",
      "Fat 78g",
    ]);
  });

  it("shows the base meals as text that cannot be changed", () => {
    // arrange, act
    showLuteal([], MONDAY_LUNCH);

    // assert
    expect(within(week()).queryByRole("button")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Meals & times" }),
    ).not.toBeInTheDocument();
    expect(cellOf("Monday", 1)).toHaveTextContent(
      /^Chicken pilaf \+ Apple 644 kcal$/,
    );
    expect(within(cellOf("Monday", 0)).getByText("Empty")).toBeInTheDocument();
  });

  it("lists an extra on every day, under the latest meal before it", () => {
    // arrange, act
    showLuteal([
      extraHolding([YOGURT, { ...foodGiving("Honey", {}), id: "item-honey" }]),
    ]);

    // assert
    for (const weekday of WEEKDAYS) {
      const day = WEEKDAY_LABELS[weekday];
      const line = within(rowOf(day)).getByRole("listitem");
      expect(cellOf(day, 2)).toContainElement(line);
      expect(line).toHaveTextContent(
        "Extra snack, 21:00: + Cocoa yogurt + Honey",
      );
    }
  });

  it.each([
    { time: "07:00", place: "before every meal", mealIndex: 0 },
    { time: "12:15", place: "between two meals", mealIndex: 0 },
    { time: "12:30", place: "at a meal's own time", mealIndex: 1 },
  ])("lists an extra $place in its column", ({ time, mealIndex }) => {
    // arrange, act
    showLuteal([extraHolding([YOGURT], { time })]);

    // assert
    expect(cellOf("Monday", mealIndex)).toContainElement(
      within(rowOf("Monday")).getByRole("listitem"),
    );
  });

  it("lists the extras under one meal in time order", () => {
    // arrange, act
    showLuteal([
      extraHolding([YOGURT], { time: "22:00" }),
      extraHolding([{ ...foodGiving("Apple", {}), id: "item-apple-2" }], {
        id: "extra-2",
        time: "20:30",
      }),
    ]);

    // assert
    const lines = within(cellOf("Monday", 2)).getAllByRole("listitem");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent("Apple");
    expect(lines[1]).toHaveTextContent("Cocoa yogurt");
  });

  it("lists neither an extra without items nor another phase's", () => {
    // arrange, act
    showLuteal([
      extraHolding([]),
      extraHolding([YOGURT], { id: "extra-2", phase: "ovulatory" }),
    ]);

    // assert
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("counts the extra in the day's total and its difference", () => {
    // arrange, act
    showLuteal([extraHolding([YOGURT])], ...finishedDay("mon", ON_TARGET));

    // assert
    const [difference, total] = within(rowOf("Monday"))
      .getAllByRole("cell")
      .slice(3);
    expect(difference).toHaveTextContent(/^0 on target$/);
    expect(total).toHaveTextContent(/^2,340$/);
  });

  it("offers the phase's extras in place of the meals", async () => {
    // arrange
    const user = userEvent.setup();
    const extrasPanel = showLuteal([]);
    const extras = screen.getByRole("button", { name: "Luteal extras" });
    expect(extras).toHaveAttribute("aria-expanded", "false");

    // act
    await user.click(extras);

    // assert
    expect(extrasPanel.onToggle).toHaveBeenCalledOnce();
  });

  it("says why a phase below the base week has no extras", () => {
    // arrange, act
    renderPage({
      dailyTargets: TARGETS,
      mealPlan: {
        ...weekHolding(...finishedDay("mon", ON_TARGET)),
        phaseExtras: [extraHolding([YOGURT], { phase: "menstrual" })],
      },
      phaseView: viewOf(MENSTRUAL_WEEK),
    });

    // assert
    expect(
      screen.getByText(
        "Menstrual is 100 kcal below the base week, so it has no extras.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    const [difference, total] = within(rowOf("Monday"))
      .getAllByRole("cell")
      .slice(3);
    expect(difference).toHaveTextContent("100 kcal over target");
    expect(total).toHaveTextContent(/^2,160$/);
  });

  it("leaves the base week open to changes while phases are offered", async () => {
    // arrange
    const user = userEvent.setup();
    const { onOpenMeal } = renderPage({
      dailyTargets: TARGETS,
      mealPlan: { ...THREE_MEALS, phaseExtras: [extraHolding([YOGURT])] },
      phaseView: viewOf(null),
    });

    // act
    await user.click(screen.getByRole("button", { name: /^Monday, Lunch/ }));

    // assert
    expect(onOpenMeal).toHaveBeenCalledExactlyOnceWith({
      day: "mon",
      mealId: "meal-2",
    });
    expect(screen.getByRole("button", { name: "Meals & times" })).toBeVisible();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});
