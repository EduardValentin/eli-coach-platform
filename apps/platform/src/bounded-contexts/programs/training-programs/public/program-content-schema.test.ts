import { describe, expect, it } from "vitest";

import { programContentSchema } from "./program-content-schema";
import {
  DailyTargetsCalculation,
  NO_CALORIE_CHANGES,
  ProgramSuggestions,
  type CyclePhaseTargets,
  type DailyTargets,
  type MealPlan,
  type OwnFormulaCopy,
  type PlacedAlternative,
  type PlacedFood,
  type PlacedRecipe,
  type ProgramContent,
} from "./program-editing";

function suggestedContent(): ProgramContent {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    level: "beginner",
    trainingDays: 3,
    sessionMinutes: 60,
    language: "en",
    dailySteps: 6000,
    splitShape: "full-body",
  });
}

function targetsAtTenBelow(): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    weightKg: 70.6,
    heightCm: 180,
    ageYears: 34,
    gender: "female",
    activityLevel: "Active",
  });

  return calculation.withAdjustment(calculation.shown(undefined), -10);
}

const OWN_FORMULA: OwnFormulaCopy = {
  formulaId: "5f0c7a52-6a3e-4c55-9f0b-0f5f0c1f7a11",
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6.25,
  ageMultiplier: -4,
  constant: 0,
};

function threeMeals(): MealPlan {
  return {
    meals: [
      { id: "meal-1", name: "Breakfast", time: "08:00" },
      { id: "meal-2", name: "Lunch", time: "12:30" },
      { id: "meal-3", name: "Dinner", time: "19:30" },
    ],
  };
}

const BANANA: PlacedFood = {
  id: "item-1",
  kind: "food",
  foodId: "food-banana",
  name: "Banana",
  icon: "banana",
  grams: 120,
  per100g: { kcal: 89, protein: 1.1, carb: 22.8, fat: 0.3 },
};

const PORRIDGE: PlacedRecipe = {
  id: "item-2",
  kind: "recipe",
  recipeId: "recipe-porridge",
  name: "Porridge",
  icon: null,
  prepMinutes: 5,
  cookMinutes: 10,
  instructions: "Simmer the oats.",
  ingredients: [
    {
      foodId: "food-oats",
      name: "Oats",
      grams: 60,
      method: "boiled",
      per100g: { kcal: 389, protein: 16.9, carb: 66.3, fat: 6.9 },
    },
  ],
};

const PUDDING: PlacedAlternative = {
  ...PORRIDGE,
  id: "alternative-1",
  recipeId: "recipe-pudding",
  name: "Chia pudding",
};

function mondayBreakfastOf(...items: unknown[]) {
  return {
    mealPlan: {
      ...threeMeals(),
      filledMeals: [{ day: "mon", mealId: "meal-1", items }],
    },
  };
}

function lutealExtraWith(changes: Record<string, unknown>) {
  return {
    mealPlan: {
      ...threeMeals(),
      phaseExtras: [
        {
          id: "extra-1",
          phase: "luteal",
          name: "Extra snack",
          time: "21:00",
          items: [BANANA],
          ...changes,
        },
      ],
    },
  };
}

function publishedPhases(): CyclePhaseTargets {
  return {
    calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 },
    correctedCycle: { lastPeriodStart: "2026-12-09", cycleLengthDays: 28 },
    publishedCycle: {
      cycleMode: "general",
      lastPeriodStart: null,
      cycleLengthDays: null,
    },
  };
}

function asStored(content: unknown): unknown {
  return JSON.parse(JSON.stringify(content));
}

