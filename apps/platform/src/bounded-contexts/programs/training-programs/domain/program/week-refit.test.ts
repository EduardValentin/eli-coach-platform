import { describe, expect, it } from "vitest";

import { NO_CALORIE_CHANGES } from "./cycle-phase-targets";
import {
  DailyTargetsCalculation,
  type DailyTargets,
  type MacroShares,
} from "./daily-targets";
import {
  MealFilling,
  type FilledMeal,
  type MealPlan,
  type MealSlot,
  type PhaseExtra,
  type PlacedAlternative,
  type PlacedFood,
  type PlacedIngredient,
  type PlacedRecipe,
} from "./meal-filling";
import { MealTotals } from "./meal-totals";
import type { Nutrition } from "./program-content";
import { WeekRefit, type CalorieChange } from "./week-refit";

const TO_2124: CalorieChange = { from: 2160, to: 2124 };
const MONDAY_BREAKFAST: MealSlot = { day: "mon", mealId: "breakfast" };
const MONDAY_LUNCH: MealSlot = { day: "mon", mealId: "lunch" };
const MONDAY_DINNER: MealSlot = { day: "mon", mealId: "dinner" };
const OTHER_SHARES: MacroShares = { protein: 40, carbs: 30, fat: 30 };

function rice(id: string, grams: number): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: "food-rice",
    name: "Rice",
    icon: "rice",
    grams,
    per100g: { kcal: 130, protein: 2.7, carb: 28.2, fat: 0.3 },
  };
}

function chicken(changes: Partial<PlacedIngredient> = {}): PlacedIngredient {
  return {
    foodId: "food-chicken",
    name: "Chicken",
    grams: 150,
    method: "grilled",
    per100g: { kcal: 165, protein: 31, carb: 0, fat: 3.6 },
    ...changes,
  };
}

function peppers(grams: number): PlacedIngredient {
  return {
    foodId: "food-peppers",
    name: "Peppers",
    grams,
    method: "raw",
    per100g: { kcal: 130, protein: 1, carb: 6, fat: 0.3 },
  };
}

function salad(): PlacedAlternative {
  return {
    id: "salad",
    kind: "recipe",
    recipeId: "recipe-salad",
    name: "Tuna salad",
    icon: null,
    prepMinutes: 10,
    cookMinutes: 0,
    instructions: "Toss.",
    ingredients: [peppers(120)],
  };
}

function chickenBowl(): PlacedRecipe {
  return {
    id: "bowl",
    kind: "recipe",
    recipeId: "recipe-bowl",
    name: "Chicken bowl",
    icon: null,
    prepMinutes: 10,
    cookMinutes: 20,
    instructions: "Grill the chicken.",
    ingredients: [chicken({ locked: true }), peppers(80)],
    servings: 1.5,
    alternatives: [salad()],
  };
}

function planOf(filledMeals?: FilledMeal[]): MealPlan {
  return {
    meals: [
      { id: "breakfast", name: "Breakfast", time: "08:00" },
      { id: "lunch", name: "Lunch", time: "12:30" },
      { id: "dinner", name: "Dinner", time: "19:30" },
    ],
    ...(filledMeals && { filledMeals }),
  };
}

function extrasOfTwoPhases(): PhaseExtra[] {
  return [
    {
      id: "extra-luteal",
      phase: "luteal",
      name: "Extra snack",
      time: "21:00",
      items: [rice("extra-rice", 200)],
    },
    {
      id: "extra-menstrual",
      phase: "menstrual",
      name: "Late bite",
      time: "22:00",
      items: [{ ...chickenBowl(), id: "extra-bowl" }],
    },
  ];
}

function weekWithMonday(): MealPlan {
  return planOf([
    { ...MONDAY_BREAKFAST, items: [rice("rice", 200)] },
    { ...MONDAY_LUNCH, items: [chickenBowl()] },
  ]);
}

function targetsAt(dailyCalories: number | null): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    weightKg: 70.6,
    heightCm: 180,
    ageYears: 34,
    gender: "female",
    activityLevel: "Active",
  });

  return calculation.withDailyCalories(
    calculation.shown(undefined),
    dailyCalories,
  );
}

