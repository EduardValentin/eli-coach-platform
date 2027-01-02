import {
  DailyTargetsCalculation,
  MealFilling,
  MealTotals,
  type CyclePhase,
  type DailyTargets,
  type Macro,
  type Macros,
  type MealPlan,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

type MacroMark = "above" | "below" | null;

export type DayReading = {
  totals: Macros;
  finished: boolean;
  /** Null without daily calories. */
  calorieDifference: number | null;
  /** Null unless the day is finished and its grams differ from the target's. */
  macroMarks: Record<Macro, MacroMark>;
};

function markOf(grams: number, target: number | null): MacroMark {
  if (target === null || grams === target) return null;

  return grams > target ? "above" : "below";
}

function macroMarksOf(
  totals: Macros,
  targets: DailyTargets,
): DayReading["macroMarks"] {
  const { protein, carbs, fat } = DailyTargetsCalculation.amountsOf(targets);

  return {
    protein: markOf(totals.protein, protein.grams),
    carbs: markOf(totals.carb, carbs.grams),
    fat: markOf(totals.fat, fat.grams),
  };
}

/** What a day is measured against, and the phase whose extras it holds: none in the base week. */
type DayMeasure = {
  targets: DailyTargets | undefined;
  extrasOf: CyclePhase | null;
};

function totalsOf(
  plan: MealPlan,
  day: Weekday,
  extrasOf: CyclePhase | null,
): Macros {
  const meals = MealTotals.ofDay(plan, day);
  if (extrasOf === null) return meals;
  const extras = MealTotals.ofExtras(plan, extrasOf);

  return {
    kcal: meals.kcal + extras.kcal,
    protein: meals.protein + extras.protein,
    carb: meals.carb + extras.carb,
    fat: meals.fat + extras.fat,
  };
}

export function readDay(
  plan: MealPlan,
  day: Weekday,
  { targets, extrasOf }: DayMeasure,
): DayReading {
  const totals = totalsOf(plan, day, extrasOf);
  const finished = MealFilling.isFinished(plan, day);
  const dailyCalories = targets?.dailyCalories ?? null;

  return {
    totals,
    finished,
    calorieDifference:
      dailyCalories === null ? null : totals.kcal - dailyCalories,
    macroMarks:
      finished && targets
        ? macroMarksOf(totals, targets)
        : { protein: null, carbs: null, fat: null },
  };
}
