import { describe, expect, it } from "vitest";

import {
  ACTIVITY_FACTORS,
  DailyTargetsCalculation,
  type ActivityLevel,
  type ClientTargetFacts,
  type DailyTargets,
  type MacroShares,
} from "./daily-targets";

const MARA: ClientTargetFacts = {
  weightKg: 70.6,
  heightCm: 180,
  ageYears: 34,
  gender: "female",
  activityLevel: "Active",
};

function calculationFor(
  changes: Partial<ClientTargetFacts> = {},
): DailyTargetsCalculation {
  return new DailyTargetsCalculation({ ...MARA, ...changes });
}

describe("DailyTargetsCalculation resting rate and maintenance", () => {
  it("works out a resting rate of 1,500 and a maintenance of 2,325 for an active woman of 70.6 kg, 180 cm and 34 years", () => {
    // arrange
    const calculation = calculationFor();

    // act
    const targets = calculation.shown(undefined);

    // assert
    expect(targets).toMatchObject({
      facts: { weightKg: 70.6, heightCm: 180, ageYears: 34 },
      formulaVersion: "female",
      restingRateKcal: 1500,
      activityLevel: "Active",
      maintenanceKcal: 2325,
    });
  });

  it.each<[string, Partial<ClientTargetFacts>, number]>([
    ["a man of the same facts", { gender: "male" }, 1666],
    ["a girl of 17", { ageYears: 17 }, 1585],
  ])("works out the resting rate of %s", (_case, changes, restingRateKcal) => {
    // arrange
    const calculation = calculationFor(changes);

    // act
    const targets = calculation.shown(undefined);

    // assert
    expect(targets.restingRateKcal).toBe(restingRateKcal);
  });

  it.each<[ActivityLevel, number, number]>([
    ["Mostly sitting", 1.2, 1800],
    ["Lightly active", 1.375, 2063],
    ["Active", 1.55, 2325],
    ["Very active", 1.725, 2588],
  ])(
    "multiplies a resting rate of 1,500 by the factor of %s",
    (activityLevel, factor, maintenanceKcal) => {
      // arrange
      const calculation = calculationFor();

      // act
      const targets = calculation.withActivity(
        calculation.shown(undefined),
        activityLevel,
      );

      // assert
      expect(ACTIVITY_FACTORS[activityLevel]).toBe(factor);
      expect(targets).toMatchObject({
        restingRateKcal: 1500,
        activityLevel,
        maintenanceKcal,
      });
    },
  );

  it("waits for an activity when her profile has none", () => {
    // arrange
    const calculation = calculationFor({ activityLevel: null });

    // act
    const waiting = calculation.shown(undefined);
    const chosen = calculation.withActivity(waiting, "Lightly active");

    // assert
    expect(waiting).toMatchObject({
      restingRateKcal: 1500,
      activityLevel: null,
      maintenanceKcal: null,
    });
    expect(chosen.maintenanceKcal).toBe(2063);
  });
});

describe("DailyTargetsCalculation before a target is set", () => {
  it("shows the resting rate and the maintenance with no adjustment, no calories and macros of 30, 40 and 30", () => {
    // arrange
    const calculation = calculationFor();

    // act
    const targets = calculation.shown(undefined);

    // assert
    expect(targets).toEqual({
      facts: { weightKg: 70.6, heightCm: 180, ageYears: 34 },
      formulaVersion: "female",
      restingRateKcal: 1500,
      activityLevel: "Active",
      maintenanceKcal: 2325,
      adjustmentPercent: null,
      dailyCalories: null,
      macroShares: { protein: 30, carbs: 40, fat: 30 },
    });
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });
});

