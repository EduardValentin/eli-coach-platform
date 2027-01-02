// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
} from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  programBuilderPath,
  programDraftSavePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  DailyTargetsCalculation,
  MealFilling,
  MealPlanEditing,
  type DailyTargets,
  type MealPlan,
  type MealSlot,
  type PlacedFood,
  type ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { OpenMealPanel } from "./copy-wording";
import { EditorAnnouncerProvider } from "./editor-announcer";
import {
  useBuilderState,
  type BuilderState,
  type DraftView,
} from "./use-builder-state";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const OPENED_AT = "2026-11-23T09:00:00.000Z";
const SAVED_AT = "2026-11-23T09:01:00.000Z";

const APPLE: PlacedFood = {
  id: "item-apple",
  kind: "food",
  foodId: "apple",
  name: "Apple",
  icon: "fruit",
  grams: 100,
  per100g: { kcal: 48, protein: 0, carb: 12, fat: 0 },
};

const LUNCH = { id: "lunch", name: "Lunch", time: "12:30" };
const DINNER = { id: "dinner", name: "Dinner", time: "19:30" };
const MONDAY_LUNCH: MealSlot = { day: "mon", mealId: LUNCH.id };
const LUNCH_PANEL: OpenMealPanel = { kind: "meal", slot: MONDAY_LUNCH };

function draftView(mealPlan?: MealPlan): DraftView {
  return {
    state: "draft",
    client: {
      clientId: CLIENT_ID,
      firstName: "Jane",
      lastName: "Doe",
      gender: "female",
    },
    coachingEnded: false,
    level: "beginner",
    language: "en",
    versionNumber: 1,
    content: {
      header: { title: "", focus: "", personalNote: "" },
      plan: { blocks: [] },
      nutritionNotes: "",
      lifestyleNotes: "",
      ...(mealPlan && { nutrition: { mealPlan } }),
    },
    guideTexts: {},
    changeNote: "",
    updatedAt: OPENED_AT,
    startingBlockSetup: {
      splitShape: "full-body",
      trainingDays: 3,
      sessionMinutes: 60,
      dailySteps: 6000,
      language: "en",
    },
    libraryExercises: [],
    clientAllergens: { status: "not-asked" },
    foodAllergens: {},
    nutritionLibrary: {
      foods: [],
      recipes: [],
      mealTimeTags: [{ id: "tag-lunch", label: "Lunch" }],
    },
    clientProfile: null,
    nutritionFacts: {
      ageYears: 34,
      weightKg: null,
      weightRecordedAt: null,
      heightCm: null,
      activityLevel: null,
      healthFlags: {
        chronicCondition: false,
        chronicMedication: false,
        pregnant: false,
        postpartum: false,
        breastfeeding: false,
      },
      mealHabits: null,
    },
    ownFormulas: [],
    cycle: {
      cycleMode: null,
      lastPeriodStart: null,
      cycleLengthDays: null,
      today: "2026-11-22",
    },
    libraryEquipment: [],
    now: OPENED_AT,
    publishOpensAt: null,
    dayOne: null,
    publishedPlan: null,
  };
}

const server = setupServer();
const savedNutritions: ProgramContent["nutrition"][] = [];
let storedView = draftView();
let opened: BuilderState | undefined;

function Builder() {
  opened = useBuilderState(useLoaderData<DraftView>());

  return null;
}

function builder(): BuilderState {
  if (!opened) throw new Error("The builder is not open");

  return opened;
}

async function openBuilder(view: DraftView) {
  opened = undefined;
  storedView = view;
  const router = createMemoryRouter(
    [
      {
        Component: Builder,
        loader: () => storedView,
        path: programBuilderPath(CLIENT_ID),
      },
    ],
    { initialEntries: [programBuilderPath(CLIENT_ID)] },
  );
  render(
    <EditorAnnouncerProvider>
      <RouterProvider router={router} />
    </EditorAnnouncerProvider>,
  );
  await waitFor(() => expect(opened).toBeDefined());
}

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

