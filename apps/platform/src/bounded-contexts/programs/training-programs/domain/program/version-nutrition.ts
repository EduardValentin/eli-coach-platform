import {
  CYCLE_PHASES,
  type CycleDetails,
  type CyclePhase,
} from "./cycle-phase-port";
import {
  CyclePhaseTargeting,
  NO_CALORIE_CHANGES,
  type CyclePhaseTargets,
  type PhaseCalorieChanges,
} from "./cycle-phase-targets";
import { type DailyTargets, type MacroShares } from "./daily-targets";
import {
  MealFilling,
  type PlacedAlternative,
  type PlacedItem,
  type PlacedRecipe,
} from "./meal-filling";
import { type Meal, type MealPlan } from "./meal-plan";
import { MealTotals } from "./meal-totals";
import { PhaseExtras } from "./phase-extras";
import { type ProgramContent } from "./program-content";
import { WEEKDAYS, type Weekday } from "./vocabulary";

export type NutritionAlternative = {
  id: string;
  name: string;
  icon: string | null;
  minutes: number;
  calories: number;
};

export type NutritionItem =
  | {
      id: string;
      kind: "recipe";
      name: string;
      icon: string | null;
      minutes: number;
      calories: number;
      alternatives: NutritionAlternative[];
    }
  | {
      kind: "food";
      name: string;
      icon: string;
      grams: number;
      calories: number;
    };

export type NutritionMeal = {
  id: string;
  name: string;
  time: string;
  calories: number;
  items: NutritionItem[];
};

export type VersionNutrition = {
  targets: { dailyCalories: number; macroShares: MacroShares } | null;
  phaseCalorieChanges: PhaseCalorieChanges;
  cycle: CycleDetails | null;
  mealWeek: Record<Weekday, NutritionMeal[]>;
  phaseExtras: Record<CyclePhase, NutritionMeal[]>;
  notes: string;
};

const NONE_OFFERED: ReadonlySet<string> = new Set();

/** What a version gives its reader of its nutrition: the figures and food she follows, none of the coach's working figures. */
export class VersionNutritionReading {
  /** Null when the version has no nutrition. Recipes list only the alternatives whose ids are offered. */
  static of(
    content: ProgramContent,
    offered: ReadonlySet<string> = NONE_OFFERED,
  ): VersionNutrition | null {
    const { dailyTargets, mealPlan, cyclePhases } = content.nutrition ?? {};
    const figures = {
      targets: VersionNutritionReading.targetsOf(dailyTargets),
      phaseCalorieChanges: cyclePhases?.calorieChanges ?? NO_CALORIE_CHANGES,
      cycle: VersionNutritionReading.cycleOf(cyclePhases),
    };
    const reading: VersionNutrition = {
      ...figures,
      mealWeek: VersionNutritionReading.mealWeekOf(mealPlan, offered),
      phaseExtras: VersionNutritionReading.phaseExtrasOf(mealPlan, figures),
      notes: content.nutritionNotes.trim(),
    };

    return VersionNutritionReading.hasNutrition(reading) ? reading : null;
  }

  private static hasNutrition({
    targets,
    mealWeek,
    notes,
  }: VersionNutrition): boolean {
    return (
      targets !== null ||
      WEEKDAYS.some((day) => mealWeek[day].length > 0) ||
      notes !== ""
    );
  }

  private static targetsOf(
    dailyTargets: DailyTargets | undefined,
  ): VersionNutrition["targets"] {
    if (!dailyTargets || dailyTargets.dailyCalories === null) {
      return null;
    }
    const { dailyCalories, macroShares } = dailyTargets;

    return { dailyCalories, macroShares };
  }

  private static cycleOf(
    cyclePhases: CyclePhaseTargets | undefined,
  ): CycleDetails | null {
    return cyclePhases?.publishedCycle
      ? CyclePhaseTargeting.detailsOf(cyclePhases.publishedCycle)
      : null;
  }

  private static mealWeekOf(
    plan: MealPlan | undefined,
    offered: ReadonlySet<string>,
  ): Record<Weekday, NutritionMeal[]> {
    return Object.fromEntries(
      WEEKDAYS.map((day) => [
        day,
        plan ? VersionNutritionReading.mealsOn(plan, day, offered) : [],
      ]),
    ) as Record<Weekday, NutritionMeal[]>;
  }

  private static mealsOn(
    plan: MealPlan,
    day: Weekday,
    offered: ReadonlySet<string>,
  ): NutritionMeal[] {
    return plan.meals
      .map((meal) =>
        VersionNutritionReading.mealOf(
          meal,
          MealFilling.itemsOf(plan, { day, mealId: meal.id }),
          offered,
        ),
      )
      .filter((meal) => meal.items.length > 0);
  }

  /** Extras of a phase that does not take them stay with the coach. */
  private static phaseExtrasOf(
    plan: MealPlan | undefined,
    {
      targets,
      phaseCalorieChanges,
      cycle,
    }: Pick<VersionNutrition, "targets" | "phaseCalorieChanges" | "cycle">,
  ): Record<CyclePhase, NutritionMeal[]> {
    const extrasIn = (phase: CyclePhase): NutritionMeal[] =>
      plan !== undefined &&
      targets !== null &&
      cycle !== null &&
      CyclePhaseTargeting.takesExtras(
        targets.dailyCalories,
        phaseCalorieChanges[phase],
      )
        ? PhaseExtras.filledOf(plan, phase).map((extra) =>
            VersionNutritionReading.mealOf(extra, extra.items, NONE_OFFERED),
          )
        : [];

    return Object.fromEntries(
      CYCLE_PHASES.map((phase) => [phase, extrasIn(phase)]),
    ) as Record<CyclePhase, NutritionMeal[]>;
  }

  private static mealOf(
    { id, name, time }: Meal,
    placed: readonly PlacedItem[],
    offered: ReadonlySet<string>,
  ): NutritionMeal {
    const items = placed.map((item) =>
      VersionNutritionReading.itemOf(item, offered),
    );

    return {
      id,
      name,
      time,
      calories: items.reduce((sum, item) => sum + item.calories, 0),
      items,
    };
  }

  private static itemOf(
    item: PlacedItem,
    offered: ReadonlySet<string>,
  ): NutritionItem {
    if (item.kind === "food") {
      const { name, icon, grams } = item;

      return {
        kind: "food",
        name,
        icon,
        grams,
        calories: MealTotals.ofItem(item).kcal,
      };
    }

    return {
      kind: "recipe",
      ...VersionNutritionReading.recipeFiguresOf(item),
      alternatives: MealFilling.alternativesOf(item)
        .filter(({ id }) => offered.has(id))
        .map(VersionNutritionReading.recipeFiguresOf),
    };
  }

  private static recipeFiguresOf(
    recipe: PlacedRecipe | PlacedAlternative,
  ): NutritionAlternative {
    return {
      id: recipe.id,
      name: recipe.name,
      icon: recipe.icon,
      minutes: recipe.prepMinutes + recipe.cookMinutes,
      calories: MealTotals.ofItem(recipe).kcal,
    };
  }
}
