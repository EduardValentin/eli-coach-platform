import { describe, expect, it } from "vitest";

import {
  ACTIVITY_FACTORS,
  DailyTargetsCalculation,
  type ActivityLevel,
  type ClientTargetFacts,
  type DailyTargets,
  type MacroShares,
  type OwnFormulaCopy,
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

  it.each<[number, MacroShares, Record<string, number>]>([
    [
      2340,
      { protein: 30, carbs: 40, fat: 30 },
      { protein: 176, carbs: 234, fat: 78 },
    ],
    [
      2140,
      { protein: 30, carbs: 40, fat: 30 },
      { protein: 161, carbs: 214, fat: 71 },
    ],
    [
      2160,
      { protein: 0, carbs: 60, fat: 40 },
      { protein: 0, carbs: 324, fat: 96 },
    ],
  ])(
    "gives the grams of %s kcal at the shares, in whole grams",
    (calories, shares, grams) => {
      // act
      const answer = DailyTargetsCalculation.gramsAt(calories, shares);

      // assert
      expect(answer).toEqual(grams);
    },
  );

  it("gives the same grams for a target's calories as for those calories alone", () => {
    // arrange
    const calculation = calculationFor();
    const targets = calculation.withDailyCalories(
      calculation.shown(undefined),
      2345,
    );

    // act
    const amounts = DailyTargetsCalculation.amountsOf(targets);

    // assert
    const grams = DailyTargetsCalculation.gramsAt(2345, targets.macroShares);
    expect({
      protein: amounts.protein.grams,
      carbs: amounts.carbs.grams,
      fat: amounts.fat.grams,
    }).toEqual(grams);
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

const OWN_FORMULA: OwnFormulaCopy = {
  formulaId: "5f0c7a52-6a3e-4c55-9f0b-0f5f0c1f7a11",
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
};
const BELOW_ZERO_FORMULA: OwnFormulaCopy = { ...OWN_FORMULA, constant: -1770 };
const HIGHER_FORMULA: OwnFormulaCopy = { ...OWN_FORMULA, constant: 50 };

describe("DailyTargetsCalculation.ownRestingRateFor", () => {
  it.each<[string, OwnFormulaCopy, number]>([
    ["a resting rate of 1,500", OWN_FORMULA, 1500],
    ["a figure below zero as it is", BELOW_ZERO_FORMULA, -120],
    [
      "a whole number of kcal",
      { ...OWN_FORMULA, weightMultiplier: 10.01 },
      1501,
    ],
  ])("gives %s", (_case, numbers, kcal) => {
    // arrange
    const calculation = calculationFor();

    // act
    const restingRate = calculation.ownRestingRateFor(
      calculation.shown(undefined),
      numbers,
    );

    // assert
    expect(restingRate).toBe(kcal);
  });

  it.each<[string, Partial<ClientTargetFacts>, OwnFormulaCopy]>([
    ["a weight", { weightKg: null }, OWN_FORMULA],
    ["a height", { heightCm: null }, OWN_FORMULA],
    [
      "a height the formula multiplies by 0",
      { heightCm: null },
      { ...OWN_FORMULA, heightMultiplier: 0 },
    ],
  ])("is not known without %s", (_case, changes, numbers) => {
    // arrange
    const calculation = calculationFor(changes);

    // act
    const restingRate = calculation.ownRestingRateFor(
      calculation.shown(undefined),
      numbers,
    );

    // assert
    expect(restingRate).toBeNull();
  });

  it("uses her latest weight, and the saved facts when her weight has gone missing", () => {
    // arrange
    const stored = calculationFor().shown(undefined);

    // act
    const atNewWeight = calculationFor({ weightKg: 68 }).ownRestingRateFor(
      stored,
      OWN_FORMULA,
    );
    const atSavedWeight = calculationFor({ weightKg: null }).ownRestingRateFor(
      stored,
      OWN_FORMULA,
    );

    // assert
    expect(atNewWeight).toBe(1474);
    expect(atSavedWeight).toBe(1500);
  });
});

describe("DailyTargetsCalculation.withOwnFormula", () => {
  it("keeps a copy of the formula and works out the resting rate and the maintenance from it", () => {
    // arrange
    const calculation = calculationFor();
    const recommended = calculation.shown(undefined);

    // act
    const targets = calculation.withOwnFormula(recommended, HIGHER_FORMULA);

    // assert
    expect(targets).toEqual({
      ...recommended,
      ownFormula: HIGHER_FORMULA,
      restingRateKcal: 1700,
      maintenanceKcal: 2635,
    });
    expect(targets.formulaVersion).toBe("female");
  });

  it("needs no female or male version when the client prefers not to say", () => {
    // arrange
    const calculation = calculationFor({ gender: "prefer_not_to_say" });

    // act
    const targets = calculation.withOwnFormula(
      calculation.shown(undefined),
      OWN_FORMULA,
    );

    // assert
    expect(targets).toMatchObject({
      formulaVersion: null,
      restingRateKcal: 1500,
      maintenanceKcal: 2325,
    });
  });

  it.each<[string, number]>([
    ["below zero", -1770],
    ["of zero", -1650],
  ])(
    "stores no resting rate for a figure %s and keeps typed calories",
    (_case, constant) => {
      // arrange
      const calculation = calculationFor();
      const typed = calculation.withDailyCalories(
        calculation.shown(undefined),
        1900,
      );
      const formula: OwnFormulaCopy = { ...OWN_FORMULA, constant };

      // act
      const targets = calculation.withOwnFormula(typed, formula);

      // assert
      expect(targets).toMatchObject({
        ownFormula: formula,
        restingRateKcal: null,
        maintenanceKcal: null,
        adjustmentPercent: null,
        dailyCalories: 1900,
      });
    },
  );

  it("still works from the copy when the activity and the adjustment change", () => {
    // arrange
    const calculation = calculationFor();
    const chosen = calculation.withOwnFormula(
      calculation.shown(undefined),
      HIGHER_FORMULA,
    );

    // act
    const moved = calculation.withActivity(chosen, "Mostly sitting");
    const adjusted = calculation.withAdjustment(chosen, -10);

    // assert
    expect(moved).toMatchObject({
      ownFormula: HIGHER_FORMULA,
      restingRateKcal: 1700,
      maintenanceKcal: 2040,
    });
    expect(adjusted).toMatchObject({
      ownFormula: HIGHER_FORMULA,
      restingRateKcal: 1700,
      maintenanceKcal: 2635,
      dailyCalories: 2372,
    });
  });

  it("is shown as saved when her weight is new", () => {
    // arrange
    const calculation = calculationFor();
    const stored = calculation.withOwnFormula(
      calculation.shown(undefined),
      HIGHER_FORMULA,
    );

    // act
    const targets = calculationFor({ weightKg: 68 }).shown(stored);

    // assert
    expect(targets).toEqual(stored);
  });

  it("works out the resting rate from the copy once a missing weight is known", () => {
    // arrange
    const withoutWeight = calculationFor({ weightKg: null });
    const stored = withoutWeight.withOwnFormula(
      withoutWeight.shown(undefined),
      HIGHER_FORMULA,
    );

    // act
    const targets = calculationFor().shown(stored);

    // assert
    expect(stored.restingRateKcal).toBeNull();
    expect(targets).toMatchObject({
      ownFormula: HIGHER_FORMULA,
      restingRateKcal: 1700,
    });
  });
});

describe("DailyTargetsCalculation with an own formula that gives a high maintenance", () => {
  const HIGH_FORMULAS: [number, OwnFormulaCopy][] = [
    [
      12406,
      {
        ...OWN_FORMULA,
        weightMultiplier: 100,
        heightMultiplier: 6,
        constant: 0,
      },
    ],
    [
      175259,
      {
        ...OWN_FORMULA,
        weightMultiplier: 10,
        heightMultiplier: 625,
        constant: 0,
      },
    ],
  ];

  it.each(HIGH_FORMULAS)(
    "stays well formed against a maintenance of %d for every whole calorie from 1 to 9,999",
    (maintenanceKcal, formula) => {
      // arrange
      const calculation = calculationFor();
      const chosen = calculation.withOwnFormula(
        calculation.shown(undefined),
        formula,
      );
      const refused: number[] = [];

      // act
      for (let kcal = 1; kcal <= 9999; kcal += 1) {
        const typed = calculation.withDailyCalories(chosen, kcal);

        if (
          typed.dailyCalories !== kcal ||
          !DailyTargetsCalculation.isWellFormed(typed)
        ) {
          refused.push(kcal);
        }
      }

      // assert
      expect(chosen.maintenanceKcal).toBe(maintenanceKcal);
      expect(refused).toEqual([]);
    },
  );

  it.each(HIGH_FORMULAS)(
    "stays well formed when a maintenance of %d replaces the one a target of 10 percent below was set on",
    (_maintenanceKcal, formula) => {
      // arrange
      const calculation = calculationFor();
      const set = calculation.withAdjustment(calculation.shown(undefined), -10);

      // act
      const targets = calculation.withOwnFormula(set, formula);

      // assert
      expect(targets.dailyCalories).toBe(2093);
      expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
    },
  );

  it("still refuses a percentage that the calories do not give", () => {
    // arrange
    const calculation = calculationFor();
    const typed = calculation.withDailyCalories(
      calculation.withOwnFormula(
        calculation.shown(undefined),
        HIGH_FORMULAS[0][1],
      ),
      1003,
    );

    // act
    const wellFormed = DailyTargetsCalculation.isWellFormed({
      ...typed,
      adjustmentPercent: -91.9,
    });

    // assert
    expect(typed.adjustmentPercent).toBe(-91.92);
    expect(wellFormed).toBe(false);
  });
});

describe("DailyTargetsCalculation.withRecommendedFormula", () => {
  it("removes the copy and works out the resting rate from the version chosen before", () => {
    // arrange
    const calculation = calculationFor({ gender: "prefer_not_to_say" });
    const male = calculation.withFormulaVersion(
      calculation.shown(undefined),
      "male",
    );
    const own = calculation.withOwnFormula(male, HIGHER_FORMULA);

    // act
    const targets = calculation.withRecommendedFormula(own);

    // assert
    expect(targets).toStrictEqual(male);
    expect(targets).not.toHaveProperty("ownFormula");
    expect(targets.restingRateKcal).toBe(1666);
  });
});

describe("DailyTargetsCalculation.isWellFormed with an own formula", () => {
  const calculation = calculationFor();
  const unset = calculation.shown(undefined);
  const own = calculation.withOwnFormula(unset, OWN_FORMULA);
  const withoutActivity = calculationFor({ activityLevel: null });
  const ownWithoutActivity = withoutActivity.withOwnFormula(
    withoutActivity.shown(undefined),
    OWN_FORMULA,
  );
  const belowZero = withoutActivity.withOwnFormula(
    withoutActivity.shown(undefined),
    BELOW_ZERO_FORMULA,
  );
  const withoutWeight = calculationFor({ weightKg: null });

  it.each<[string, DailyTargets]>([
    ["a resting rate that follows from the copy", own],
    ["no resting rate for a figure below zero", belowZero],
    [
      "no resting rate without a weight",
      withoutWeight.withOwnFormula(withoutWeight.shown(undefined), OWN_FORMULA),
    ],
  ])("accepts %s", (_case, targets) => {
    // act
    const wellFormed = DailyTargetsCalculation.isWellFormed(targets);

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, DailyTargets]>([
    [
      "a resting rate one off",
      { ...ownWithoutActivity, restingRateKcal: 1501 },
    ],
    ["a resting rate below zero", { ...belowZero, restingRateKcal: -120 }],
    [
      "a resting rate of zero",
      {
        ...belowZero,
        ownFormula: { ...OWN_FORMULA, constant: -1650 },
        restingRateKcal: 0,
      },
    ],
    [
      "no resting rate where the copy gives 1,500",
      { ...ownWithoutActivity, restingRateKcal: null },
    ],
    [
      "a number out of range",
      calculation.withOwnFormula(unset, { ...OWN_FORMULA, constant: 10000.01 }),
    ],
    [
      "a number with three decimals",
      calculation.withOwnFormula(unset, {
        ...OWN_FORMULA,
        heightMultiplier: 6.255,
      }),
    ],
    [
      "an empty name",
      calculation.withOwnFormula(unset, { ...OWN_FORMULA, name: "" }),
    ],
    [
      "a name with spaces around it",
      calculation.withOwnFormula(unset, { ...OWN_FORMULA, name: " Strength " }),
    ],
    [
      "a name of 81 characters",
      calculation.withOwnFormula(unset, {
        ...OWN_FORMULA,
        name: "n".repeat(81),
      }),
    ],
  ])("refuses %s", (_case, targets) => {
    // act
    const wellFormed = DailyTargetsCalculation.isWellFormed(targets);

    // assert
    expect(wellFormed).toBe(false);
  });
});

describe("DailyTargetsCalculation.withWeight", () => {
  function storedAtTenBelow(): DailyTargets {
    const calculation = calculationFor();

    return calculation.withAdjustment(calculation.shown(undefined), -10);
  }

  it("works out the resting rate, the maintenance and the calories again at 68.1 kg and leaves the rest as saved", () => {
    // arrange
    const stored = storedAtTenBelow();

    // act
    const targets = calculationFor({ weightKg: 68.1 }).withWeight(stored, 68.1);

    // assert
    expect(stored).toMatchObject({
      restingRateKcal: 1500,
      maintenanceKcal: 2325,
      dailyCalories: 2093,
    });
    expect(targets).toStrictEqual({
      facts: { weightKg: 68.1, heightCm: 180, ageYears: 34 },
      formulaVersion: "female",
      restingRateKcal: 1475,
      activityLevel: "Active",
      maintenanceKcal: 2286,
      adjustmentPercent: -10,
      dailyCalories: 2057,
      macroShares: { protein: 30, carbs: 40, fat: 30 },
    });
  });

  it("keeps the saved height and age when her profile says 181 cm and 35 years now", () => {
    // arrange
    const stored = storedAtTenBelow();
    const calculation = calculationFor({
      weightKg: 68.1,
      heightCm: 181,
      ageYears: 35,
    });

    // act
    const targets = calculation.withWeight(stored, 68.1);

    // assert
    expect(targets).toMatchObject({
      facts: { weightKg: 68.1, heightCm: 180, ageYears: 34 },
      restingRateKcal: 1475,
      maintenanceKcal: 2286,
      dailyCalories: 2057,
    });
  });

  it("keeps the saved activity and macros when her profile and the starting split say otherwise", () => {
    // arrange
    const calculation = calculationFor();
    const stored = DailyTargetsCalculation.withMacroShares(
      calculation.withActivity(storedAtTenBelow(), "Lightly active"),
      { protein: 35, carbs: 35, fat: 30 },
    );

    // act
    const targets = calculation.withWeight(stored, 68.1);

    // assert
    expect(targets).toMatchObject({
      restingRateKcal: 1475,
      activityLevel: "Lightly active",
      maintenanceKcal: 2028,
      adjustmentPercent: -10,
      dailyCalories: 1825,
      macroShares: { protein: 35, carbs: 35, fat: 30 },
    });
  });

  it("keeps the version she chose for a client who prefers not to say", () => {
    // arrange
    const calculation = calculationFor({ gender: "prefer_not_to_say" });
    const stored = calculation.withFormulaVersion(
      calculation.shown(undefined),
      "male",
    );

    // act
    const targets = calculation.withWeight(stored, 68.1);

    // assert
    expect(targets).toMatchObject({
      formulaVersion: "male",
      restingRateKcal: 1641,
    });
  });

  it("keeps the saved female version when her record says male now", () => {
    // arrange
    const stored = storedAtTenBelow();
    const calculation = calculationFor({ weightKg: 68.1, gender: "male" });

    // act
    const targets = calculation.withWeight(stored, 68.1);

    // assert
    expect(targets).toStrictEqual({
      ...stored,
      facts: { weightKg: 68.1, heightCm: 180, ageYears: 34 },
      formulaVersion: "female",
      restingRateKcal: 1475,
      maintenanceKcal: 2286,
      dailyCalories: 2057,
    });
  });

  it("keeps the version chosen for her when she has since said her gender", () => {
    // arrange
    const undisclosed = calculationFor({ gender: "prefer_not_to_say" });
    const stored = undisclosed.withFormulaVersion(
      undisclosed.shown(undefined),
      "male",
    );

    // act
    const targets = calculationFor({ gender: "female" }).withWeight(
      stored,
      68.1,
    );

    // assert
    expect(targets).toMatchObject({
      formulaVersion: "male",
      restingRateKcal: 1641,
    });
  });

  it("still follows her record on the next ordinary change after the suggestion is taken", () => {
    // arrange
    const calculation = calculationFor({ weightKg: 68.1, gender: "male" });
    const taken = calculation.withWeight(storedAtTenBelow(), 68.1);

    // act
    const targets = calculation.withActivity(taken, "Active");

    // assert
    expect(targets).toMatchObject({
      formulaVersion: "male",
      restingRateKcal: 1641,
    });
  });

  it("keeps the copy of an own formula and works out the resting rate from it", () => {
    // arrange
    const calculation = calculationFor();
    const stored = calculation.withOwnFormula(
      storedAtTenBelow(),
      HIGHER_FORMULA,
    );

    // act
    const targets = calculation.withWeight(stored, 68.1);

    // assert
    expect(targets).toStrictEqual({
      ...stored,
      facts: { weightKg: 68.1, heightCm: 180, ageYears: 34 },
      ownFormula: HIGHER_FORMULA,
      restingRateKcal: 1675,
      maintenanceKcal: 2596,
      dailyCalories: 2336,
    });
  });

  it("keeps the percentage that followed from typed calories and moves the calories", () => {
    // arrange
    const calculation = calculationFor();
    const stored = calculation.withDailyCalories(
      calculation.shown(undefined),
      2163,
    );

    // act
    const targets = calculation.withWeight(stored, 68.1);

    // assert
    expect(targets).toMatchObject({
      maintenanceKcal: 2286,
      adjustmentPercent: -6.97,
      dailyCalories: 2127,
    });
  });

  it.each<[string, () => DailyTargets]>([
    ["a set adjustment", storedAtTenBelow],
    [
      "typed calories",
      () => calculationFor().withDailyCalories(storedAtTenBelow(), 2163),
    ],
    [
      "an own formula",
      () => calculationFor().withOwnFormula(storedAtTenBelow(), HIGHER_FORMULA),
    ],
  ])("gives well formed targets from %s", (_case, stored) => {
    // act
    const targets = calculationFor().withWeight(stored(), 68.1);

    // assert
    expect(DailyTargetsCalculation.isWellFormed(targets)).toBe(true);
  });
});
