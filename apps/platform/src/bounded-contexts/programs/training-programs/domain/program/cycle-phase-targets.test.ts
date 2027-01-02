import { describe, expect, it } from "vitest";

import type { CycleDetails, CyclePhase } from "./cycle-phase-port";
import {
  CyclePhaseTargeting,
  NO_CALORIE_CHANGES,
  type ClientCycle,
  type CyclePhaseTargets,
  type PhaseCalorieChanges,
  type PublishedCycle,
} from "./cycle-phase-targets";

const ADAPTED: ClientCycle = {
  gender: "female",
  cycleMode: "adapted",
  lastPeriodStart: "2026-12-09",
  cycleLengthDays: 28,
};
const CORRECTION: CycleDetails = {
  lastPeriodStart: "2026-12-11",
  cycleLengthDays: 31,
};
const CORRECTED: CyclePhaseTargets = {
  calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 },
  correctedCycle: CORRECTION,
};
const GENERAL: PublishedCycle = {
  cycleMode: "general",
  lastPeriodStart: null,
  cycleLengthDays: null,
};

describe("CyclePhaseTargeting.cycleInUse", () => {
  it("uses the client's own facts when the coach corrected nothing", () => {
    // act
    const cycle = CyclePhaseTargeting.cycleInUse(undefined, ADAPTED);

    // assert
    expect(cycle).toEqual({
      cycleMode: "adapted",
      lastPeriodStart: "2026-12-09",
      cycleLengthDays: 28,
    });
  });

  it.each<[string, ClientCycle]>([
    ["both facts known", ADAPTED],
    [
      "no facts known",
      { ...ADAPTED, lastPeriodStart: null, cycleLengthDays: null },
    ],
  ])("takes both values from the correction with %s", (_case, client) => {
    // act
    const cycle = CyclePhaseTargeting.cycleInUse(CORRECTED, client);

    // assert
    expect(cycle).toEqual({ cycleMode: "adapted", ...CORRECTION });
  });

  it.each<[string, ClientCycle, CyclePhaseTargets | undefined]>([
    ["a male client", { ...ADAPTED, gender: "male" }, undefined],
    [
      "a male client with a correction",
      { ...ADAPTED, gender: "male" },
      CORRECTED,
    ],
    ["a general profile", { ...ADAPTED, cycleMode: "general" }, undefined],
    [
      "a general profile with a correction",
      { ...ADAPTED, cycleMode: "general" },
      CORRECTED,
    ],
    ["no cycle mode", { ...ADAPTED, cycleMode: null }, undefined],
    [
      "no cycle mode with a correction",
      { ...ADAPTED, cycleMode: null },
      CORRECTED,
    ],
  ])("is general and holds no facts for %s", (_case, client, targets) => {
    // act
    const cycle = CyclePhaseTargeting.cycleInUse(targets, client);

    // assert
    expect(cycle).toEqual(GENERAL);
  });

  it.each<[string, Partial<ClientCycle>, Partial<PublishedCycle>]>([
    [
      "a fractional length",
      { cycleLengthDays: 28.5 },
      { cycleLengthDays: null },
    ],
    ["a length of 14 days", { cycleLengthDays: 14 }, { cycleLengthDays: null }],
    ["a length of 91 days", { cycleLengthDays: 91 }, { cycleLengthDays: null }],
    [
      "a last period on a day that does not exist",
      { lastPeriodStart: "2026-02-30" },
      { lastPeriodStart: null },
    ],
  ])(
    "holds %s as unknown and keeps the other fact",
    (_case, facts, unknown) => {
      // act
      const cycle = CyclePhaseTargeting.cycleInUse(undefined, {
        ...ADAPTED,
        ...facts,
      });

      // assert
      expect(cycle).toEqual({
        cycleMode: "adapted",
        lastPeriodStart: "2026-12-09",
        cycleLengthDays: 28,
        ...unknown,
      });
    },
  );

  it("keeps the last period when only the length is missing", () => {
    // arrange
    const client: ClientCycle = { ...ADAPTED, cycleLengthDays: null };

    // act
    const cycle = CyclePhaseTargeting.cycleInUse(undefined, client);

    // assert
    expect(cycle).toEqual({
      cycleMode: "adapted",
      lastPeriodStart: "2026-12-09",
      cycleLengthDays: null,
    });
  });
});

