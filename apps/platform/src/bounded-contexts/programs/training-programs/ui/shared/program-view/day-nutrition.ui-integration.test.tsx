// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type {
  NutritionItem,
  NutritionMeal,
  VersionNutrition,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { examplePublishedPage } from "~test-support/published-program-page";
import { notesOnlyNutrition } from "~test-support/version-nutrition";
import { stubMatchMedia } from "~test-support/viewport";

import type { RecipeAddress } from "./day-nutrition-card";
import { programReadingOf } from "./program-reading";
import { ProgramViewer } from "./program-viewer";
import type { WeekSelection } from "./week-selection";

const ONE_COLUMN = Object.assign(document.createElement("style"), {
  textContent: ".hidden { display: none }",
});

const WEDNESDAY_16_DECEMBER = "2026-12-16T10:00:00.000Z";
const NOTES = "Eat slowly.";

const WRAP: NutritionItem = {
  id: "item-wrap",
  kind: "recipe",
  name: "Chicken wrap",
  icon: "sandwich",
  minutes: 10,
  calories: 480,
};
const APPLE: NutritionItem = {
  kind: "food",
  name: "Apple",
  icon: "apple",
  grams: 92,
  calories: 48,
};
const LUNCH: NutritionMeal = {
  id: "lunch",
  name: "Lunch",
  time: "12:30",
  calories: 528,
  items: [WRAP, APPLE],
};
const BREAKFAST: NutritionMeal = {
  id: "breakfast",
  name: "Breakfast",
  time: "07:00",
  calories: 1310,
  items: [{ ...WRAP, name: "Overnight oats", minutes: 0, calories: 1310 }],
};

const NOTHING = notesOnlyNutrition("");
const TARGETS: VersionNutrition = {
  ...NOTHING,
  targets: {
    dailyCalories: 2140,
    macroShares: { protein: 30, carbs: 40, fat: 30 },
  },
};
/** Luteal from Tuesday 15 December and ovulatory on the Monday before it. */
const TARGETS_BY_PHASE: VersionNutrition = {
  ...TARGETS,
  phaseCalorieChanges: { ...TARGETS.phaseCalorieChanges, luteal: 200 },
  cycle: { lastPeriodStart: "2026-12-01", cycleLengthDays: 28 },
};

const DINNER: NutritionMeal = {
  id: "dinner",
  name: "Dinner",
  time: "19:30",
  calories: 480,
  items: [WRAP],
};
const EXTRA_SNACK: NutritionMeal = {
  id: "extra-snack",
  name: "Extra snack",
  time: "21:00",
  calories: 48,
  items: [APPLE],
};

function withMealsOn(
  nutrition: VersionNutrition,
  meals: Partial<Record<Weekday, NutritionMeal[]>>,
): VersionNutrition {
  return { ...nutrition, mealWeek: { ...nutrition.mealWeek, ...meals } };
}

function mealNamed(name: string): NutritionMeal {
  return { ...LUNCH, name };
}

type PublishedVersion = {
  publishedAt: string;
  nutrition: VersionNutrition | null;
};

type Opening = Partial<Pick<WeekSelection, "week" | "day" | "view">>;

const DAY_ONE = "2026-12-04T12:00:00.000Z";

function Viewer({
  versions,
  opening,
  recipeAddress,
}: {
  versions: readonly PublishedVersion[];
  opening: Opening;
  recipeAddress?: RecipeAddress;
}) {
  const [choice, setChoice] = useState({
    week: null,
    day: null,
    view: "nutrition" as const,
    ...opening,
  });
  const page = examplePublishedPage({ now: WEDNESDAY_16_DECEMBER });
  const reading = programReadingOf(
    {
      plan: {
        ...page.plan,
        versionNumber: versions.length,
        dayOne: versions[0].publishedAt,
      },
      reading: {
        ...page.reading,
        content: { ...page.reading.content, lifestyleNotes: "Sleep well." },
      },
      versions: versions.map(({ publishedAt }, index) => ({
        number: index + 1,
        publishedAt,
      })),
      nutrition: versions.flatMap(({ nutrition }, index) =>
        nutrition === null ? [] : [{ versionNumber: index + 1, nutrition }],
      ),
    },
    "Europe/Bucharest",
  );

  return (
    <ProgramViewer
      archivedMark="hidden"
      planVoice="client"
      reading={reading}
      recipeAddress={recipeAddress}
      selection={{
        ...choice,
        choose: (change) =>
          setChoice((chosen) => ({ ...chosen, ...change }) as typeof choice),
      }}
      unwrittenDescription={() => "Not written."}
      versions={null}
    />
  );
}

