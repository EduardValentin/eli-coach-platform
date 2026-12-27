import { describe, expect, it } from "vitest";

import {
  ACTIVITY_FACTORS,
  ACTIVITY_LEVELS,
  BlockEditing,
  BlockLoss,
  BlockWeeks,
  CalendarDay,
  CardioTiming,
  DailyTargetsCalculation,
  FORMULA_VERSIONS,
  MACROS,
  PlanCalendar,
  PlanSequence,
  ProgramSuggestions,
  PublishRefusals,
  PublishWarnings,
  SessionTiming,
  TargetWarnings,
  type ActivityLevel,
  type BlockSetup,
  type ClientTargetFacts,
  type DailyTargets,
  type DayChoice,
  type FormulaVersion,
  type HealthFlags,
  type LossChange,
  type Block,
  type Macro,
  type MacroAmount,
  type MacroShares,
  type MissingFact,
  type ProposedBlock,
  type PublishWarning,
  type SequenceProblem,
  type TargetFacts,
  type TargetWarning,
} from "./program-editing";

const SETUP: BlockSetup = {
  splitShape: "full-body",
  trainingDays: 3,
  sessionMinutes: 45,
  dailySteps: 7000,
  language: "en",
};

function idsFrom(prefix: string): () => string {
  let next = 0;

  return () => `${prefix}-${(next += 1)}`;
}

describe("the builder's editing rules, as the browser reaches them", () => {
  it("reshapes a plan: adds the proposed block, makes a day cardio, re-lays the week, and names what a change would lose", () => {
    // arrange
    const suggestions = new ProgramSuggestions({
      libraryExercises: [],
      newId: idsFrom("suggested"),
    });
    const blockEditing = new BlockEditing({ newId: idsFrom("edited") });
    const first = suggestions.newBlock("hypertrophy", 6, {
      setup: { ...SETUP, level: "beginner" },
    });
    const cardioDay: DayChoice = { kind: "cardio" };
    const fewerDays: LossChange = { kind: "training-days", days: 2 };

    // act
    const proposal: ProposedBlock =
      ProgramSuggestions.proposedBlockAfter(first);
    const added = suggestions.newBlock(proposal.type, proposal.weeks, {
      setup: { ...SETUP, level: "beginner" },
      previous: first,
    });
    const withCardioSunday = blockEditing.blockWithDay(first, "sun", cardioDay);
    const relaid = blockEditing.relayoutBlock(withCardioSunday, 2);
    const problems: SequenceProblem[] = PlanSequence.problemsOf([added, first]);

    // assert
    expect(added).toMatchObject({ type: "deload", weeks: 1 });
    expect(BlockWeeks.isAllowed(added.type, added.weeks)).toBe(true);
    expect(withCardioSunday.calendar.sun.kind).toBe("cardio");
    expect(relaid.trainingDays).toBe(2);
    expect(BlockLoss.describe(withCardioSunday, fewerDays)).toEqual([]);
    expect(problems.map((problem) => PlanSequence.messageOf(problem))).toEqual([
      "The plan cannot start with a Deload",
    ]);
    expect(
      SessionTiming.estimatedDuration(
        SessionTiming.longestWeekMinutes(first.sessions[0], {
          block: first,
          level: "beginner",
          exercisesById: new Map(),
        }),
      ),
    ).toBe("0 min");
    expect(CardioTiming.sessionMinutes(first.cardioSessions[0])).toBe(30);
  });
});

describe("the plan calendar, as the browser reaches it", () => {
  it("reads the beginner plan from Friday 4 December 2026: the week she is in and the plan's last day", () => {
    // arrange
    const calendar = PlanCalendar.of(CalendarDay.of(2026, 12, 4), [4, 6, 1]);

    // act
    const position = calendar.positionOn(CalendarDay.of(2026, 12, 11));

    // assert
    expect(position).toEqual({
      status: "in-plan",
      blockIndex: 0,
      weekOfBlock: 2,
      weekOfPlan: 2,
      totalWeeks: 11,
    });
    expect(calendar.lastDay().parts()).toEqual({
      year: 2027,
      month: 2,
      day: 18,
    });
  });
});

