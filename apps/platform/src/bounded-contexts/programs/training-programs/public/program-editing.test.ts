import { describe, expect, it } from "vitest";

import {
  ACTIVITY_FACTORS,
  ACTIVITY_LEVELS,
  BlockEditing,
  BlockLoss,
  BlockWeeks,
  CalendarDay,
  CardioTiming,
  CYCLE_PHASES,
  CycleEstimate,
  CyclePhaseTargeting,
  DailyTargetsCalculation,
  DayNutritionReading,
  FORMULA_VERSIONS,
  LONGEST_MEAL_NAME,
  MACROS,
  MAX_OWN_FORMULA_NAME_LENGTH,
  MEAL_TIMES,
  MealPlanEditing,
  MealSuggestion,
  MOST_MEALS,
  OWN_FORMULA_NUMBER_KEYS,
  OwnFormulaRules,
  NO_CALORIE_CHANGES,
  PlanCalendar,
  PlanSequence,
  ProgramSuggestions,
  PublishRefusals,
  PublishWarnings,
  SessionTiming,
  TargetWarnings,
  VersionNutritionReading,
  VersionOnDay,
  type ActivityLevel,
  type BlockSetup,
  type ClientCycle,
  type ClientTargetFacts,
  type CycleDay,
  type CycleDetails,
  type CycleMode,
  type CyclePhase,
  type CyclePhasePort,
  type CyclePhaseTargets,
  type DailyTargets,
  type DayChoice,
  type DayNutrition,
  type DayTargets,
  type FormulaVersion,
  type HealthFlags,
  type LossChange,
  type Block,
  type Macro,
  type MacroAmount,
  type MacroShares,
  type Meal,
  type MealHabits,
  type MealPlan,
  type MissingFact,
  type NutritionItem,
  type NutritionMeal,
  type OwnFormulaCopy,
  type PhaseCalorieChanges,
  type ProgramContent,
  type ProposedBlock,
  type PublishedCycle,
  type PublishWarning,
  type SequenceProblem,
  type TargetFacts,
  type TargetWarning,
  type VersionNutrition,
  type VersionPublishDay,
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
      null,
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

describe("an own formula, as the browser reaches it", () => {
  it("checks a formula's name and numbers, then works out the resting rate from it", () => {
    // arrange
    const formula: OwnFormulaCopy = {
      formulaId: "5f0c7a52-6a3e-4c55-9f0b-0f5f0c1f7a11",
      name: "Strength clients",
      weightMultiplier: 10,
      heightMultiplier: 6,
      ageMultiplier: -4,
      constant: 50,
    };
    const calculation = new DailyTargetsCalculation({
      weightKg: 70.6,
      heightCm: 180,
      ageYears: 34,
      gender: "female",
      activityLevel: "Active",
    });

    // act
    const numberProblems = OWN_FORMULA_NUMBER_KEYS.map((key) =>
      OwnFormulaRules.numberProblemOf(formula[key]),
    );
    const longName = "n".repeat(MAX_OWN_FORMULA_NAME_LENGTH + 1);
    const nameProblem = OwnFormulaRules.nameProblemOf(longName);
    const targets = calculation.withOwnFormula(
      calculation.shown(undefined),
      formula,
    );

    // assert
    expect(numberProblems).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(nameProblem).toBe("too-long");
    expect(targets.restingRateKcal).toBe(1700);
  });
});

describe("the cycle phases, as the browser reaches them", () => {
  it("corrects a cycle, changes a phase's calories and finds today's phase", () => {
    // arrange
    const mode: CycleMode = "adapted";
    const client: ClientCycle = {
      gender: "female",
      cycleMode: mode,
      lastPeriodStart: null,
      cycleLengthDays: null,
    };
    const correction: CycleDetails = {
      lastPeriodStart: "2026-12-09",
      cycleLengthDays: 28,
    };
    const estimate: CyclePhasePort = new CycleEstimate();

    // act
    const targets: CyclePhaseTargets = CyclePhaseTargeting.withCorrectedCycle(
      CyclePhaseTargeting.withCalorieChange(undefined, "luteal", 180),
      correction,
    );
    const changes: PhaseCalorieChanges = targets.calorieChanges;
    const inUse: PublishedCycle = CyclePhaseTargeting.cycleInUse(
      targets,
      client,
    );
    const today: CycleDay | null = estimate.cycleDayOn(
      CyclePhaseTargeting.detailsOf(inUse),
      CalendarDay.of(2026, 12, 28),
    );
    const calories = CYCLE_PHASES.map((phase: CyclePhase) =>
      CyclePhaseTargeting.caloriesWith(2160, changes[phase]),
    );

    // assert
    expect(changes).toEqual({ ...NO_CALORIE_CHANGES, luteal: 180 });
    expect(today).toEqual({ day: 20, phase: "luteal" });
    expect(calories).toEqual([2160, 2160, 2160, 2340]);
  });
});

describe("the meals of the day, as the browser reaches them", () => {
  it("offers the quarter hours of the day and the limits of a list", () => {
    // act
    const times: readonly string[] = MEAL_TIMES;

    // assert
    expect(times).toHaveLength(96);
    expect(times[0]).toBe("00:00");
    expect(times[50]).toBe("12:30");
    expect(times[95]).toBe("23:45");
    expect(MOST_MEALS).toBe(10);
    expect(LONGEST_MEAL_NAME).toBe(40);
  });

  it("suggests her meals from her habits, then adds, renames, retimes and removes one", () => {
    // arrange
    const habits: MealHabits = {
      mainMeals: 3,
      snacks: 1,
      firstMeal: "7-to-9",
      lastMeal: "18-to-20",
    };
    const editing = new MealPlanEditing({ newId: idsFrom("added") });

    // act
    const suggested: MealPlan = new MealSuggestion({
      newId: idsFrom("suggested"),
    }).mealsFor(habits);
    const { plan: grown, added } = editing.withNewMeal(suggested);
    const renamed = MealPlanEditing.renamed(
      grown,
      added.id,
      "Second breakfast",
    );
    const retimed = MealPlanEditing.retimed(renamed, added.id, "10:00");
    const moved: Meal | undefined = MealPlanEditing.mealAt(retimed, "10:00");
    const without = MealPlanEditing.without(retimed, "suggested-3");

    // assert
    expect(suggested.meals).toEqual([
      { id: "suggested-1", name: "Breakfast", time: "08:00" },
      { id: "suggested-2", name: "Lunch", time: "13:30" },
      { id: "suggested-3", name: "Snack", time: "16:30" },
      { id: "suggested-4", name: "Dinner", time: "19:00" },
    ]);
    expect(added).toEqual({ id: "added-1", name: "New meal", time: "11:00" });
    expect(moved).toEqual({
      id: "added-1",
      name: "Second breakfast",
      time: "10:00",
    });
    expect(without.meals.map((meal) => `${meal.name} ${meal.time}`)).toEqual([
      "Breakfast 08:00",
      "Second breakfast 10:00",
      "Lunch 13:30",
      "Dinner 19:00",
    ]);
    expect(MealPlanEditing.isWellFormed(without)).toBe(true);
  });
});

describe("a day's nutrition, as the browser reaches it", () => {
  it("finds the version in force on a day, then reads that day's targets in her cycle phase and its meals", () => {
    // arrange
    const calculation = new DailyTargetsCalculation({
      weightKg: 70.6,
      heightCm: 168,
      ageYears: 34,
      gender: "female",
      activityLevel: "Active",
    });
    const content: ProgramContent = {
      header: { title: "", focus: "", personalNote: "" },
      plan: { blocks: [] },
      nutritionNotes: "Drink water with every meal.",
      lifestyleNotes: "",
      nutrition: {
        dailyTargets: calculation.withDailyCalories(
          calculation.shown(undefined),
          2140,
        ),
        cyclePhases: {
          calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 200 },
          publishedCycle: {
            cycleMode: "adapted",
            lastPeriodStart: "2027-02-20",
            cycleLengthDays: 28,
          },
        },
        mealPlan: {
          meals: [{ id: "snack", name: "Snack", time: "16:00" }],
          filledMeals: [
            {
              day: "thu",
              mealId: "snack",
              items: [
                {
                  id: "item-apple",
                  kind: "food",
                  foodId: "apple",
                  name: "Apple",
                  icon: "fruit",
                  grams: 92,
                  per100g: { kcal: 52, protein: 0.3, carb: 14, fat: 0.2 },
                },
              ],
            },
          ],
        },
      },
    };
    const publishDays: VersionPublishDay[] = [
      { number: 1, publishDay: CalendarDay.of(2027, 3, 1) },
      { number: 2, publishDay: CalendarDay.of(2027, 3, 10) },
    ];
    const lutealThursday = CalendarDay.of(2027, 3, 11);
    const follicularThursday = CalendarDay.of(2027, 3, 25);
    const estimate: CyclePhasePort = new CycleEstimate();
    const apple: NutritionItem = {
      kind: "food",
      name: "Apple",
      icon: "fruit",
      grams: 92,
      calories: 48,
    };
    const snack: NutritionMeal = {
      id: "snack",
      name: "Snack",
      time: "16:00",
      calories: 48,
      items: [apple],
    };
    const raised: DayTargets = {
      calories: 2340,
      protein: 176,
      carbs: 234,
      fat: 78,
    };

    // act
    const versionsInForce = [
      VersionOnDay.of(publishDays, CalendarDay.of(2027, 3, 9)),
      VersionOnDay.of(publishDays, CalendarDay.of(2027, 3, 10)),
      VersionOnDay.of(publishDays, lutealThursday),
    ];
    const nutrition: VersionNutrition | null =
      VersionNutritionReading.of(content);
    if (!nutrition) throw new Error("expected the version to have nutrition");
    const inLuteal: DayNutrition = DayNutritionReading.on(
      { nutrition, swaps: [] },
      lutealThursday,
      estimate,
    );
    const inFollicular: DayNutrition = DayNutritionReading.on(
      { nutrition, swaps: [] },
      follicularThursday,
      estimate,
    );

    // assert
    expect(versionsInForce).toEqual([1, 2, 2]);
    expect(nutrition.notes).toBe("Drink water with every meal.");
    expect(inLuteal).toEqual({
      targets: raised,
      phase: "luteal",
      meals: [snack],
    });
    expect(inFollicular).toEqual({
      targets: { calories: 2140, protein: 161, carbs: 214, fat: 71 },
      phase: "follicular",
      meals: [snack],
    });
  });
});