function nutritionAt(
  dailyCalories: number | null,
  changes: Partial<Nutrition> = {},
): Nutrition {
  return {
    dailyTargets: targetsAt(dailyCalories),
    mealPlan: weekWithMonday(),
    ...changes,
  };
}

describe("WeekRefit.refitted", () => {
  it("scales a placed food by the new daily calories over the previous ones", () => {
    // act
    const refitted = WeekRefit.refitted(weekWithMonday(), TO_2124);

    // assert
    expect(MealFilling.itemsOf(refitted, MONDAY_BREAKFAST)).toEqual([
      rice("rice", 197),
    ]);
  });

  it("scales every ingredient of a placed recipe, locked or not, and keeps its lock, servings and alternatives", () => {
    // act
    const refitted = WeekRefit.refitted(weekWithMonday(), TO_2124);

    // assert
    expect(MealFilling.itemsOf(refitted, MONDAY_LUNCH)).toEqual([
      {
        ...chickenBowl(),
        ingredients: [chicken({ grams: 148, locked: true }), peppers(79)],
        servings: 1.5,
        alternatives: [salad()],
      },
    ]);
  });

  it("keeps the items of every meal, their order, the filled meals and the list of meals", () => {
    // arrange
    const plan = planOf([
      { ...MONDAY_BREAKFAST, items: [rice("first", 200), chickenBowl()] },
      { day: "sun", mealId: "dinner", items: [rice("last", 90)] },
    ]);

    // act
    const refitted = WeekRefit.refitted(plan, TO_2124);

    // assert
    expect(
      refitted.filledMeals?.map(({ day, mealId, items }) => ({
        day,
        mealId,
        itemIds: items.map((item) => item.id),
      })),
    ).toEqual([
      { day: "mon", mealId: "breakfast", itemIds: ["first", "bowl"] },
      { day: "sun", mealId: "dinner", itemIds: ["last"] },
    ]);
    expect(refitted.meals).toEqual(plan.meals);
  });

  it("leaves an empty meal empty", () => {
    // act
    const refitted = WeekRefit.refitted(weekWithMonday(), TO_2124);

    // assert
    expect(MealFilling.itemsOf(refitted, MONDAY_DINNER)).toEqual([]);
    expect(refitted.filledMeals).toHaveLength(2);
  });

  it("leaves the phase extras as they are, also through the applied refit and its preview", () => {
    // arrange
    const plan = { ...weekWithMonday(), phaseExtras: extrasOfTwoPhases() };

    // act
    const refitted = WeekRefit.refitted(plan, TO_2124);
    const applied = WeekRefit.applied(
      nutritionAt(2124, { mealPlan: plan, refitFromCalories: 2160 }),
    );
    WeekRefit.previewOf(plan, TO_2124);

    // assert
    expect(refitted.phaseExtras).toEqual(extrasOfTwoPhases());
    expect(applied.mealPlan?.phaseExtras).toEqual(extrasOfTwoPhases());
    expect(plan.phaseExtras).toEqual(extrasOfTwoPhases());
  });

  it("returns a plan without filled meals as it is", () => {
    // arrange
    const plan = planOf();

    // act
    const refitted = WeekRefit.refitted(plan, TO_2124);

    // assert
    expect(refitted).toBe(plan);
  });

  it.each([
    { grams: 1, change: { from: 2400, to: 1200 }, held: 1 },
    { grams: 1, change: { from: 2400, to: 600 }, held: 1 },
    { grams: 99_999, change: { from: 1000, to: 2000 }, held: 99_999 },
  ])(
    "holds $grams g at $held g from $change.from to $change.to kcal",
    ({ grams, change, held }) => {
      // arrange
      const plan = planOf([
        { ...MONDAY_BREAKFAST, items: [rice("rice", grams)] },
        {
          ...MONDAY_LUNCH,
          items: [{ ...chickenBowl(), ingredients: [chicken({ grams })] }],
        },
      ]);

      // act
      const refitted = WeekRefit.refitted(plan, change);

      // assert
      expect(MealFilling.itemsOf(refitted, MONDAY_BREAKFAST)).toEqual([
        rice("rice", held),
      ]);
      expect(MealFilling.itemsOf(refitted, MONDAY_LUNCH)).toEqual([
        { ...chickenBowl(), ingredients: [chicken({ grams: held })] },
      ]);
    },
  );

  it("does not change the plan it was given", () => {
    // arrange
    const plan = weekWithMonday();

    // act
    WeekRefit.refitted(plan, TO_2124);

    // assert
    expect(plan).toEqual(weekWithMonday());
  });
});