describe("what refuses a publish, as the browser reaches it", () => {
  it("names an empty plan and holds publishing until her start day", () => {
    // arrange
    const blocks: Block[] = [];
    const dayOne = CalendarDay.of(2026, 12, 4);
    const today = CalendarDay.of(2026, 12, 13);

    // act
    const content = PublishRefusals.contentOf(blocks, { dayOne, today });
    const startDate = PublishRefusals.startDateOf(dayOne, today);

    // assert
    expect(content).toEqual([{ code: "no-blocks" }]);
    expect(startDate).toEqual({ code: "start-date-not-reached" });
  });
});

describe("what is worth a look before publishing, as the browser reaches it", () => {
  it("names a Strength block in a beginner's plan", () => {
    // arrange
    const suggestions = new ProgramSuggestions({
      libraryExercises: [],
      newId: idsFrom("suggested"),
    });
    const strength = suggestions.newBlock("strength", 4, {
      setup: { ...SETUP, level: "beginner" },
    });

    // act
    const warnings: PublishWarning[] = PublishWarnings.of([strength], {
      level: "beginner",
      exercisesById: new Map(),
    });

    // assert
    expect(warnings).toContainEqual({ code: "strength-for-beginner" });
  });
});

describe("the daily targets, as the browser reaches them", () => {
  it("offers the four activity levels with their factors, the two formula versions and the three macros", () => {
    // act
    const factors = ACTIVITY_LEVELS.map(
      (level: ActivityLevel) => ACTIVITY_FACTORS[level],
    );
    const versions: readonly FormulaVersion[] = FORMULA_VERSIONS;
    const macros: readonly Macro[] = MACROS;

    // assert
    expect(factors).toEqual([1.2, 1.375, 1.55, 1.725]);
    expect(versions).toEqual(["female", "male"]);
    expect(macros).toEqual(["protein", "carbs", "fat"]);
  });

  it("works out typed calories into a percentage and macros, and names what to be careful about", () => {
    // arrange
    const client: ClientTargetFacts = {
      weightKg: 70.6,
      heightCm: 180,
      ageYears: 34,
      gender: "female",
      activityLevel: "Active",
    };
    const healthFlags: HealthFlags = {
      chronicCondition: false,
      chronicMedication: false,
      pregnant: true,
      postpartum: false,
      breastfeeding: false,
    };
    const shares: MacroShares = { protein: 40, carbs: 30, fat: 30 };
    const calculation = new DailyTargetsCalculation(client);

    // act
    const targets: DailyTargets = DailyTargetsCalculation.withMacroShares(
      calculation.withDailyCalories(calculation.shown(undefined), 1440),
      shares,
    );
    const facts: TargetFacts = targets.facts;
    const missing: MissingFact[] =
      DailyTargetsCalculation.missingFactsOf(facts);
    const amounts: Record<Macro, MacroAmount> =
      DailyTargetsCalculation.amountsOf(targets);
    const warnings: TargetWarning[] = TargetWarnings.of(
      { healthFlags, ageYears: client.ageYears },
      targets,
    );

    // assert
    expect(targets).toMatchObject({
      restingRateKcal: 1500,
      maintenanceKcal: 2325,
      adjustmentPercent: -38.06,
      dailyCalories: 1440,
    });
    expect(missing).toEqual([]);
    expect(amounts).toEqual({
      protein: { grams: 144, gramsPerKg: 2.04 },
      carbs: { grams: 108, gramsPerKg: 1.53 },
      fat: { grams: 48, gramsPerKg: 0.68 },
    });
    expect(warnings).toEqual([
      { code: "pregnant" },
      { code: "below-resting-rate", kcal: 60 },
    ]);
  });
});
