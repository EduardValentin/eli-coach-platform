import { describe, expect, it } from "vitest";

import {
  NO_CALORIE_CHANGES,
  type PhaseCalorieChanges,
} from "./cycle-phase-targets";
import {
  DailyTargetsCalculation,
  type ClientTargetFacts,
  type DailyTargets,
} from "./daily-targets";
import {
  TargetWarnings,
  type HealthFlags,
  type TargetWarning,
} from "./target-warnings";

const NO_FLAGS: HealthFlags = {
  chronicCondition: false,
  chronicMedication: false,
  pregnant: false,
  postpartum: false,
  breastfeeding: false,
};

const RESTING_AT_1585: ClientTargetFacts = {
  weightKg: 79.1,
  heightCm: 180,
  ageYears: 34,
  gender: "female",
  activityLevel: "Active",
};

function targetsAt(
  dailyCalories: number | null,
  client: ClientTargetFacts = RESTING_AT_1585,
): DailyTargets {
  const calculation = new DailyTargetsCalculation(client);

  return calculation.withDailyCalories(
    calculation.shown(undefined),
    dailyCalories,
  );
}

describe("TargetWarnings.of", () => {
  it.each<[keyof HealthFlags, TargetWarning["code"]]>([
    ["chronicCondition", "chronic-condition"],
    ["chronicMedication", "chronic-medication"],
    ["pregnant", "pregnant"],
    ["postpartum", "postpartum"],
    ["breastfeeding", "breastfeeding"],
  ])("warns of %s alone as %s", (flag, code) => {
    // arrange
    const client = {
      healthFlags: { ...NO_FLAGS, [flag]: true },
      ageYears: 34,
    };

    // act
    const warnings = TargetWarnings.of(client, targetsAt(null), null);

    // assert
    expect(warnings).toEqual([{ code }]);
  });

  it.each<[number, TargetWarning[]]>([
    [17, [{ code: "under-18" }]],
    [18, []],
  ])("answers for a client of %d by her age today", (ageYears, expected) => {
    // arrange
    const client = { healthFlags: NO_FLAGS, ageYears };

    // act
    const warnings = TargetWarnings.of(client, targetsAt(null), null);

    // assert
    expect(warnings).toEqual(expected);
  });

  it("names how far 1,440 kcal are below a resting rate of 1,585", () => {
    // arrange
    const client = { healthFlags: NO_FLAGS, ageYears: 34 };
    const targets = targetsAt(1440);

    // act
    const warnings = TargetWarnings.of(client, targets, null);

    // assert
    expect(targets.restingRateKcal).toBe(1585);
    expect(warnings).toEqual([{ code: "below-resting-rate", kcal: 145 }]);
  });

  it.each<[string, DailyTargets]>([
    ["calories equal to the resting rate", targetsAt(1585)],
    ["no calories", targetsAt(null)],
    [
      "no resting rate",
      targetsAt(1440, { ...RESTING_AT_1585, weightKg: null }),
    ],
  ])("has nothing to say about the resting rate with %s", (_case, targets) => {
    // arrange
    const client = { healthFlags: NO_FLAGS, ageYears: 34 };

    // act
    const warnings = TargetWarnings.of(client, targets, null);

    // assert
    expect(warnings).toEqual([]);
  });

  it("lists all seven in their order", () => {
    // arrange
    const client = {
      healthFlags: {
        chronicCondition: true,
        chronicMedication: true,
        pregnant: true,
        postpartum: true,
        breastfeeding: true,
      },
      ageYears: 17,
    };

    // act
    const warnings = TargetWarnings.of(client, targetsAt(1440), null);

    // assert
    expect(warnings).toEqual([
      { code: "chronic-condition" },
      { code: "chronic-medication" },
      { code: "pregnant" },
      { code: "postpartum" },
      { code: "breastfeeding" },
      { code: "under-18" },
      { code: "below-resting-rate", kcal: 145 },
    ]);
  });
});

describe("TargetWarnings.of calories by phase", () => {
  const RESTING_AT_1500: ClientTargetFacts = {
    ...RESTING_AT_1585,
    weightKg: 70.6,
  };
  const CLIENT = { healthFlags: NO_FLAGS, ageYears: 34 };
  const TWO_BELOW: PhaseCalorieChanges = {
    ...NO_CALORIE_CHANGES,
    luteal: -200,
    menstrual: -150,
  };

  it.each<[string, number | null, PhaseCalorieChanges | null, TargetWarning[]]>(
    [
      [
        "names the phases below it in cycle order",
        1600,
        TWO_BELOW,
        [
          {
            code: "phases-below-resting-rate",
            phases: ["menstrual", "luteal"],
          },
        ],
      ],
      ["says nothing when no phases are in use", 1600, null, []],
      [
        "says nothing of a phase equal to it",
        1600,
        { ...NO_CALORIE_CHANGES, luteal: -100 },
        [],
      ],
      [
        "does not repeat it when the daily calories are already below",
        1400,
        TWO_BELOW,
        [{ code: "below-resting-rate", kcal: 100 }],
      ],
      [
        "leaves out a phase whose calories are out of range",
        1600,
        { ...TWO_BELOW, luteal: -1600 },
        [{ code: "phases-below-resting-rate", phases: ["menstrual"] }],
      ],
      ["says nothing with no daily calories", null, TWO_BELOW, []],
    ],
  )(
    "with a resting rate of 1,500, %s",
    (_case, dailyCalories, phasesInUse, expected) => {
      // arrange
      const targets = targetsAt(dailyCalories, RESTING_AT_1500);

      // act
      const warnings = TargetWarnings.of(CLIENT, targets, phasesInUse);

      // assert
      expect(targets.restingRateKcal).toBe(1500);
      expect(warnings).toEqual(expected);
    },
  );
});
