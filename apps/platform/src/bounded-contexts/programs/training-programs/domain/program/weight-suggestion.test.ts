import { describe, expect, it } from "vitest";

import {
  DailyTargetsCalculation,
  type ClientTargetFacts,
  type DailyTargets,
} from "./daily-targets";
import type { Nutrition } from "./program-content";
import { WeightSuggestion, type NewWeight } from "./weight-suggestion";

const MARA: ClientTargetFacts = {
  weightKg: 70.6,
  heightCm: 180,
  ageYears: 34,
  gender: "female",
  activityLevel: "Active",
};
const RECORDED_AT = "2026-12-27T08:00:00.000Z";
const LATEST = { weightKg: 68.1, weightRecordedAt: RECORDED_AT };
const NEW_WEIGHT: NewWeight = {
  weightKg: 68.1,
  recordedAt: RECORDED_AT,
  usedWeightKg: 70.6,
};

function targetsOf(changes: Partial<ClientTargetFacts> = {}): DailyTargets {
  const calculation = new DailyTargetsCalculation({ ...MARA, ...changes });

  return calculation.withDailyCalories(calculation.shown(undefined), 2093);
}

describe("WeightSuggestion.newWeightOf", () => {
  it("gives the latest weight, its date and the weight the targets use", () => {
    // arrange
    const nutrition: Nutrition = { dailyTargets: targetsOf() };

    // act
    const weight = WeightSuggestion.newWeightOf(nutrition, LATEST);

    // assert
    expect(weight).toEqual({
      weightKg: 68.1,
      recordedAt: "2026-12-27T08:00:00.000Z",
      usedWeightKg: 70.6,
    });
  });

  it.each<[string, Nutrition | undefined, typeof LATEST]>([
    [
      "the latest weight is the one the targets use",
      { dailyTargets: targetsOf() },
      { ...LATEST, weightKg: 70.6 },
    ],
    ["the draft has no nutrition part", undefined, LATEST],
    ["the draft has no daily targets", {}, LATEST],
    [
      "the targets were saved without a weight",
      { dailyTargets: targetsOf({ weightKg: null }) },
      LATEST,
    ],
    [
      "the targets were saved without a height",
      { dailyTargets: targetsOf({ heightCm: null }) },
      LATEST,
    ],
  ])("gives none when %s", (_case, nutrition, latest) => {
    // act
    const weight = WeightSuggestion.newWeightOf(nutrition, latest);

    // assert
    expect(weight).toBeNull();
  });

  it.each([
    ["no weight", { weightKg: null, weightRecordedAt: RECORDED_AT }],
    ["no date of her weight", { weightKg: 68.1, weightRecordedAt: null }],
    ["no measurement entry", { weightKg: null, weightRecordedAt: null }],
  ])("gives none when she has %s", (_case, latest) => {
    // arrange
    const nutrition: Nutrition = { dailyTargets: targetsOf() };

    // act
    const weight = WeightSuggestion.newWeightOf(nutrition, latest);

    // assert
    expect(weight).toBeNull();
  });

  it("gives none when that weight of that date was dismissed", () => {
    // arrange
    const nutrition: Nutrition = {
      dailyTargets: targetsOf(),
      dismissedWeight: { weightKg: 68.1, recordedAt: RECORDED_AT },
    };

    // act
    const weight = WeightSuggestion.newWeightOf(nutrition, LATEST);

    // assert
    expect(weight).toBeNull();
  });

  it.each([
    [
      "the same weight on an earlier date",
      { weightKg: 68.1, recordedAt: "2026-12-14T08:00:00.000Z" },
    ],
    [
      "another weight on the same date",
      { weightKg: 69.4, recordedAt: RECORDED_AT },
    ],
  ])("comes back when the dismissed one was %s", (_case, dismissedWeight) => {
    // arrange
    const nutrition: Nutrition = { dailyTargets: targetsOf(), dismissedWeight };

    // act
    const weight = WeightSuggestion.newWeightOf(nutrition, LATEST);

    // assert
    expect(weight).toEqual(NEW_WEIGHT);
  });
});

describe("WeightSuggestion.dismissed", () => {
  it("keeps the weight and its date beside the rest of the nutrition, and the suggestion stays away", () => {
    // arrange
    const nutrition: Nutrition = {
      dailyTargets: targetsOf(),
      cyclePhases: {
        calorieChanges: {
          menstrual: 0,
          follicular: 0,
          ovulatory: 0,
          luteal: 180,
        },
      },
    };

    // act
    const dismissed = WeightSuggestion.dismissed(nutrition, NEW_WEIGHT);

    // assert
    expect(dismissed).toEqual({
      ...nutrition,
      dismissedWeight: { weightKg: 68.1, recordedAt: RECORDED_AT },
    });
    expect(WeightSuggestion.newWeightOf(dismissed, LATEST)).toBeNull();
  });

  it("replaces the weight dismissed before", () => {
    // arrange
    const nutrition: Nutrition = {
      dailyTargets: targetsOf(),
      dismissedWeight: {
        weightKg: 69.4,
        recordedAt: "2026-12-14T08:00:00.000Z",
      },
    };

    // act
    const dismissed = WeightSuggestion.dismissed(nutrition, NEW_WEIGHT);

    // assert
    expect(dismissed.dismissedWeight).toEqual({
      weightKg: 68.1,
      recordedAt: RECORDED_AT,
    });
  });
});

describe("WeightSuggestion.isWellFormed", () => {
  it("takes a weight above zero with a date", () => {
    // act
    const wellFormed = WeightSuggestion.isWellFormed({
      weightKg: 68.1,
      recordedAt: RECORDED_AT,
    });

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each([
    ["a weight of 0", { weightKg: 0, recordedAt: RECORDED_AT }],
    ["a weight below 0", { weightKg: -68.1, recordedAt: RECORDED_AT }],
    ["a date that is none", { weightKg: 68.1, recordedAt: "yesterday" }],
    ["an empty date", { weightKg: 68.1, recordedAt: "" }],
  ])("refuses %s", (_case, dismissedWeight) => {
    // act
    const wellFormed = WeightSuggestion.isWellFormed(dismissedWeight);

    // assert
    expect(wellFormed).toBe(false);
  });
});
