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
import { createRef, useRef, useState, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  WEEKDAY_LABELS,
  WEEKDAYS,
  type CalorieChange,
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
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

import { EditorAnnouncerProvider } from "./editor-announcer";
import { MealPlanPage } from "./meal-plan-page";
import { dayHeaderOf } from "./meal-week";
import { RefitNotices } from "./nutrition-notices";
import { PlaceHeadingContext } from "./place-heading";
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

describe("the week refit on the Meal plan", () => {
  type User = ReturnType<typeof userEvent.setup>;
  type Standing = {
    offer: CalorieChange | null;
    undo: { to: number } | null;
  };

  const CHANGE: CalorieChange = { from: 2160, to: 2124 };
  const OFFERED: Standing = { offer: CHANGE, undo: null };
  const REFITTED: Standing = { offer: null, undo: { to: 2124 } };
  const MONDAY_BREAKFAST: FilledMeal = {
    day: "mon",
    mealId: "meal-1",
    items: [foodGiving("Oats", { kcal: 400, protein: 12, carb: 60, fat: 8 })],
  };
  const WEEK = weekHolding(MONDAY_BREAKFAST, MONDAY_LUNCH);

  type HeldRefitProps = {
    initial: Standing;
    /** What Undo brings back. */
    offerBefore: CalorieChange | null;
    onRefit: () => void;
    onDismiss: () => void;
    onUndo: () => void;
  };

  function HeldRefit({
    initial,
    offerBefore,
    onRefit,
    onDismiss,
    onUndo,
  }: HeldRefitProps) {
    const [standing, setStanding] = useState(initial);
    const placeHeading = useRef<HTMLHeadingElement>(null);

    return (
      <EditorAnnouncerProvider>
        <PlaceHeadingContext.Provider value={placeHeading}>
          <h1 ref={placeHeading} tabIndex={-1}>
            Nutrition
          </h1>
          <MealPlanPage
            copiedDay={null}
            dailyTargets={{ ...TARGETS, dailyCalories: 2124 }}
            mealPlan={WEEK}
            mealsPanel={CLOSED_PANEL}
            notices={
              (standing.offer || standing.undo) && (
                <RefitNotices
                  {...standing}
                  mealPlan={WEEK}
                  onDismiss={() => {
                    onDismiss();
                    setStanding({ offer: null, undo: standing.undo });
                  }}
                  onRefit={() => {
                    onRefit();
                    setStanding(REFITTED);
                  }}
                  onUndo={() => {
                    onUndo();
                    setStanding({ offer: offerBefore, undo: null });
                  }}
                />
              )
            }
            onCopyDay={() => {}}
            onOpenMeal={() => {}}
            openMeal={null}
            phaseView={viewOf(null, [])}
          />
        </PlaceHeadingContext.Provider>
      </EditorAnnouncerProvider>
    );
  }

  function renderRefit(
    initial: Standing = OFFERED,
    offerBefore: CalorieChange | null = CHANGE,
  ) {
    const onRefit = vi.fn();
    const onDismiss = vi.fn();
    const onUndo = vi.fn();
    render(
      <HeldRefit
        initial={initial}
        offerBefore={offerBefore}
        onDismiss={onDismiss}
        onRefit={onRefit}
        onUndo={onUndo}
      />,
    );

    return { onDismiss, onRefit, onUndo, user: userEvent.setup() };
  }

  function offer(): HTMLElement {
    return screen.getByRole("group", { name: "Daily calories changed" });
  }

  function weekRefitted(): HTMLElement {
    return screen.getByRole("group", { name: "Week refitted" });
  }

  function refitButton(): HTMLElement {
    return screen.getByRole("button", { name: "Refit the week" });
  }

  function undoButton(): HTMLElement {
    return screen.getByRole("button", { name: "Undo" });
  }

  function placeHeading(): HTMLElement {
    return screen.getByRole("heading", { level: 1, name: "Nutrition" });
  }

  async function openDialog(user: User): Promise<HTMLElement> {
    await user.click(refitButton());

    return screen.findByRole("dialog", { name: "Refit the week" });
  }

  async function dialogCloses() {
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  }

  function dayIn(dialog: HTMLElement, day: string): HTMLElement {
    return within(dialog).getByRole("region", { name: day });
  }

  function mealRow(day: HTMLElement, meal: string): HTMLElement {
    return within(day).getByText(meal).parentElement as HTMLElement;
  }

  function tilesUnder(day: HTMLElement, heading: string): (string | null)[] {
    const tiles = within(day).getByRole("heading", { level: 4, name: heading })
      .nextElementSibling as HTMLElement;

    return within(tiles)
      .getAllByRole("definition")
      .map((figure) => figure.textContent);
  }

  async function announces(message: string | RegExp) {
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(message),
    );
  }

  it("stands between the heading and the week, naming both daily calories", () => {
    // arrange, act
    renderRefit();

    // assert
    expect(offer()).toHaveTextContent("Daily calories changed:");
    expect(within(offer()).getByText("2,160 to 2,124 kcal")).toHaveClass(
      "sr-only",
    );
    expect(within(offer()).getByText("2,160 → 2,124 kcal")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(
      within(offer())
        .getAllByRole("button")
        .map(
          (button) => button.getAttribute("aria-label") ?? button.textContent,
        ),
    ).toEqual(["Refit the week", "Dismiss refit"]);
    expect(
      screen
        .getByRole("heading", { level: 2, name: "Meal plan" })
        .compareDocumentPosition(offer()),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(offer().compareDocumentPosition(week())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(week()).not.toContainElement(offer());
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("leaves no room for notices while none stands", () => {
    // arrange, act
    renderPage();

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Meal plan" }).parentElement
        ?.nextElementSibling,
    ).toContainElement(week());
  });

  it("shows every day, Monday to Sunday, with its meals and its totals before and after", async () => {
    // arrange
    const { user } = renderRefit();

    // act
    const dialog = await openDialog(user);

    // assert
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Refit the week" }),
    ).toHaveFocus();
    expect(
      within(dialog)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(WEEKDAYS.map((weekday) => WEEKDAY_LABELS[weekday]));
    expect(within(dialog).getAllByRole("region")).toHaveLength(WEEKDAYS.length);
    const monday = dayIn(dialog, "Monday");
    expect(mealRow(monday, "Breakfast")).toHaveTextContent("400 to 392 kcal");
    expect(
      within(mealRow(monday, "Lunch")).getByText("644 → 631 kcal"),
    ).toHaveAttribute("aria-hidden", "true");
    expect(
      within(mealRow(monday, "Lunch")).getByText("644 to 631 kcal"),
    ).toHaveClass("sr-only");
    expect(mealRow(monday, "Dinner")).toHaveTextContent(/^DinnerEmpty$/);
    expect(tilesUnder(monday, "Before")).toEqual([
      "1,044",
      "64g",
      "124g",
      "28g",
    ]);
    expect(tilesUnder(monday, "After")).toEqual([
      "1,023",
      "63g",
      "122g",
      "28g",
    ]);
  });

  it("says a day with no food is empty, without meals or totals", async () => {
    // arrange
    const { user } = renderRefit();

    // act
    const dialog = await openDialog(user);

    // assert
    const tuesday = dayIn(dialog, "Tuesday");
    expect(tuesday).toHaveTextContent(/^TuesdayEmpty$/);
    expect(within(tuesday).queryByRole("definition")).not.toBeInTheDocument();
    expect(
      within(tuesday).queryByRole("heading", { level: 4 }),
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      way: "Cancel",
      leave: (user: User) =>
        user.click(screen.getByRole("button", { name: "Cancel" })),
    },
    {
      way: "the close button",
      leave: (user: User) =>
        user.click(screen.getByRole("button", { name: "Close" })),
    },
    { way: "Escape", leave: (user: User) => user.keyboard("{Escape}") },
  ])(
    "changes nothing on $way and hands focus back to Refit the week",
    async ({ leave }) => {
      // arrange
      const { onDismiss, onRefit, user } = renderRefit();
      await openDialog(user);

      // act
      await leave(user);

      // assert
      await dialogCloses();
      await waitFor(() => expect(refitButton()).toHaveFocus());
      expect(onRefit).not.toHaveBeenCalled();
      expect(onDismiss).not.toHaveBeenCalled();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
    },
  );

  it("refits all 7 days and hands focus to Undo", async () => {
    // arrange
    const { onRefit, user } = renderRefit();
    await openDialog(user);

    // act
    await user.click(screen.getByRole("button", { name: "Refit all 7 days" }));

    // assert
    await dialogCloses();
    expect(onRefit).toHaveBeenCalledOnce();
    expect(weekRefitted()).toHaveTextContent("Week refitted to 2,124 kcal");
    expect(
      within(weekRefitted())
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Undo"]);
    expect(
      screen.queryByRole("group", { name: "Daily calories changed" }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(undoButton()).toHaveFocus());
    await announces(/^Week refitted to 2,124 kcal$/);
  });

  it("hands focus on from the phone's sheet, left or refitted", async () => {
    // arrange
    stubMatchMedia((query) => matchesNarrowerThan(query, 390));
    const { user } = renderRefit();
    const sheet = await openDialog(user);
    expect(within(sheet).getByTestId("sheet-handle")).toBeInTheDocument();

    // act
    await user.keyboard("{Escape}");

    // assert
    await dialogCloses();
    await waitFor(() => expect(refitButton()).toHaveFocus());

    // act
    await openDialog(user);
    await user.click(screen.getByRole("button", { name: "Refit all 7 days" }));

    // assert
    await dialogCloses();
    await waitFor(() => expect(undoButton()).toHaveFocus());
  });

  it("is undone, and hands focus to the offer that returns", async () => {
    // arrange
    const { onUndo, user } = renderRefit(REFITTED);

    // act
    await user.click(undoButton());

    // assert
    expect(onUndo).toHaveBeenCalledOnce();
    expect(
      screen.queryByRole("group", { name: "Week refitted" }),
    ).not.toBeInTheDocument();
    expect(refitButton()).toHaveFocus();
    await announces(/^Refit undone$/);
  });

  it("hands focus to the place heading when undoing brings back no offer", async () => {
    // arrange
    const { user } = renderRefit(REFITTED, null);

    // act
    await user.click(undoButton());

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(placeHeading()).toHaveFocus();
  });

  it("is dismissed, and hands focus to the place heading", async () => {
    // arrange
    const { onDismiss, onRefit, user } = renderRefit();

    // act
    await user.click(screen.getByRole("button", { name: "Dismiss refit" }));

    // assert
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(onRefit).not.toHaveBeenCalled();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(placeHeading()).toHaveFocus();
    await announces(/^Refit dismissed$/);
  });

  it("stands above a week refitted earlier, which takes the focus when the offer is dismissed", async () => {
    // arrange
    const { user } = renderRefit({
      offer: { from: 2124, to: 2000 },
      undo: { to: 2124 },
    });
    expect(
      screen.getAllByRole("group").map((notice) => notice.textContent),
    ).toEqual([
      expect.stringContaining("2,124 to 2,000 kcal"),
      expect.stringContaining("Week refitted to 2,124 kcal"),
    ]);

    // act
    await user.click(screen.getByRole("button", { name: "Dismiss refit" }));

    // assert
    expect(undoButton()).toHaveFocus();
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