function renderVersions(
  versions: readonly PublishedVersion[],
  opening: Opening = {},
) {
  render(<Viewer opening={opening} versions={versions} />);
}

function renderNutrition(nutrition: VersionNutrition, opening: Opening = {}) {
  renderVersions([{ publishedAt: DAY_ONE, nutrition }], opening);
}

function dayPanel(): HTMLElement {
  return screen.getByRole("tabpanel");
}

function dayCard(name: string): HTMLElement {
  return within(dayPanel()).getByRole("region", { name });
}

function targetFigures(): [string | null, string | null | undefined][] {
  return within(dayPanel())
    .getAllByRole("term")
    .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
}

function mealsShown(): HTMLElement[] {
  const [meals] = within(dayPanel()).getAllByRole("list");

  return [...meals.children] as HTMLElement[];
}

function comesBefore(first: Element, second: Element): boolean {
  return Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

function viewTabs(): HTMLElement[] {
  return within(screen.getByRole("tablist", { name: "View" })).getAllByRole(
    "tab",
  );
}

beforeEach(() => {
  document.head.append(ONE_COLUMN);
  Element.prototype.scrollIntoView = () => {};
  stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
  ONE_COLUMN.remove();
});

describe("the day's targets", () => {
  it("are her calories and macros for her cycle phase that day", () => {
    renderNutrition(TARGETS_BY_PHASE);

    const card = dayCard("Today's targets");
    expect(targetFigures()).toEqual([
      ["kcal", "2,340"],
      ["P", "176g"],
      ["C", "234g"],
      ["F", "78g"],
    ]);
    expect(within(card).getByText("Luteal")).toBeVisible();
  });

  it("follow the phase of another day", () => {
    renderNutrition(TARGETS_BY_PHASE, { day: "mon" });

    const card = dayCard("Monday's targets");
    expect(targetFigures()[0]).toEqual(["kcal", "2,140"]);
    expect(within(card).getByText("Ovulatory")).toBeVisible();
    expect(within(card).queryByText("Luteal")).toBeNull();
  });

  it("name no phase when they do not depend on it", () => {
    renderNutrition(TARGETS);

    expect(targetFigures()[0]).toEqual(["kcal", "2,140"]);
    expect(dayPanel()).not.toHaveTextContent(
      /menstrual|follicular|ovulatory|luteal/i,
    );
  });

  it("stand alone on a day without meals", () => {
    renderNutrition(withMealsOn(TARGETS, { mon: [LUNCH] }));

    expect(dayCard("Today's targets")).toBeVisible();
    expect(within(dayPanel()).queryByRole("list")).toBeNull();
    expect(screen.queryByText(/no meals planned/i)).toBeNull();
  });
});

describe("the day's meals", () => {
  it("come in time order, each with its time, name, calories and food", () => {
    renderNutrition(withMealsOn(TARGETS, { wed: [BREAKFAST, LUNCH] }));

    const [breakfast, lunch, ...others] = mealsShown();
    expect(others).toEqual([]);
    expect(breakfast).toHaveTextContent(
      "07:00Breakfast1,310 kcalOvernight oats",
    );
    expect(breakfast).not.toHaveTextContent("min");
    expect(within(lunch).getByText("12:30")).toBeVisible();
    expect(within(lunch).getByText("Lunch")).toBeVisible();
    expect(within(lunch).getByText("528 kcal")).toBeVisible();
    expect(
      within(lunch)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Chicken wrap10 min", "Apple92 g"]);
  });

  it("include the extra of her cycle phase, like any meal, only in that phase", async () => {
    const user = userEvent.setup();
    renderNutrition(
      withMealsOn(
        {
          ...TARGETS_BY_PHASE,
          phaseExtras: {
            ...TARGETS_BY_PHASE.phaseExtras,
            luteal: [EXTRA_SNACK],
          },
        },
        { mon: [LUNCH, DINNER], wed: [LUNCH, DINNER] },
      ),
    );

    const [, dinner, extra, ...others] = mealsShown();
    expect(others).toEqual([]);
    expect(within(dinner).getByText("Dinner")).toBeVisible();
    expect(within(extra).getByText("21:00")).toBeVisible();
    expect(within(extra).getByText("Extra snack")).toBeVisible();
    expect(within(extra).getByText("48 kcal")).toBeVisible();
    expect(
      within(extra)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Apple92 g"]);

    await user.click(screen.getByRole("tab", { name: /^Monday 14/ }));

    expect(mealsShown()).toHaveLength(2);
    expect(dayPanel()).not.toHaveTextContent("Extra snack");
  });

  it("offer nothing to open, swap or shop for to a reader without recipe addresses, and hide their icons from screen readers", () => {
    renderNutrition(withMealsOn(TARGETS, { wed: [LUNCH] }));

    const card = within(dayCard("Today's targets"));
    expect(card.queryByRole("button")).toBeNull();
    expect(card.queryByRole("link")).toBeNull();
    expect(card.queryByRole("img")).toBeNull();
    expect(screen.queryByText(/shopping list/i)).toBeNull();
  });

  it("lead to each recipe as one whole-row link for a reader who can open recipes", () => {
    render(
      <MemoryRouter>
        <Viewer
          opening={{}}
          recipeAddress={({ placedRecipeId, versionNumber }) =>
            `/recipes/${placedRecipeId}/${versionNumber}`
          }
          versions={[
            {
              publishedAt: DAY_ONE,
              nutrition: withMealsOn(TARGETS, { wed: [BREAKFAST, LUNCH] }),
            },
          ]}
        />
      </MemoryRouter>,
    );

    const card = within(dayCard("Today's targets"));
    const withoutTime = card.getByRole("link", { name: "Overnight oats" });
    const withTime = card.getByRole("link", { name: "Chicken wrap 10 min" });
    expect(card.getAllByRole("link")).toEqual([withoutTime, withTime]);
    expect(withTime).toHaveAttribute("href", "/recipes/item-wrap/1");
    expect(withTime.parentElement).toHaveTextContent(/^Chicken wrap10 min$/);
    expect(card.queryByRole("img")).toBeNull();
  });

  it("leave a recipe of her phase's extra as plain text for a reader who can open recipes", () => {
    render(
      <MemoryRouter>
        <Viewer
          opening={{}}
          recipeAddress={({ placedRecipeId }) => `/recipes/${placedRecipeId}`}
          versions={[
            {
              publishedAt: DAY_ONE,
              nutrition: withMealsOn(
                {
                  ...TARGETS_BY_PHASE,
                  phaseExtras: {
                    ...TARGETS_BY_PHASE.phaseExtras,
                    luteal: [
                      {
                        ...EXTRA_SNACK,
                        items: [{ ...WRAP, id: "item-extra-wrap" }],
                      },
                    ],
                  },
                },
                { wed: [LUNCH] },
              ),
            },
          ]}
        />
      </MemoryRouter>,
    );

    const [lunch, extra] = mealsShown();
    expect(within(lunch).getByRole("link")).toHaveAttribute(
      "href",
      "/recipes/item-wrap",
    );
    expect(extra).toHaveTextContent("Chicken wrap10 min");
    expect(within(extra).queryByRole("link")).toBeNull();
  });

  it("are under their own heading without targets", () => {
    renderNutrition(withMealsOn(NOTHING, { wed: [LUNCH] }));

    expect(dayCard("Today's meals")).toHaveTextContent("Chicken wrap");
    expect(within(dayPanel()).queryByRole("term")).toBeNull();
  });

  it("are said to be missing on a day that has none, without targets", () => {
    renderNutrition(withMealsOn(NOTHING, { wed: [LUNCH] }), { day: "tue" });

    expect(dayCard("Tuesday's meals")).toHaveTextContent(
      "No meals planned for this day.",
    );
  });

  it("belong to the weekday of the date, whatever weekday the plan starts on", () => {
    renderVersions(
      [
        {
          publishedAt: "2026-12-09T12:00:00.000Z",
          nutrition: withMealsOn(NOTHING, {
            mon: [mealNamed("Monday lunch")],
            wed: [mealNamed("Wednesday lunch")],
          }),
        },
      ],
      { week: 2, day: "mon" },
    );

    expect(
      screen.getByRole("tab", { name: /^Monday 21 December/ }),
    ).toHaveAttribute("aria-selected", "true");
    expect(dayCard("Monday's meals")).toHaveTextContent("Monday lunch");
    expect(dayPanel()).not.toHaveTextContent("Wednesday lunch");
  });
});

describe("the version a day is read from", () => {
  const EVERY_DAY = (meal: NutritionMeal) => ({
    tue: [meal],
    wed: [meal],
  });
  const VERSION_TWO = {
    publishedAt: "2026-12-16T09:00:00.000Z",
    nutrition: withMealsOn(
      notesOnlyNutrition("Second notes."),
      EVERY_DAY(mealNamed("Second lunch")),
    ),
  };

  it("is the one in force that day, for the meals and the notes", async () => {
    const user = userEvent.setup();
    renderVersions(
      [
        {
          publishedAt: DAY_ONE,
          nutrition: withMealsOn(
            notesOnlyNutrition("First notes."),
            EVERY_DAY(mealNamed("First lunch")),
          ),
        },
        VERSION_TWO,
      ],
      { day: "tue" },
    );

    expect(dayPanel()).toHaveTextContent("First lunch");
    expect(
      screen.getByRole("region", { name: "Coach's notes" }),
    ).toHaveTextContent("First notes.");

    await user.click(screen.getByRole("tab", { name: /^Wednesday 16/ }));

    expect(dayPanel()).toHaveTextContent("Second lunch");
    expect(dayPanel()).not.toHaveTextContent("First lunch");
    expect(
      screen.getByRole("region", { name: "Coach's notes" }),
    ).toHaveTextContent("Second notes.");
  });

  it("may have had no nutrition", () => {
    renderVersions([{ publishedAt: DAY_ONE, nutrition: null }, VERSION_TWO], {
      day: "tue",
    });

    expect(dayPanel()).toHaveTextContent(
      /^Your plan had no nutrition on this day\.$/,
    );
    expect(within(dayPanel()).queryByRole("heading")).toBeNull();
    expect(screen.queryByText("Coach's notes")).toBeNull();
  });
});

describe("the view tabs", () => {
  it("control a panel named after the chosen view in a week that is not written yet", async () => {
    const user = userEvent.setup();
    renderNutrition(TARGETS, { week: 11 });

    const panel = screen.getByRole("tabpanel", { name: "Nutrition" });
    expect(panel).toHaveTextContent("This block isn't written yet");
    for (const tab of viewTabs()) {
      expect(tab).toHaveAttribute("aria-controls", panel.id);
    }

    await user.click(screen.getByRole("tab", { name: "Training" }));

    expect(screen.getByRole("tabpanel", { name: "Training" })).toBe(panel);
  });

  it("point at no panel while the day has only the coach's notes", async () => {
    const user = userEvent.setup();
    renderNutrition(notesOnlyNutrition(NOTES));

    for (const tab of viewTabs()) {
      expect(tab).not.toHaveAttribute("aria-controls");
    }

    await user.click(screen.getByRole("tab", { name: "Training" }));

    for (const tab of viewTabs()) {
      const controlled = document.getElementById(
        tab.getAttribute("aria-controls") ?? "",
      );
      expect(controlled).toContainElement(dayPanel());
    }
  });
});

describe("the coach's notes", () => {
  it("are read once, after the day and before Lifestyle", () => {
    renderNutrition({ ...TARGETS, notes: NOTES });

    const notes = screen.getByRole("region", { name: "Coach's notes" });
    expect(
      screen.getAllByRole("heading", { name: "Coach's notes" }),
    ).toHaveLength(1);
    expect(notes).toHaveTextContent(NOTES);
    expect(comesBefore(dayPanel(), notes)).toBe(true);
    expect(
      comesBefore(notes, screen.getByRole("button", { name: "Lifestyle" })),
    ).toBe(true);
  });

  it("are only in Nutrition, while Lifestyle is in both views", async () => {
    const user = userEvent.setup();
    renderNutrition({ ...TARGETS, notes: NOTES }, { view: "training" });

    expect(screen.queryByText("Coach's notes")).toBeNull();
    expect(screen.queryByText(NOTES)).toBeNull();
    expect(screen.getByRole("button", { name: "Lifestyle" })).toBeVisible();

    await user.click(screen.getByRole("tab", { name: "Nutrition" }));

    expect(screen.getByRole("region", { name: "Coach's notes" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Lifestyle" })).toBeVisible();
  });

  it("stand alone when they are all the nutrition there is", () => {
    renderNutrition(notesOnlyNutrition(NOTES));

    expect(screen.getByRole("region", { name: "Coach's notes" })).toBeVisible();
    expect(dayPanel()).toBeEmptyDOMElement();
  });

  it("are absent when blank", () => {
    renderNutrition(TARGETS);

    expect(screen.queryByText("Coach's notes")).toBeNull();
  });

  it("put a title of their own one level below the card's", () => {
    renderNutrition(notesOnlyNutrition("**Eating out**\nPick the protein."));

    const notes = within(screen.getByRole("region", { name: "Coach's notes" }));
    expect(
      notes.getByRole("heading", { level: 3, name: "Coach's notes" }),
    ).toBeVisible();
    expect(
      notes.getByRole("heading", { level: 4, name: "Eating out" }),
    ).toBeVisible();
  });

  it("are absent with the day's card in a week that is not written yet", () => {
    renderNutrition(
      withMealsOn({ ...TARGETS, notes: NOTES }, { wed: [LUNCH] }),
      { week: 11 },
    );

    expect(screen.getByText("This block isn't written yet")).toBeVisible();
    expect(screen.queryByRole("heading", { name: /targets|meals/ })).toBeNull();
    expect(screen.queryByText("Coach's notes")).toBeNull();
  });
});