describe("DailyTargetsCalculation.withAdjustment", () => {
  it("takes 10 % below a maintenance of 2,325 to 2,093 kcal", () => {
    // arrange
    const calculation = calculationFor();

    // act
    const targets = calculation.withAdjustment(
      calculation.shown(undefined),
      -10,
    );

    // assert
    expect(targets).toMatchObject({
      adjustmentPercent: -10,
      dailyCalories: 2093,
    });
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });

  it.each([0, -0])(
    "gives maintenance for %d %%, stored as 0 and never as -0",
    (percent) => {
      // arrange
      const calculation = calculationFor();

      // act
      const targets = calculation.withAdjustment(
        calculation.shown(undefined),
        percent,
      );

      // assert
      expect(targets.dailyCalories).toBe(2325);
      expect(Object.is(targets.adjustmentPercent, 0)).toBe(true);
      expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
    },
  );

  it("replaces the calories she typed before", () => {
    // arrange
    const calculation = calculationFor();
    const typed = calculation.withDailyCalories(
      calculation.shown(undefined),
      2163,
    );

    // act
    const targets = calculation.withAdjustment(typed, 10);

    // assert
    expect(targets).toMatchObject({
      adjustmentPercent: 10,
      dailyCalories: 2558,
    });
  });

  it("removes the target when the adjustment is cleared", () => {
    // arrange
    const calculation = calculationFor();
    const set = calculation.withAdjustment(calculation.shown(undefined), -10);

    // act
    const targets = calculation.withAdjustment(set, null);

    // assert
    expect(targets).toEqual(calculation.shown(undefined));
  });

  it("keeps the percentage and moves the calories when the activity changes", () => {
    // arrange
    const calculation = calculationFor();
    const set = calculation.withAdjustment(calculation.shown(undefined), -10);

    // act
    const targets = calculation.withActivity(set, "Very active");

    // assert
    expect(targets).toMatchObject({
      maintenanceKcal: 2588,
      adjustmentPercent: -10,
      dailyCalories: 2329,
    });
  });
});

describe("DailyTargetsCalculation.withDailyCalories", () => {
  it("keeps 2,163 kcal as typed and works out 6.97 % below maintenance", () => {
    // arrange
    const calculation = calculationFor();

    // act
    const targets = calculation.withDailyCalories(
      calculation.shown(undefined),
      2163,
    );

    // assert
    expect(targets).toMatchObject({
      adjustmentPercent: -6.97,
      dailyCalories: 2163,
    });
  });

  it.each<[number, Partial<ClientTargetFacts>]>([
    [2325, {}],
    [7663, { weightKg: 415 }],
  ])(
    "works out, against a maintenance of %d, a percentage that gives back every whole calorie from 1 to 9,999",
    (maintenanceKcal, changes) => {
      // arrange
      const calculation = calculationFor(changes);
      const unset = calculation.shown(undefined);
      const misses: number[] = [];

      // act
      for (let kcal = 1; kcal <= 9999; kcal += 1) {
        const typed = calculation.withDailyCalories(unset, kcal);
        const fromItsPercentage = calculation.withAdjustment(
          unset,
          typed.adjustmentPercent,
        );

        if (
          typed.dailyCalories !== kcal ||
          fromItsPercentage.dailyCalories !== kcal ||
          !DailyTargetsCalculation.isWellFormed(typed)
        ) {
          misses.push(kcal);
        }
      }

      // assert
      expect(unset.maintenanceKcal).toBe(maintenanceKcal);
      expect(misses).toEqual([]);
    },
  );

  it("removes the target when the calories are cleared", () => {
    // arrange
    const calculation = calculationFor();
    const typed = calculation.withDailyCalories(
      calculation.shown(undefined),
      2163,
    );

    // act
    const targets = calculation.withDailyCalories(typed, null);

    // assert
    expect(targets).toEqual(calculation.shown(undefined));
  });

  it("keeps the calories and lets the percentage follow when an activity change would take them past 9,999", () => {
    // arrange
    const calculation = calculationFor({ activityLevel: "Mostly sitting" });
    const typed = calculation.withDailyCalories(
      calculation.shown(undefined),
      9000,
    );

    // act
    const targets = calculation.withActivity(typed, "Very active");

    // assert
    expect(typed.adjustmentPercent).toBe(400);
    expect(targets).toMatchObject({
      maintenanceKcal: 2588,
      adjustmentPercent: 247.76,
      dailyCalories: 9000,
    });
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });
});

