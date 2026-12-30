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