describe("CyclePhaseTargeting.detailsOf", () => {
  it("gives the last period and the length of an adapted cycle", () => {
    // act
    const details = CyclePhaseTargeting.detailsOf({
      cycleMode: "adapted",
      ...CORRECTION,
    });

    // assert
    expect(details).toEqual(CORRECTION);
  });

  it.each<[string, PublishedCycle]>([
    ["general mode", { cycleMode: "general", ...CORRECTION }],
    [
      "no last period",
      { cycleMode: "adapted", lastPeriodStart: null, cycleLengthDays: 28 },
    ],
    [
      "no length",
      {
        cycleMode: "adapted",
        lastPeriodStart: "2026-12-09",
        cycleLengthDays: null,
      },
    ],
  ])("gives none with %s", (_case, cycle) => {
    // act
    const details = CyclePhaseTargeting.detailsOf(cycle);

    // assert
    expect(details).toBeNull();
  });
});

describe("CyclePhaseTargeting calories of a phase", () => {
  it.each<[number | null, number, number | null]>([
    [2160, 180, 2340],
    [151, -150, 1],
    [9899, 100, 9999],
    [null, 180, null],
    [150, -150, null],
    [9900, 100, null],
  ])("gives for %s kcal changed by %d: %s", (dailyCalories, change, kcal) => {
    // act
    const calories = CyclePhaseTargeting.caloriesWith(dailyCalories, change);

    // assert
    expect(calories).toBe(kcal);
  });

  it.each<[number | null, number, boolean]>([
    [2160, -2159, true],
    [2160, -2160, false],
    [2160, 7839, true],
    [2160, 7840, false],
    [2160, 1.5, false],
    [null, 9998, true],
    [null, 9999, false],
    [null, -9998, true],
    [null, -9999, false],
    [null, 1.5, false],
  ])(
    "answers whether %s kcal can change by %d: %s",
    (dailyCalories, change, allowed) => {
      // act
      const answer = CyclePhaseTargeting.allowsCalorieChange(
        dailyCalories,
        change,
      );

      // assert
      expect(answer).toBe(allowed);
    },
  );
});

describe("CyclePhaseTargeting phases that change the targets", () => {
  const changes = { menstrual: -100, follicular: 0, ovulatory: 0, luteal: 180 };

  it.each<[string, number | null, PhaseCalorieChanges, CyclePhase[]]>([
    [
      "the phases with a change, in cycle order",
      2160,
      changes,
      ["menstrual", "luteal"],
    ],
    [
      "no phase whose change takes the calories outside the allowed figures",
      2160,
      { ...changes, menstrual: -2160, ovulatory: 7840 },
      ["luteal"],
    ],
    ["none without a change", 2160, NO_CALORIE_CHANGES, []],
    ["none without daily calories", null, changes, []],
  ])("gives %s", (_case, dailyCalories, calorieChanges, expected) => {
    // act
    const phases = CyclePhaseTargeting.phasesChangingTargets(
      dailyCalories,
      calorieChanges,
    );

    // assert
    expect(phases).toEqual(expected);
  });

  it.each<[number | null, number, boolean]>([
    [2160, 180, true],
    [2160, -100, false],
    [2160, 0, false],
    [2160, 7840, false],
    [null, 180, false],
  ])(
    "answers whether a phase takes extras when %s kcal change by %d: %s",
    (dailyCalories, change, expected) => {
      // act
      const answer = CyclePhaseTargeting.takesExtras(dailyCalories, change);

      // assert
      expect(answer).toBe(expected);
    },
  );
});