describe("DailyTargetsCalculation.withFormulaVersion", () => {
  it("waits for her choice when the client prefers not to say, then lets the percentage of typed calories follow", () => {
    // arrange
    const calculation = calculationFor({ gender: "prefer_not_to_say" });
    const waiting = calculation.shown(undefined);
    const typed = calculation.withDailyCalories(waiting, 2000);

    // act
    const targets = calculation.withFormulaVersion(typed, "male");

    // assert
    expect(waiting).toMatchObject({
      formulaVersion: null,
      restingRateKcal: null,
      maintenanceKcal: null,
    });
    expect(typed).toMatchObject({
      adjustmentPercent: null,
      dailyCalories: 2000,
    });
    expect(targets).toMatchObject({
      formulaVersion: "male",
      restingRateKcal: 1666,
      maintenanceKcal: 2582,
      adjustmentPercent: -22.54,
      dailyCalories: 2000,
    });
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });

  it("keeps her choice through a later change", () => {
    // arrange
    const calculation = calculationFor({ gender: "prefer_not_to_say" });
    const chosen = calculation.withFormulaVersion(
      calculation.shown(undefined),
      "male",
    );

    // act
    const targets = calculation.withActivity(chosen, "Mostly sitting");

    // assert
    expect(targets).toMatchObject({
      formulaVersion: "male",
      restingRateKcal: 1666,
    });
  });

  it("follows the gender on her client record when she has said it", () => {
    // arrange
    const calculation = calculationFor({ gender: "female" });

    // act
    const targets = calculation.withFormulaVersion(
      calculation.shown(undefined),
      "male",
    );

    // assert
    expect(targets).toMatchObject({
      formulaVersion: "female",
      restingRateKcal: 1500,
    });
  });
});

describe("DailyTargetsCalculation with a missing fact", () => {
  it.each<[string, Partial<ClientTargetFacts>, string[]]>([
    ["no weight", { weightKg: null }, ["weight"]],
    ["no height", { heightCm: null }, ["height"]],
    ["neither", { weightKg: null, heightCm: null }, ["weight", "height"]],
    ["both", {}, []],
  ])("names what is missing with %s", (_case, changes, missing) => {
    // arrange
    const facts = calculationFor(changes).shown(undefined).facts;

    // act
    const missingFacts = DailyTargetsCalculation.missingFactsOf(facts);

    // assert
    expect(missingFacts).toEqual(missing);
  });

  it("takes typed calories without a weight: no resting rate, no maintenance, no percentage, grams but no grams per kg", () => {
    // arrange
    const calculation = calculationFor({ weightKg: null });

    // act
    const targets = calculation.withDailyCalories(
      calculation.shown(undefined),
      1900,
    );

    // assert
    expect(targets).toMatchObject({
      facts: { weightKg: null, heightCm: 180, ageYears: 34 },
      restingRateKcal: null,
      maintenanceKcal: null,
      adjustmentPercent: null,
      dailyCalories: 1900,
    });
    expect(DailyTargetsCalculation.amountsOf(targets)).toEqual({
      protein: { grams: 143, gramsPerKg: null },
      carbs: { grams: 190, gramsPerKg: null },
      fat: { grams: 63, gramsPerKg: null },
    });
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });

  it("keeps typed calories when an adjustment is set without a weight", () => {
    // arrange
    const calculation = calculationFor({ weightKg: null });
    const typed = calculation.withDailyCalories(
      calculation.shown(undefined),
      1900,
    );

    // act
    const targets = calculation.withAdjustment(typed, -10);

    // assert
    expect(targets).toEqual(typed);
  });

  it("completes a target saved without a weight once she has one: the typed calories stay and the percentage follows", () => {
    // arrange
    const withoutWeight = calculationFor({ weightKg: null });
    const stored = withoutWeight.withDailyCalories(
      withoutWeight.shown(undefined),
      1900,
    );

    // act
    const targets = calculationFor().shown(stored);

    // assert
    expect(targets).toMatchObject({
      facts: { weightKg: 70.6, heightCm: 180, ageYears: 34 },
      restingRateKcal: 1500,
      maintenanceKcal: 2325,
      adjustmentPercent: -18.28,
      dailyCalories: 1900,
    });
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });

  it("shows a target saved without a weight as saved while the weight is still missing", () => {
    // arrange
    const calculation = calculationFor({ weightKg: null });
    const stored = calculation.withDailyCalories(
      calculation.shown(undefined),
      1900,
    );

    // act
    const targets = calculation.shown(stored);

    // assert
    expect(targets).toEqual(stored);
  });
});

