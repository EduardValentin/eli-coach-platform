import { describe, expect, it } from "vitest";

import {
  NO_CALORIE_CHANGES,
  type ClientCycle,
  type DailyTargets,
  type PhaseCalorieChanges,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { extrasTitle, phaseWeekLabel, phaseWeeksOf } from "./phase-week";

const ADAPTED: ClientCycle = {
  gender: "female",
  cycleMode: "adapted",
  lastPeriodStart: "2026-12-09",
  cycleLengthDays: 28,
};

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

function weeksWith({
  changes = { menstrual: -100, luteal: 180 },
  client = {},
  dailyTargets = TARGETS,
}: {
  changes?: Partial<PhaseCalorieChanges>;
  client?: Partial<ClientCycle>;
  dailyTargets?: DailyTargets;
}) {
  return phaseWeeksOf({
    dailyTargets,
    cyclePhases: { calorieChanges: { ...NO_CALORIE_CHANGES, ...changes } },
    client: { ...ADAPTED, ...client },
  });
}

describe("phaseWeeksOf", () => {
  it("gives the phases that change the targets, in cycle order", () => {
    expect(weeksWith({})).toEqual([
      {
        phase: "menstrual",
        change: -100,
        targets: { ...TARGETS, dailyCalories: 2060 },
        takesExtras: false,
      },
      {
        phase: "luteal",
        change: 180,
        targets: { ...TARGETS, dailyCalories: 2340 },
        takesExtras: true,
      },
    ]);
  });

  it("leaves out a phase whose calories are not allowed", () => {
    const weeks = weeksWith({ changes: { menstrual: -2160, luteal: 180 } });

    expect(weeks.map(({ phase }) => phase)).toEqual(["luteal"]);
  });

  it.each([
    ["a male client", { client: { gender: "male" } }],
    ["general mode", { client: { cycleMode: "general" } }],
    ["an unknown last period", { client: { lastPeriodStart: null } }],
    ["an unknown cycle length", { client: { cycleLengthDays: null } }],
    [
      "no daily calories",
      { dailyTargets: { ...TARGETS, dailyCalories: null } },
    ],
    ["no changes", { changes: NO_CALORIE_CHANGES }],
  ] as const)("gives none with %s", (_case, facts) => {
    expect(weeksWith(facts)).toEqual([]);
  });

  it("gives none before targets or phase changes are set", () => {
    expect(
      phaseWeeksOf({
        dailyTargets: undefined,
        cyclePhases: undefined,
        client: ADAPTED,
      }),
    ).toEqual([]);
  });
});

describe("phase week wording", () => {
  it.each([
    [{ luteal: 180 }, "Luteal +180 kcal"],
    [{ menstrual: -100 }, "Menstrual \u2212100 kcal"],
    [{ luteal: 1200 }, "Luteal +1,200 kcal"],
  ])("labels %o as %s", (changes, label) => {
    expect(weeksWith({ changes }).map(phaseWeekLabel)).toEqual([label]);
  });

  it("names a phase's extras", () => {
    expect(extrasTitle("luteal")).toBe("Luteal extras");
  });
});