describe("WeekRefit.previewOf", () => {
  it("gives the seven days from Monday to Sunday, each with the meals in plan order", () => {
    // act
    const days = WeekRefit.previewOf(weekWithMonday(), TO_2124);

    // assert
    expect(days.map(({ day }) => day)).toEqual([
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
      "sun",
    ]);
    for (const { meals } of days) {
      expect(meals.map(({ mealId, name }) => ({ mealId, name }))).toEqual([
        { mealId: "breakfast", name: "Breakfast" },
        { mealId: "lunch", name: "Lunch" },
        { mealId: "dinner", name: "Dinner" },
      ]);
    }
  });

  it("gives each filled meal its calories before and after, and none for an empty meal", () => {
    // act
    const [monday] = WeekRefit.previewOf(weekWithMonday(), TO_2124);

    // assert
    expect(monday?.meals).toEqual([
      {
        mealId: "breakfast",
        name: "Breakfast",
        kcal: { before: 260, after: 256 },
      },
      { mealId: "lunch", name: "Lunch", kcal: { before: 352, after: 347 } },
      { mealId: "dinner", name: "Dinner", kcal: null },
    ]);
  });

  it("gives a day the totals of its portions before and after the refit", () => {
    // arrange
    const plan = weekWithMonday();

    // act
    const [monday] = WeekRefit.previewOf(plan, TO_2124);

    // assert
    expect(monday?.totals).toEqual({
      before: MealTotals.ofDay(plan, "mon"),
      after: MealTotals.ofDay(WeekRefit.refitted(plan, TO_2124), "mon"),
    });
    expect(monday?.totals?.before.kcal).toBe(612);
    expect(monday?.totals?.after.kcal).toBe(603);
  });

  it("gives no totals for a day with no food", () => {
    // act
    const [, tuesday] = WeekRefit.previewOf(weekWithMonday(), TO_2124);

    // assert
    expect(tuesday).toEqual({
      day: "tue",
      meals: [
        { mealId: "breakfast", name: "Breakfast", kcal: null },
        { mealId: "lunch", name: "Lunch", kcal: null },
        { mealId: "dinner", name: "Dinner", kcal: null },
      ],
      totals: null,
    });
  });

  it("gives no totals for any day of a plan without filled meals", () => {
    // act
    const days = WeekRefit.previewOf(planOf(), TO_2124);

    // assert
    expect(days.map(({ totals }) => totals)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("shows the totals of the grams as they are held at the limits", () => {
    // arrange
    const plan = planOf([
      { ...MONDAY_BREAKFAST, items: [rice("rice", 99_999)] },
    ]);

    // act
    const [monday] = WeekRefit.previewOf(plan, { from: 1000, to: 2000 });

    // assert
    expect(monday?.meals[0]?.kcal).toEqual({ before: 129_999, after: 129_999 });
    expect(monday?.totals).toEqual({
      before: MealTotals.ofDay(plan, "mon"),
      after: MealTotals.ofDay(plan, "mon"),
    });
  });
});

describe("WeekRefit.afterTargetsChange", () => {
  it("remembers the daily calories from before the change when the week holds food", () => {
    // arrange
    const before = nutritionAt(2160);
    const after = nutritionAt(2124);

    // act
    const changed = WeekRefit.afterTargetsChange(before, after);

    // assert
    expect(changed).toEqual({ ...after, refitFromCalories: 2160 });
  });

  it("keeps the first remembered calories through a second change", () => {
    // arrange
    const first = WeekRefit.afterTargetsChange(
      nutritionAt(2160),
      nutritionAt(2124),
    );

    // act
    const second = WeekRefit.afterTargetsChange(first, {
      ...first,
      dailyTargets: targetsAt(2000),
    });

    // assert
    expect(second.refitFromCalories).toBe(2160);
    expect(WeekRefit.offerOf(second)).toEqual({ from: 2160, to: 2000 });
  });

  it("forgets the remembered calories when the daily calories come back to them", () => {
    // arrange
    const before = nutritionAt(2124, { refitFromCalories: 2160 });

    // act
    const changed = WeekRefit.afterTargetsChange(before, {
      ...before,
      dailyTargets: targetsAt(2160),
    });

    // assert
    expect(changed).toEqual(nutritionAt(2160));
    expect(changed).not.toHaveProperty("refitFromCalories");
  });

  it("keeps the remembered calories while there are no daily calories, and offers nothing", () => {
    // arrange
    const before = nutritionAt(2124, { refitFromCalories: 2160 });

    // act
    const changed = WeekRefit.afterTargetsChange(before, {
      ...before,
      dailyTargets: targetsAt(null),
    });

    // assert
    expect(changed.refitFromCalories).toBe(2160);
    expect(WeekRefit.offerOf(changed)).toBeNull();
  });

  it("remembers the daily calories that were cleared, so typing others offers the refit", () => {
    // arrange
    const cleared = WeekRefit.afterTargetsChange(
      nutritionAt(2160),
      nutritionAt(null),
    );

    // act
    const typed = WeekRefit.afterTargetsChange(cleared, {
      ...cleared,
      dailyTargets: targetsAt(2124),
    });

    // assert
    expect(cleared.refitFromCalories).toBe(2160);
    expect(WeekRefit.offerOf(typed)).toEqual({ from: 2160, to: 2124 });
  });

  it("remembers nothing when there were no daily calories before", () => {
    // act
    const changed = WeekRefit.afterTargetsChange(
      nutritionAt(null),
      nutritionAt(2124),
    );

    // assert
    expect(changed).toEqual(nutritionAt(2124));
    expect(changed).not.toHaveProperty("refitFromCalories");
  });

  it.each<[string, Nutrition | undefined]>([
    ["no nutrition part", undefined],
    ["no daily targets", { mealPlan: weekWithMonday() }],
  ])("remembers nothing when there was %s before", (_case, before) => {
    // act
    const changed = WeekRefit.afterTargetsChange(before, nutritionAt(2124));

    // assert
    expect(changed).toEqual(nutritionAt(2124));
    expect(changed).not.toHaveProperty("refitFromCalories");
  });

  it.each<[string, Partial<Nutrition>]>([
    ["has no meal plan", { mealPlan: undefined }],
    ["has a meal plan without filled meals", { mealPlan: planOf() }],
    ["has a meal plan whose filled meals are none", { mealPlan: planOf([]) }],
    [
      "holds food only in phase extras",
      { mealPlan: { ...planOf(), phaseExtras: extrasOfTwoPhases() } },
    ],
  ])("remembers nothing when the week %s", (_case, week) => {
    // arrange
    const before = nutritionAt(2160, week);
    const after = nutritionAt(2124, week);

    // act
    const changed = WeekRefit.afterTargetsChange(before, after);

    // assert
    expect(changed).toEqual(after);
    expect(changed).not.toHaveProperty("refitFromCalories");
  });

  it.each<[string, Partial<Nutrition>]>([
    [
      "the calories of a cycle phase",
      {
        cyclePhases: { calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 } },
      },
    ],
    [
      "the macro shares",
      {
        dailyTargets: DailyTargetsCalculation.withMacroShares(
          targetsAt(2160),
          OTHER_SHARES,
        ),
      },
    ],
  ])("remembers nothing when only %s change", (_case, changes) => {
    // arrange
    const before = nutritionAt(2160);
    const after = { ...before, ...changes };

    // act
    const changed = WeekRefit.afterTargetsChange(before, after);

    // assert
    expect(changed).toEqual(after);
    expect(changed).not.toHaveProperty("refitFromCalories");
  });

  it("keeps the remembered calories when the daily calories stay as they are", () => {
    // arrange
    const before = nutritionAt(2124, { refitFromCalories: 2160 });
    const after = {
      ...before,
      dailyTargets: DailyTargetsCalculation.withMacroShares(
        targetsAt(2124),
        OTHER_SHARES,
      ),
    };

    // act
    const changed = WeekRefit.afterTargetsChange(before, after);

    // assert
    expect(changed).toEqual(after);
  });
});

describe("WeekRefit.afterMealPlanChange", () => {
  it.each<[string, MealPlan]>([
    ["has no filled meals", planOf()],
    ["has an emptied meal", planOf([{ ...MONDAY_BREAKFAST, items: [] }])],
  ])("forgets the remembered calories once the week %s", (_case, mealPlan) => {
    // act
    const changed = WeekRefit.afterMealPlanChange(
      nutritionAt(2124, { mealPlan, refitFromCalories: 2160 }),
    );

    // assert
    expect(changed).toEqual(nutritionAt(2124, { mealPlan }));
    expect(changed).not.toHaveProperty("refitFromCalories");
  });

  it("keeps the remembered calories while the week holds food", () => {
    // arrange
    const nutrition = nutritionAt(2124, { refitFromCalories: 2160 });

    // act
    const changed = WeekRefit.afterMealPlanChange(nutrition);

    // assert
    expect(changed).toEqual(nutrition);
  });
});

describe("WeekRefit.offerOf", () => {
  it("gives the remembered calories and the daily calories when they differ", () => {
    // act
    const offer = WeekRefit.offerOf(
      nutritionAt(2124, { refitFromCalories: 2160 }),
    );

    // assert
    expect(offer).toEqual({ from: 2160, to: 2124 });
  });

  it.each<[string, Nutrition | undefined]>([
    ["the draft has no nutrition part", undefined],
    ["nothing is remembered", nutritionAt(2124)],
    [
      "there are no daily calories",
      nutritionAt(null, { refitFromCalories: 2160 }),
    ],
    [
      "there are no daily targets",
      { mealPlan: weekWithMonday(), refitFromCalories: 2160 },
    ],
    [
      "the daily calories are the remembered ones",
      nutritionAt(2160, { refitFromCalories: 2160 }),
    ],
  ])("gives none when %s", (_case, nutrition) => {
    // act
    const offer = WeekRefit.offerOf(nutrition);

    // assert
    expect(offer).toBeNull();
  });
});

describe("WeekRefit.withoutOffer", () => {
  it("forgets the remembered calories and leaves the rest as it was", () => {
    // arrange
    const nutrition = nutritionAt(2124, { refitFromCalories: 2160 });

    // act
    const kept = WeekRefit.withoutOffer(nutrition);

    // assert
    expect(kept).toEqual(nutritionAt(2124));
    expect(kept).not.toHaveProperty("refitFromCalories");
  });
});

describe("WeekRefit.applied", () => {
  const CYCLE_PHASES = {
    calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 },
  };
  const DISMISSED_WEIGHT = {
    weightKg: 68.1,
    recordedAt: "2026-12-27T08:00:00.000Z",
  };

  it("refits the week to the daily calories and forgets the remembered ones", () => {
    // arrange
    const nutrition = nutritionAt(2124, {
      cyclePhases: CYCLE_PHASES,
      dismissedWeight: DISMISSED_WEIGHT,
      refitFromCalories: 2160,
    });

    // act
    const applied = WeekRefit.applied(nutrition);

    // assert
    expect(applied).toEqual({
      dailyTargets: targetsAt(2124),
      mealPlan: WeekRefit.refitted(weekWithMonday(), TO_2124),
      cyclePhases: CYCLE_PHASES,
      dismissedWeight: DISMISSED_WEIGHT,
    });
    expect(applied).not.toHaveProperty("refitFromCalories");
    expect(
      MealFilling.itemsOf(applied.mealPlan ?? planOf(), MONDAY_BREAKFAST),
    ).toEqual([rice("rice", 197)]);
  });

  it.each<[string, Nutrition]>([
    ["nothing is remembered", nutritionAt(2124)],
    [
      "there are no daily calories",
      nutritionAt(null, { refitFromCalories: 2160 }),
    ],
  ])("returns the nutrition as it is when %s", (_case, nutrition) => {
    // act
    const applied = WeekRefit.applied(nutrition);

    // assert
    expect(applied).toBe(nutrition);
  });
});
