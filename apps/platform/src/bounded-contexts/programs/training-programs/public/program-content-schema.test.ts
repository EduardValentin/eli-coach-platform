import { describe, expect, it } from "vitest";

import { programContentSchema } from "./program-content-schema";
import {
  DailyTargetsCalculation,
  ProgramSuggestions,
  type DailyTargets,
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
      { dailyTargets: targetsAtTenBelow(), mealPlan: [] },
    ],
    ["no daily targets", {}],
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
      "a macro missing from the shares",
      {
        dailyTargets: {
          ...targetsAtTenBelow(),
          macroShares: { protein: 50, carbs: 50 },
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
