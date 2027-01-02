import { type CalendarDay } from "./calendar-day";
import {
  CYCLE_PHASES,
  type CyclePhase,
  type CyclePhasePort,
} from "./cycle-phase-port";
import { CyclePhaseTargeting } from "./cycle-phase-targets";
import { DailyTargetsCalculation } from "./daily-targets";
import { minutesOf } from "./meal-rules";
import { type RecipeSwap } from "./recipe-swap";
import {
  type NutritionItem,
  type NutritionMeal,
  type VersionNutrition,
} from "./version-nutrition";

export type DayTargets = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

type PlannedRecipe = Extract<NutritionItem, { kind: "recipe" }>;

export type DayNutritionItem =
  | (PlannedRecipe & {
      swappedFrom: {
        placedRecipeId: string;
        name: string;
        calories: number;
      } | null;
    })
  | Extract<NutritionItem, { kind: "food" }>;

export type DayNutritionMeal = Omit<NutritionMeal, "items"> & {
  items: DayNutritionItem[];
};

export type DayNutrition = {
  targets: DayTargets | null;
  phase: CyclePhase | null;
  meals: DayNutritionMeal[];
};

/** The one place that works out a day of a version's nutrition, from the date, the cycle phase on it and the recipe swaps made for it. */
export class DayNutritionReading {
  static on(
    {
      nutrition,
      swaps,
    }: { nutrition: VersionNutrition; swaps: readonly RecipeSwap[] },
    day: CalendarDay,
    cyclePhasePort: CyclePhasePort,
  ): DayNutrition {
    const isoDay = day.toIso();
    const swapsOnDay = swaps.filter((swap) => swap.day === isoDay);
    const phase = DayNutritionReading.phaseOn(nutrition, day, cyclePhasePort);

    return {
      targets: DayNutritionReading.targetsIn(nutrition, phase),
      phase,
      meals: DayNutritionReading.withExtras(
        nutrition.mealWeek[day.weekday()],
        nutrition,
        phase,
      ).map((meal) => DayNutritionReading.mealWith(swapsOnDay, meal)),
    };
  }

  private static mealWith(
    swapsOnDay: readonly RecipeSwap[],
    meal: NutritionMeal,
  ): DayNutritionMeal {
    const items = meal.items.map((item) =>
      item.kind === "recipe"
        ? DayNutritionReading.recipeWith(swapsOnDay, item)
        : item,
    );

    return {
      ...meal,
      calories: items.reduce((sum, item) => sum + item.calories, 0),
      items,
    };
  }

  private static recipeWith(
    swapsOnDay: readonly RecipeSwap[],
    planned: PlannedRecipe,
  ): DayNutritionItem {
    const swap = swapsOnDay.find(
      ({ placedRecipeId }) => placedRecipeId === planned.id,
    );
    const alternative = planned.alternatives.find(
      ({ id }) => id === swap?.alternativeId,
    );

    if (!alternative) {
      return { ...planned, swappedFrom: null };
    }

    return {
      kind: "recipe",
      ...alternative,
      alternatives: [],
      swappedFrom: {
        placedRecipeId: planned.id,
        name: planned.name,
        calories: planned.calories,
      },
    };
  }

  /** Null unless the day's targets depend on the phase: a version with targets, a known cycle and some calorie change. */
  private static phaseOn(
    { targets, cycle, phaseCalorieChanges }: VersionNutrition,
    day: CalendarDay,
    cyclePhasePort: CyclePhasePort,
  ): CyclePhase | null {
    const targetsFollowPhase =
      targets !== null &&
      cycle !== null &&
      CYCLE_PHASES.some((phase) => phaseCalorieChanges[phase] !== 0);

    return targetsFollowPhase
      ? (cyclePhasePort.cycleDayOn(cycle, day)?.phase ?? null)
      : null;
  }

  /** In time order, a meal before an extra at the same time. */
  private static withExtras(
    meals: NutritionMeal[],
    { targets, phaseCalorieChanges, phaseExtras }: VersionNutrition,
    phase: CyclePhase | null,
  ): NutritionMeal[] {
    const takesExtras =
      phase !== null &&
      targets !== null &&
      CyclePhaseTargeting.takesExtras(
        targets.dailyCalories,
        phaseCalorieChanges[phase],
      );

    return takesExtras
      ? [...meals, ...phaseExtras[phase]].sort(
          (earlier, later) => minutesOf(earlier.time) - minutesOf(later.time),
        )
      : meals;
  }

  private static targetsIn(
    { targets, phaseCalorieChanges }: VersionNutrition,
    phase: CyclePhase | null,
  ): DayTargets | null {
    if (targets === null) {
      return null;
    }
    const { dailyCalories, macroShares } = targets;
    const changed =
      phase === null
        ? null
        : CyclePhaseTargeting.caloriesWith(
            dailyCalories,
            phaseCalorieChanges[phase],
          );
    const calories = changed ?? dailyCalories;

    return {
      calories,
      ...DailyTargetsCalculation.gramsAt(calories, macroShares),
    };
  }
}