beforeEach(() => {
  savedNutritions.length = 0;
  server.use(
    http.put(`*${programDraftSavePath(CLIENT_ID)}`, async ({ request }) => {
      const body = (await request.json()) as Pick<DraftView, "content">;
      savedNutritions.push(body.content.nutrition);

      return HttpResponse.json({ status: "saved", updatedAt: SAVED_AT });
    }),
  );
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

describe("the builder's meal plan", () => {
  it("hands on what can be placed in a meal", async () => {
    await openBuilder(draftView());

    expect(builder().nutritionLibrary).toEqual(storedView.nutritionLibrary);
  });

  it("stores the suggested meals with the first item placed in them", async () => {
    // arrange
    await openBuilder(draftView());
    const { meals } = builder().mealPlan;
    const slot: MealSlot = { day: "mon", mealId: meals[1].id };

    // act
    act(() =>
      builder().updateMealPlan((plan) =>
        MealFilling.withItem(plan, slot, APPLE),
      ),
    );

    // assert
    await waitFor(
      () =>
        expect(savedNutritions).toEqual([
          {
            mealPlan: { meals, filledMeals: [{ ...slot, items: [APPLE] }] },
          },
        ]),
      { timeout: 3000 },
    );
    expect(meals.map((meal) => meal.name)).toEqual([
      "Breakfast",
      "Lunch",
      "Dinner",
    ]);
  });
});

describe("a new weight", () => {
  it("is dismissed in the draft, with the daily targets as they were", async () => {
    // arrange
    const calculation = new DailyTargetsCalculation({
      ageYears: 34,
      heightCm: 180,
      weightKg: 70.6,
      activityLevel: "Active",
      gender: "female",
    });
    const dailyTargets = calculation.withAdjustment(
      calculation.shown(undefined),
      -10,
    );
    const view = draftView();
    await openBuilder({
      ...view,
      content: { ...view.content, nutrition: { dailyTargets } },
    });

    // act
    act(() =>
      builder().dismissWeight({
        weightKg: 68.1,
        recordedAt: "2026-11-22T08:00:00.000Z",
        usedWeightKg: 70.6,
      }),
    );

    // assert
    await waitFor(
      () =>
        expect(savedNutritions).toEqual([
          {
            dailyTargets,
            dismissedWeight: {
              weightKg: 68.1,
              recordedAt: "2026-11-22T08:00:00.000Z",
            },
          },
        ]),
      { timeout: 3000 },
    );
  });
});

describe("the week refit", () => {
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
  const EMPTY_WEEK: MealPlan = { meals: [LUNCH, DINNER] };
  const WEEK: MealPlan = {
    ...EMPTY_WEEK,
    filledMeals: [{ ...MONDAY_LUNCH, items: [APPLE] }],
  };
  const REFITTED_WEEK: MealPlan = {
    ...EMPTY_WEEK,
    filledMeals: [{ ...MONDAY_LUNCH, items: [{ ...APPLE, grams: 98 }] }],
  };

  function targetsOf(dailyCalories: number): DailyTargets {
    return { ...TARGETS, dailyCalories };
  }

  async function openWith(mealPlan: MealPlan) {
    const view = draftView();
    await openBuilder({
      ...view,
      content: {
        ...view.content,
        nutrition: { dailyTargets: TARGETS, mealPlan },
      },
    });
  }

  function changeDailyCaloriesTo(dailyCalories: number) {
    act(() => builder().updateDailyTargets(() => targetsOf(dailyCalories)));
  }

  function refitTo(dailyCalories: number) {
    changeDailyCaloriesTo(dailyCalories);
    act(() => builder().refitWeek());
  }

  async function lastSaved() {
    await waitFor(() => expect(savedNutritions).toHaveLength(1), {
      timeout: 3000,
    });

    return savedNutritions[0];
  }

  it("is offered once the daily calories change with food in the week", async () => {
    // arrange
    await openWith(WEEK);
    const atFirst = builder().refitOffer;

    // act
    changeDailyCaloriesTo(2124);

    // assert
    expect(atFirst).toBeNull();
    expect(builder().refitOffer).toEqual({ from: 2160, to: 2124 });
    expect(builder().refitUndo).toBeNull();
    expect(await lastSaved()).toStrictEqual({
      dailyTargets: targetsOf(2124),
      mealPlan: WEEK,
      refitFromCalories: 2160,
    });
  });

  it("is not offered for a week that holds no food", async () => {
    // arrange
    await openWith(EMPTY_WEEK);

    // act
    changeDailyCaloriesTo(2124);

    // assert
    expect(builder().refitOffer).toBeNull();
    expect(await lastSaved()).toStrictEqual({
      dailyTargets: targetsOf(2124),
      mealPlan: EMPTY_WEEK,
    });
  });

  it("scales the week's portions and forgets the offer", async () => {
    // arrange
    await openWith(WEEK);
    changeDailyCaloriesTo(2124);

    // act
    act(() => builder().refitWeek());

    // assert
    expect(builder().refitOffer).toBeNull();
    expect(builder().refitUndo).toEqual({ to: 2124 });
    expect(await lastSaved()).toStrictEqual({
      dailyTargets: targetsOf(2124),
      mealPlan: REFITTED_WEEK,
    });
  });

  it("is undone with the week and the offer as they were", async () => {
    // arrange
    await openWith(WEEK);
    refitTo(2124);

    // act
    act(() => builder().undoRefit());

    // assert
    expect(builder().refitUndo).toBeNull();
    expect(builder().refitOffer).toEqual({ from: 2160, to: 2124 });
    expect(await lastSaved()).toStrictEqual({
      dailyTargets: targetsOf(2124),
      mealPlan: WEEK,
      refitFromCalories: 2160,
    });
  });

  it("can still be undone after the targets change again", async () => {
    // arrange
    await openWith(WEEK);
    refitTo(2124);

    // act
    changeDailyCaloriesTo(2000);
    const afterTheChange = {
      offer: builder().refitOffer,
      undo: builder().refitUndo,
    };
    act(() => builder().undoRefit());

    // assert
    expect(afterTheChange).toEqual({
      offer: { from: 2124, to: 2000 },
      undo: { to: 2124 },
    });
    expect(builder().refitOffer).toEqual({ from: 2160, to: 2000 });
    expect(await lastSaved()).toStrictEqual({
      dailyTargets: targetsOf(2000),
      mealPlan: WEEK,
      refitFromCalories: 2160,
    });
  });

  it("cannot be undone once anything else in the meal plan changes", async () => {
    // arrange
    await openWith(WEEK);
    refitTo(2124);
    const withDinner = (plan: MealPlan) =>
      MealFilling.withItem(
        plan,
        { day: "tue", mealId: DINNER.id },
        { ...APPLE, id: "item-other" },
      );

    // act
    act(() => builder().updateMealPlan(withDinner));
    act(() => builder().undoRefit());

    // assert
    expect(builder().refitUndo).toBeNull();
    expect(builder().mealPlan).toEqual(withDinner(REFITTED_WEEK));
  });

  it("cannot be undone once the draft changed elsewhere, even after it is reloaded", async () => {
    // arrange
    await openWith(WEEK);
    refitTo(2124);

    // act
    act(() => builder().saving.markChangedElsewhere());
    const onceChangedElsewhere = builder().refitUndo;
    storedView = { ...draftView(EMPTY_WEEK), updatedAt: SAVED_AT };
    act(() => builder().saving.reload());
    await waitFor(() => expect(builder().mealPlan).toEqual(EMPTY_WEEK));
    act(() => builder().undoRefit());

    // assert
    expect(onceChangedElsewhere).toBeNull();
    expect(builder().refitUndo).toBeNull();
    expect(builder().mealPlan).toEqual(EMPTY_WEEK);
  });

  async function announces(message: RegExp) {
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(message),
    );
  }

  it("is announced when it is offered and when it no longer is, and not before", async () => {
    // arrange
    await openWith(WEEK);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    // act
    changeDailyCaloriesTo(2124);

    // assert
    await announces(/^Refit the week offered$/);

    // act
    changeDailyCaloriesTo(2160);

    // assert
    await announces(/^Refit the week no longer offered$/);
  });

  it("announces nothing when the daily calories change for a week that holds no food", async () => {
    // arrange
    await openWith(EMPTY_WEEK);

    // act
    changeDailyCaloriesTo(2124);
    await lastSaved();

    // assert
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("gives the meal panels the news that a change to the meal plan ends the Undo, for them to say where it is heard", async () => {
    // arrange
    await openWith(WEEK);
    const unchanged = (plan: MealPlan) => ({ ...plan });
    const beforeRefit = builder().mealPlanChangeNewsOf(unchanged);
    refitTo(2124);
    await announces(/^Refit the week offered$/);

    // act
    const whileUndoStands = builder().mealPlanChangeNewsOf(unchanged);
    act(() => builder().updateMealPlan(unchanged));
    await lastSaved();

    // assert
    expect(beforeRefit).toEqual([]);
    expect(whileUndoStands).toEqual(["Refit can no longer be undone"]);
    expect(builder().mealPlanChangeNewsOf(unchanged)).toEqual([]);
    expect(screen.getByRole("status")).toHaveTextContent(
      /^Refit the week offered$/,
    );
  });

  it("is no longer offered once the week is emptied, nor when food is placed again", async () => {
    // arrange
    await openWith(WEEK);
    changeDailyCaloriesTo(2124);
    const withoutApple = (plan: MealPlan) =>
      MealFilling.withoutItem(plan, APPLE.id);
    const withApple = (plan: MealPlan) =>
      MealFilling.withItem(plan, MONDAY_LUNCH, APPLE);

    // act
    const newsOfPlacing = builder().mealPlanChangeNewsOf(withApple);
    const newsOfEmptying = builder().mealPlanChangeNewsOf(withoutApple);
    act(() => builder().updateMealPlan(withoutApple));
    const onceEmptied = builder().refitOffer;
    act(() => builder().updateMealPlan(withApple));

    // assert
    expect(newsOfPlacing).toEqual([]);
    expect(newsOfEmptying).toEqual(["Refit the week no longer offered"]);
    expect(onceEmptied).toBeNull();
    expect(builder().refitOffer).toBeNull();
    expect(await lastSaved()).toStrictEqual({
      dailyTargets: targetsOf(2124),
      mealPlan: WEEK,
    });
  });

  it("is dismissed with the week as it was", async () => {
    // arrange
    await openWith(WEEK);
    changeDailyCaloriesTo(2124);

    // act
    act(() => builder().dismissRefit());

    // assert
    expect(builder().refitOffer).toBeNull();
    expect(builder().refitUndo).toBeNull();
    expect(await lastSaved()).toStrictEqual({
      dailyTargets: targetsOf(2124),
      mealPlan: WEEK,
    });
  });
});

describe("the open meal", () => {
  it("is the meal she opened until she closes it", async () => {
    // arrange
    await openBuilder(draftView({ meals: [LUNCH, DINNER] }));
    const atFirst = builder().mealPanel;

    // act
    act(() => builder().openMealPanel(LUNCH_PANEL));
    const whileOpen = builder().mealPanel;
    act(() => builder().closeMealPanel());

    // assert
    expect(atFirst).toBeNull();
    expect(whileOpen).toBe(LUNCH_PANEL);
    expect(builder().mealPanel).toBeNull();
  });

  it("closes once its meal is removed and stays closed if the meal comes back", async () => {
    // arrange
    const mealPlan: MealPlan = { meals: [LUNCH, DINNER] };
    await openBuilder(draftView(mealPlan));
    act(() => builder().openMealPanel(LUNCH_PANEL));

    // act
    act(() =>
      builder().updateMealPlan((plan) =>
        MealPlanEditing.without(plan, LUNCH.id),
      ),
    );
    const onceRemoved = builder().mealPanel;
    act(() => builder().updateMealPlan(() => mealPlan));

    // assert
    expect(onceRemoved).toBeNull();
    expect(builder().mealPanel).toBeNull();
  });

  it("stays open when another meal is removed", async () => {
    // arrange
    await openBuilder(draftView({ meals: [LUNCH, DINNER] }));
    act(() => builder().openMealPanel(LUNCH_PANEL));

    // act
    act(() =>
      builder().updateMealPlan((plan) =>
        MealPlanEditing.without(plan, DINNER.id),
      ),
    );

    // assert
    expect(builder().mealPanel).toBe(LUNCH_PANEL);
  });

  it("closes when the draft changed elsewhere comes back without its meal", async () => {
    // arrange
    await openBuilder(draftView({ meals: [LUNCH, DINNER] }));
    act(() => builder().openMealPanel(LUNCH_PANEL));
    act(() => builder().saving.markChangedElsewhere());
    storedView = { ...draftView({ meals: [DINNER] }), updatedAt: SAVED_AT };

    // act
    act(() => builder().saving.reload());

    // assert
    await waitFor(() => expect(builder().mealPlan.meals).toEqual([DINNER]));
    expect(builder().mealPanel).toBeNull();
  });
});

describe("the open copy", () => {
  const FILLED: MealPlan = {
    meals: [LUNCH, DINNER],
    filledMeals: [{ ...MONDAY_LUNCH, items: [APPLE] }],
  };
  const MEAL_COPY: OpenMealPanel = {
    kind: "copy",
    source: { kind: "meal", slot: MONDAY_LUNCH },
  };
  const DAY_COPY: OpenMealPanel = {
    kind: "copy",
    source: { kind: "day", day: "mon" },
  };

  it("takes the open meal's place", async () => {
    // arrange
    await openBuilder(draftView(FILLED));
    act(() => builder().openMealPanel(LUNCH_PANEL));

    // act
    act(() => builder().openMealPanel(MEAL_COPY));

    // assert
    expect(builder().mealPanel).toBe(MEAL_COPY);
  });

  it.each([
    { copied: "a meal", panel: MEAL_COPY },
    { copied: "a day", panel: DAY_COPY },
  ])("stays open for $copied that holds food", async ({ panel }) => {
    // arrange
    await openBuilder(draftView(FILLED));

    // act
    act(() => builder().openMealPanel(panel));
    act(() =>
      builder().updateMealPlan((plan) =>
        MealFilling.withItem(
          plan,
          { day: "tue", mealId: DINNER.id },
          {
            ...APPLE,
            id: "item-other",
          },
        ),
      ),
    );

    // assert
    expect(builder().mealPanel).toBe(panel);
  });

  it.each([
    { copied: "a meal", panel: MEAL_COPY },
    { copied: "a day", panel: DAY_COPY },
  ])("closes once $copied holds no food", async ({ panel }) => {
    // arrange
    await openBuilder(draftView(FILLED));
    act(() => builder().openMealPanel(panel));

    // act
    act(() =>
      builder().updateMealPlan((plan) =>
        MealFilling.withoutItem(plan, APPLE.id),
      ),
    );

    // assert
    expect(builder().mealPanel).toBeNull();
  });
});