describe("DailyTargetsCalculation with facts that changed since the save", () => {
  function storedAtSeventyKilos(): DailyTargets {
    const calculation = calculationFor();

    return calculation.withAdjustment(calculation.shown(undefined), -10);
  }

  it("shows a saved target as saved when her weight is new", () => {
    // arrange
    const stored = storedAtSeventyKilos();

    // act
    const targets = calculationFor({ weightKg: 68 }).shown(stored);

    // assert
    expect(targets).toEqual(stored);
  });

  it("uses her new weight on the next change to the calories", () => {
    // arrange
    const stored = storedAtSeventyKilos();

    // act
    const targets = calculationFor({ weightKg: 68 }).withActivity(
      stored,
      "Lightly active",
    );

    // assert
    expect(targets).toMatchObject({
      facts: { weightKg: 68, heightCm: 180, ageYears: 34 },
      restingRateKcal: 1474,
      maintenanceKcal: 2027,
      adjustmentPercent: -10,
      dailyCalories: 1824,
    });
  });

  it("uses the saved facts on the next change when her weight has gone missing", () => {
    // arrange
    const stored = storedAtSeventyKilos();

    // act
    const targets = calculationFor({
      weightKg: null,
      ageYears: 35,
    }).withActivity(stored, "Lightly active");

    // assert
    expect(targets).toMatchObject({
      facts: { weightKg: 70.6, heightCm: 180, ageYears: 34 },
      restingRateKcal: 1500,
      maintenanceKcal: 2063,
    });
  });
});

describe("DailyTargetsCalculation macros", () => {
  it("gives 2,160 kcal at 30, 40 and 30 as 162 g, 216 g and 72 g, with grams per kg of 70.6 kg", () => {
    // arrange
    const calculation = calculationFor();
    const targets = calculation.withDailyCalories(
      calculation.shown(undefined),
      2160,
    );

    // act
    const amounts = DailyTargetsCalculation.amountsOf(targets);

    // assert
    expect(amounts).toEqual({
      protein: { grams: 162, gramsPerKg: 2.29 },
      carbs: { grams: 216, gramsPerKg: 3.06 },
      fat: { grams: 72, gramsPerKg: 1.02 },
    });
  });

  it("gives no grams without calories", () => {
    // arrange
    const targets = calculationFor().shown(undefined);

    // act
    const amounts = DailyTargetsCalculation.amountsOf(targets);

    // assert
    expect(amounts).toEqual({
      protein: { grams: null, gramsPerKg: null },
      carbs: { grams: null, gramsPerKg: null },
      fat: { grams: null, gramsPerKg: null },
    });
  });

  it("changes only the shares", () => {
    // arrange
    const calculation = calculationFor();
    const stored = calculation.withDailyCalories(
      calculation.shown(undefined),
      2160,
    );
    const shares: MacroShares = { protein: 25, carbs: 45, fat: 30 };

    // act
    const targets = DailyTargetsCalculation.withMacroShares(stored, shares);

    // assert
    expect(targets).toEqual({ ...stored, macroShares: shares });
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });

  it.each<[string, MacroShares, boolean]>([
    [
      "whole shares adding up to 100",
      { protein: 25, carbs: 45, fat: 30 },
      true,
    ],
    ["a share of 0", { protein: 0, carbs: 60, fat: 40 }, true],
    ["shares adding up to 99", { protein: 30, carbs: 40, fat: 29 }, false],
    ["a share of 33.5", { protein: 33.5, carbs: 33.5, fat: 33 }, false],
    ["a negative share", { protein: -10, carbs: 60, fat: 50 }, false],
  ])("reads %s as a macro split or not", (_case, shares, isSplit) => {
    // act
    const answer = DailyTargetsCalculation.isMacroSplit(shares);

    // assert
    expect(answer).toBe(isSplit);
  });
});