describe("CyclePhaseTargeting changes by the coach", () => {
  it("starts from no changes and holds nothing but the calories", () => {
    // act
    const targets = CyclePhaseTargeting.withCalorieChange(
      undefined,
      "luteal",
      180,
    );

    // assert
    expect(targets).toStrictEqual({
      calorieChanges: {
        menstrual: 0,
        follicular: 0,
        ovulatory: 0,
        luteal: 180,
      },
    });
  });

  it("keeps the other phases and the correction when one phase changes", () => {
    // act
    const targets = CyclePhaseTargeting.withCalorieChange(
      CORRECTED,
      "menstrual",
      -150,
    );

    // assert
    expect(targets).toStrictEqual({
      calorieChanges: {
        menstrual: -150,
        follicular: 0,
        ovulatory: 0,
        luteal: 180,
      },
      correctedCycle: CORRECTION,
    });
  });

  it.each<[string, CyclePhaseTargets | undefined, CyclePhaseTargets]>([
    [
      "nothing saved yet",
      undefined,
      { calorieChanges: NO_CALORIE_CHANGES, correctedCycle: CORRECTION },
    ],
    [
      "calories already changed",
      { calorieChanges: CORRECTED.calorieChanges },
      CORRECTED,
    ],
  ])("adds a correction with %s", (_case, targets, expected) => {
    // act
    const corrected = CyclePhaseTargeting.withCorrectedCycle(
      targets,
      CORRECTION,
    );

    // assert
    expect(corrected).toStrictEqual(expected);
  });
});

describe("CyclePhaseTargeting.isWellFormed", () => {
  it.each<[string, CyclePhaseTargets]>([
    ["no changes", { calorieChanges: NO_CALORIE_CHANGES }],
    ["whole changes and a valid correction", CORRECTED],
    [
      "the largest changes",
      {
        calorieChanges: {
          ...NO_CALORIE_CHANGES,
          menstrual: -9998,
          luteal: 9998,
        },
      },
    ],
  ])("accepts %s", (_case, targets) => {
    // act
    const wellFormed = CyclePhaseTargeting.isWellFormed(targets);

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, Partial<CyclePhaseTargets>]>([
    [
      "a fractional change",
      { calorieChanges: { ...NO_CALORIE_CHANGES, follicular: 1.5 } },
    ],
    [
      "a change of 9,999",
      { calorieChanges: { ...NO_CALORIE_CHANGES, ovulatory: 9999 } },
    ],
    [
      "a correction to a day that does not exist",
      { correctedCycle: { ...CORRECTION, lastPeriodStart: "2026-02-30" } },
    ],
    [
      "a corrected length of 14 days",
      { correctedCycle: { ...CORRECTION, cycleLengthDays: 14 } },
    ],
    [
      "a corrected length of 91 days",
      { correctedCycle: { ...CORRECTION, cycleLengthDays: 91 } },
    ],
    ["published facts", { publishedCycle: GENERAL }],
  ])("refuses %s", (_case, changes) => {
    // act
    const wellFormed = CyclePhaseTargeting.isWellFormed({
      ...CORRECTED,
      ...changes,
    });

    // assert
    expect(wellFormed).toBe(false);
  });
});

describe("CyclePhaseTargeting across versions", () => {
  it.each<[string, ClientCycle, PublishedCycle]>([
    ["an adapted client", ADAPTED, { cycleMode: "adapted", ...CORRECTION }],
    ["a general client", { ...ADAPTED, cycleMode: "general" }, GENERAL],
  ])(
    "adds the cycle in use on publishing for %s",
    (_case, client, publishedCycle) => {
      // act
      const published = CyclePhaseTargeting.asPublished(CORRECTED, client);

      // assert
      expect(published).toStrictEqual({ ...CORRECTED, publishedCycle });
    },
  );

  it("leaves only the published facts out of the next draft", () => {
    // arrange
    const published = CyclePhaseTargeting.asPublished(CORRECTED, ADAPTED);

    // act
    const next = CyclePhaseTargeting.forNextDraft(published);

    // assert
    expect(next).toStrictEqual(CORRECTED);
  });
});