describe("programContentSchema", () => {
  it("reads a content saved before daily targets existed as it is, with no nutrition part", () => {
    // arrange
    const content = suggestedContent();

    // act
    const parsed = programContentSchema.parse(asStored(content));

    // assert
    expect(parsed).toStrictEqual(content);
    expect(parsed).not.toHaveProperty("nutrition");
  });

  it.each<[string, DailyTargets]>([
    ["a set target", targetsAtTenBelow()],
    ["an own formula", { ...targetsAtTenBelow(), ownFormula: OWN_FORMULA }],
    [
      "nothing known yet",
      new DailyTargetsCalculation({
        weightKg: null,
        heightCm: null,
        ageYears: 34,
        gender: "prefer_not_to_say",
        activityLevel: null,
      }).shown(undefined),
    ],
  ])(
    "reads back daily targets with %s as they were stored",
    (_case, dailyTargets) => {
      // arrange
      const content: ProgramContent = {
        ...suggestedContent(),
        nutrition: { dailyTargets },
      };

      // act
      const parsed = programContentSchema.parse(asStored(content));

      // assert
      expect(parsed).toStrictEqual(content);
    },
  );

  it.each<[string, ProgramContent["nutrition"]]>([
    ["only the meals of the day", { mealPlan: threeMeals() }],
    [
      "a meal that holds a recipe and a food",
      {
        mealPlan: {
          ...threeMeals(),
          filledMeals: [
            { day: "mon", mealId: "meal-1", items: [PORRIDGE, BANANA] },
          ],
        },
      },
    ],
    [
      "a recipe fitted to the client",
      {
        mealPlan: {
          ...threeMeals(),
          filledMeals: [
            {
              day: "mon",
              mealId: "meal-1",
              items: [
                {
                  ...PORRIDGE,
                  servings: 1.5,
                  ingredients: PORRIDGE.ingredients.map((ingredient) => ({
                    ...ingredient,
                    locked: true,
                  })),
                },
              ],
            },
          ],
        },
      },
    ],
    [
      "a recipe with an alternative",
      {
        mealPlan: {
          ...threeMeals(),
          filledMeals: [
            {
              day: "mon",
              mealId: "meal-1",
              items: [{ ...PORRIDGE, alternatives: [PUDDING] }],
            },
          ],
        },
      },
    ],
    [
      "a filled and an empty phase extra",
      {
        mealPlan: {
          ...threeMeals(),
          phaseExtras: [
            {
              id: "extra-1",
              phase: "luteal",
              name: "Extra snack",
              time: "21:00",
              items: [PORRIDGE, BANANA],
            },
            {
              id: "extra-2",
              phase: "menstrual",
              name: "Extra snack",
              time: "21:00",
              items: [],
            },
          ],
        },
      },
    ],
    ["neither daily targets nor meals yet", {}],
    [
      "calories by cycle phase, a correction and published facts",
      { cyclePhases: publishedPhases() },
    ],
    [
      "only calories by cycle phase",
      { cyclePhases: { calorieChanges: NO_CALORIE_CHANGES } },
    ],
    [
      "daily targets and the meals of the day",
      { dailyTargets: targetsAtTenBelow(), mealPlan: threeMeals() },
    ],
    [
      "daily targets and a dismissed weight",
      {
        dailyTargets: targetsAtTenBelow(),
        dismissedWeight: {
          weightKg: 68.1,
          recordedAt: "2026-12-27T08:00:00.000Z",
        },
      },
    ],
    [
      "daily targets, meals and the calories the week was last fitted to",
      {
        dailyTargets: targetsAtTenBelow(),
        mealPlan: threeMeals(),
        refitFromCalories: 2160,
      },
    ],
    [
      "phase extras beside a dismissed weight and the remembered calories",
      {
        dailyTargets: targetsAtTenBelow(),
        mealPlan: {
          ...threeMeals(),
          phaseExtras: [
            {
              id: "extra-1",
              phase: "luteal",
              name: "Extra snack",
              time: "21:00",
              items: [BANANA],
            },
          ],
        },
        dismissedWeight: {
          weightKg: 68.1,
          recordedAt: "2026-12-27T08:00:00.000Z",
        },
        refitFromCalories: 2160,
      },
    ],
  ])(
    "reads back a nutrition part with %s as it was stored",
    (_case, nutrition) => {
      // arrange
      const content: ProgramContent = { ...suggestedContent(), nutrition };

      // act
      const parsed = programContentSchema.parse(asStored(content));

      // assert
      expect(parsed).toStrictEqual(content);
    },
  );

  it.each<[string, Record<string, unknown>]>([
    [
      "an unknown key among the daily targets",
      { dailyTargets: { ...targetsAtTenBelow(), goalWeightKg: 65 } },
    ],
    [
      "an unknown key among the facts",
      {
        dailyTargets: {
          ...targetsAtTenBelow(),
          facts: { ...targetsAtTenBelow().facts, gender: "female" },
        },
      },
    ],
    [
      "an unknown key beside the daily targets",
      { dailyTargets: targetsAtTenBelow(), shoppingList: [] },
    ],
    [
      "an unknown key beside the daily targets and the meals",
      {
        dailyTargets: targetsAtTenBelow(),
        mealPlan: threeMeals(),
        shoppingList: [],
      },
    ],
    [
      "an unknown key beside the meals",
      { mealPlan: { ...threeMeals(), baseWeek: "week-1" } },
    ],
    [
      "an unknown key in a meal",
      {
        mealPlan: {
          meals: [{ id: "meal-1", name: "Lunch", time: "12:30", foods: [] }],
        },
      },
    ],
    [
      "a filled meal on a day outside the week",
      {
        mealPlan: {
          ...threeMeals(),
          filledMeals: [{ day: "monday", mealId: "meal-1", items: [BANANA] }],
        },
      },
    ],
    [
      "an unknown key in a filled meal",
      {
        mealPlan: {
          ...threeMeals(),
          filledMeals: [
            { day: "mon", mealId: "meal-1", items: [BANANA], note: "" },
          ],
        },
      },
    ],
    ["an unknown key in a phase extra", lutealExtraWith({ note: "" })],
    [
      "a phase extra of a phase outside the cycle",
      lutealExtraWith({ phase: "recovery" }),
    ],
    [
      "a placed item of an unknown kind",
      mondayBreakfastOf({ ...BANANA, kind: "drink" }),
    ],
    [
      "an unknown key in a placed food",
      mondayBreakfastOf({ ...BANANA, allergens: [] }),
    ],
    [
      "an unknown key in a placed recipe",
      mondayBreakfastOf({ ...PORRIDGE, yield: 1 }),
    ],
    [
      "an unknown key in an ingredient",
      mondayBreakfastOf({
        ...PORRIDGE,
        ingredients: [{ ...PORRIDGE.ingredients[0], note: "" }],
      }),
    ],
    [
      "servings that are not a number",
      mondayBreakfastOf({ ...PORRIDGE, servings: "2" }),
    ],
    [
      "a lock that is not a yes or no",
      mondayBreakfastOf({
        ...PORRIDGE,
        ingredients: [{ ...PORRIDGE.ingredients[0], locked: "yes" }],
      }),
    ],
    ...(
      [
        ["servings", { servings: 1 }],
        ["alternatives of its own", { alternatives: [] }],
        [
          "a locked ingredient",
          { ingredients: [{ ...PORRIDGE.ingredients[0], locked: true }] },
        ],
        ["an unknown key", { allergens: [] }],
      ] as const
    ).map(([problem, changes]): [string, Record<string, unknown>] => [
      `an alternative with ${problem}`,
      mondayBreakfastOf({
        ...PORRIDGE,
        alternatives: [{ ...PUDDING, ...changes }],
      }),
    ]),
    [
      "a value per 100 g missing",
      mondayBreakfastOf({
        ...BANANA,
        per100g: { kcal: 89, protein: 1.1, carb: 22.8 },
      }),
    ],
    ["meals that are a list and not a meal plan", { mealPlan: [] }],
    [
      "an activity level outside the four",
      { dailyTargets: { ...targetsAtTenBelow(), activityLevel: "Athlete" } },
    ],
    [
      "a formula version outside the two",
      {
        dailyTargets: {
          ...targetsAtTenBelow(),
          formulaVersion: "prefer_not_to_say",
        },
      },
    ],
    [
      "an unknown key in the own formula",
      {
        dailyTargets: {
          ...targetsAtTenBelow(),
          ownFormula: { ...OWN_FORMULA, bodyFatMultiplier: 1 },
        },
      },
    ],
    [
      "an own formula whose id is not a uuid",
      {
        dailyTargets: {
          ...targetsAtTenBelow(),
          ownFormula: { ...OWN_FORMULA, formulaId: "formula-1" },
        },
      },
    ],
    [
      "an own formula number out of range",
      {
        dailyTargets: {
          ...targetsAtTenBelow(),
          ownFormula: { ...OWN_FORMULA, weightMultiplier: 10000.01 },
        },
      },
    ],
    [
      "a macro missing from the shares",
      {
        dailyTargets: {
          ...targetsAtTenBelow(),
          macroShares: { protein: 50, carbs: 50 },
        },
      },
    ],
    [
      "an unknown key in the dismissed weight",
      {
        dismissedWeight: {
          weightKg: 68.1,
          recordedAt: "2026-12-27T08:00:00.000Z",
          heightCm: 180,
        },
      },
    ],
    [
      "a dismissed weight without its date",
      { dismissedWeight: { weightKg: 68.1 } },
    ],
    [
      "calories the week was last fitted to that are not a number",
      { refitFromCalories: "2160" },
    ],
    [
      "an unknown key in the cycle phases",
      { cyclePhases: { ...publishedPhases(), regularity: "irregular" } },
    ],
    [
      "an unknown cycle phase",
      {
        cyclePhases: {
          calorieChanges: { ...NO_CALORIE_CHANGES, premenstrual: 1 },
        },
      },
    ],
    [
      "an unknown key in the corrected cycle",
      {
        cyclePhases: {
          ...publishedPhases(),
          correctedCycle: {
            ...publishedPhases().correctedCycle,
            regularity: "irregular",
          },
        },
      },
    ],
    [
      "an unknown key in the published cycle",
      {
        cyclePhases: {
          ...publishedPhases(),
          publishedCycle: {
            ...publishedPhases().publishedCycle,
            regularity: "irregular",
          },
        },
      },
    ],
    [
      "a cycle phase missing",
      {
        cyclePhases: {
          calorieChanges: { menstrual: 0, follicular: 0, ovulatory: 0 },
        },
      },
    ],
  ])("refuses a nutrition part with %s", (_problem, nutrition) => {
    // arrange
    const content = { ...suggestedContent(), nutrition };

    // act
    const parsed = programContentSchema.safeParse(asStored(content));

    // assert
    expect(parsed.success).toBe(false);
  });
});