describe("DailyTargetsCalculation limits", () => {
  it.each([
    [1, true],
    [9999, true],
    [0, false],
    [10000, false],
    [1.5, false],
  ])("answers for daily calories of %d", (kcal, allowed) => {
    // act
    const answer = DailyTargetsCalculation.allowsDailyCalories(kcal);

    // assert
    expect(answer).toBe(allowed);
  });

  it.each([
    [-10, true],
    [0, true],
    [330.06, true],
    [330.1, false],
    [-99.97, true],
    [-100, false],
  ])(
    "answers for an adjustment of %d %% on a maintenance of 2,325 by the calories it gives",
    (percent, allowed) => {
      // arrange
      const calculation = calculationFor();

      // act
      const answer = calculation.allowsAdjustment(
        calculation.shown(undefined),
        percent,
      );

      // assert
      expect(answer).toBe(allowed);
    },
  );
});

describe("DailyTargetsCalculation.allowsAdjustment", () => {
  it("judges the calories her latest weight gives, not the maintenance saved before it", () => {
    // arrange
    const saved = calculationFor().shown(undefined);
    const calculation = calculationFor({ weightKg: 72 });
    const stored = calculation.shown(
      calculationFor().withAdjustment(saved, 10),
    );

    // act
    const answer = calculation.allowsAdjustment(stored, 330);

    // assert
    expect(stored.maintenanceKcal).toBe(2325);
    expect(answer).toBe(false);
  });

  it("allows none while the maintenance cannot be worked out", () => {
    // arrange
    const calculation = calculationFor({ weightKg: null });
    const typed = calculation.withDailyCalories(
      calculation.shown(undefined),
      1900,
    );

    // act
    const answer = calculation.allowsAdjustment(typed, -10);

    // assert
    expect(answer).toBe(false);
  });
});

describe("DailyTargetsCalculation.isWellFormed", () => {
  const calculation = calculationFor();
  const unset = calculation.shown(undefined);
  const set = calculation.withAdjustment(unset, -10);
  const withoutWeight = calculationFor({ weightKg: null });
  const typedWithoutWeight = withoutWeight.withDailyCalories(
    withoutWeight.shown(undefined),
    1900,
  );

  it.each<[string, DailyTargets]>([
    ["calories one off", { ...set, dailyCalories: 2094 }],
    ["a maintenance one off", { ...unset, maintenanceKcal: 2326 }],
    ["a resting rate one off", { ...unset, restingRateKcal: 1501 }],
    [
      "a resting rate without a weight",
      { ...typedWithoutWeight, restingRateKcal: 1500 },
    ],
    [
      "a percentage without a maintenance",
      { ...typedWithoutWeight, adjustmentPercent: -10 },
    ],
    ["a percentage without calories", { ...set, dailyCalories: null }],
    [
      "calories beside a maintenance without a percentage",
      { ...set, adjustmentPercent: null },
    ],
    ["calories of 0", { ...typedWithoutWeight, dailyCalories: 0 }],
    ["calories of 10,000", { ...typedWithoutWeight, dailyCalories: 10000 }],
    ["calories of 1.5", { ...typedWithoutWeight, dailyCalories: 1.5 }],
    [
      "shares adding up to 99",
      { ...set, macroShares: { protein: 30, carbs: 40, fat: 29 } },
    ],
    [
      "a share of 33.5",
      { ...set, macroShares: { protein: 33.5, carbs: 33.5, fat: 33 } },
    ],
    [
      "a negative share",
      { ...set, macroShares: { protein: -10, carbs: 60, fat: 50 } },
    ],
    ["a weight of 0", calculationFor({ weightKg: 0 }).shown(undefined)],
    ["a height below 0", calculationFor({ heightCm: -1 }).shown(undefined)],
    ["an age below 0", calculationFor({ ageYears: -1 }).shown(undefined)],
    [
      "an age that is not whole",
      calculationFor({ ageYears: 34.5 }).shown(undefined),
    ],
  ])("refuses %s", (_case, targets) => {
    // act
    const wellFormed = DailyTargetsCalculation.isWellFormed(targets);

    // assert
    expect(wellFormed).toBe(false);
  });
});
