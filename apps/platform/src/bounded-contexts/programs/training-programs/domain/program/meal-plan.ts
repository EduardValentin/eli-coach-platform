import { MealFilling, type Meal, type MealPlan } from "./meal-filling";

export type { Meal, MealPlan } from "./meal-filling";

export const MOST_MEALS = 10;
export const LONGEST_MEAL_NAME = 40;

const MINUTES_IN_HOUR = 60;
const QUARTER_HOUR = 15;
const HALF_HOUR = 30;
const QUARTER_HOURS_IN_DAY = 96;
const NEW_MEAL_NAME = "New meal";
const AWAY_FROM_ONLY_MEAL = 3 * MINUTES_IN_HOUR;
const LATEST_AFTER_ONLY_MEAL = 21 * MINUTES_IN_HOUR;

function timeAt(minutes: number): string {
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(minutes / MINUTES_IN_HOUR);

  return `${twoDigits(hours)}:${twoDigits(minutes % MINUTES_IN_HOUR)}`;
}

export const MEAL_TIMES: readonly string[] = Array.from(
  { length: QUARTER_HOURS_IN_DAY },
  (_, quarter) => timeAt(quarter * QUARTER_HOUR),
);

/** Halves go up: a quarter past becomes the half hour. */
export function nearestHalfHour(minutes: number): string {
  return timeAt(Math.round(minutes / HALF_HOUR) * HALF_HOUR);
}

type MealPlanEditingOptions = { newId: () => string };

type Gap = { from: number; to: number };

/** The meals of the day: one list for all seven days, each meal named and timed, kept in time order. */
export class MealPlanEditing {
  constructor(private readonly options: MealPlanEditingOptions) {}

  withNewMeal(plan: MealPlan): { plan: MealPlan; added: Meal } {
    const added: Meal = {
      id: this.options.newId(),
      name: NEW_MEAL_NAME,
      time: MealPlanEditing.timeForNewMeal(plan),
    };

    return {
      plan: MealPlanEditing.inTimeOrder(plan, [...plan.meals, added]),
      added,
    };
  }

  static renamed(plan: MealPlan, mealId: string, name: string): MealPlan {
    return {
      ...plan,
      meals: plan.meals.map((meal) =>
        meal.id === mealId ? { ...meal, name: name.trim() } : meal,
      ),
    };
  }

  static retimed(plan: MealPlan, mealId: string, time: string): MealPlan {
    return MealPlanEditing.inTimeOrder(
      plan,
      plan.meals.map((meal) => (meal.id === mealId ? { ...meal, time } : meal)),
    );
  }

  static without(plan: MealPlan, mealId: string): MealPlan {
    return {
      ...plan,
      meals: plan.meals.filter((meal) => meal.id !== mealId),
      ...(plan.filledMeals && {
        filledMeals: plan.filledMeals.filter(
          (filled) => filled.mealId !== mealId,
        ),
      }),
    };
  }

  static mealAt(plan: MealPlan, time: string): Meal | undefined {
    return plan.meals.find((meal) => meal.time === time);
  }

  static isWellFormed(plan: MealPlan): boolean {
    const { meals } = plan;

    return (
      meals.length >= 1 &&
      meals.length <= MOST_MEALS &&
      meals.every(MealPlanEditing.isMealWellFormed) &&
      new Set(meals.map((meal) => meal.id)).size === meals.length &&
      meals.every(
        (meal, index) =>
          index === 0 ||
          MealPlanEditing.minutesOf(meals[index - 1].time) <
            MealPlanEditing.minutesOf(meal.time),
      ) &&
      MealFilling.isWellFormed(plan)
    );
  }

  private static isMealWellFormed({ id, name, time }: Meal): boolean {
    return (
      id !== "" &&
      name !== "" &&
      name === name.trim() &&
      name.length <= LONGEST_MEAL_NAME &&
      MEAL_TIMES.includes(time)
    );
  }

  private static inTimeOrder(plan: MealPlan, meals: Meal[]): MealPlan {
    return {
      ...plan,
      meals: [...meals].sort(
        (earlier, later) =>
          MealPlanEditing.minutesOf(earlier.time) -
          MealPlanEditing.minutesOf(later.time),
      ),
    };
  }

  private static timeForNewMeal(plan: MealPlan): string {
    const free = MEAL_TIMES.filter(
      (time) => MealPlanEditing.mealAt(plan, time) === undefined,
    );
    const wanted = MealPlanEditing.wantedTimeAmong(
      plan.meals.map((meal) => MealPlanEditing.minutesOf(meal.time)),
    );
    if (wanted !== undefined && free.includes(wanted)) return wanted;
    const lastTaken = plan.meals.at(-1)?.time ?? "";

    return free.find((time) => time > lastTaken) ?? free[0];
  }

  private static wantedTimeAmong(taken: number[]): string | undefined {
    if (taken.length === 1) return MealPlanEditing.besideOnlyMeal(taken[0]);
    const widest = taken
      .slice(1)
      .map((to, index): Gap => ({ from: taken[index], to }))
      .reduce<Gap | undefined>(
        (widestYet, gap) =>
          widestYet && widestYet.to - widestYet.from >= gap.to - gap.from
            ? widestYet
            : gap,
        undefined,
      );

    return widest && nearestHalfHour((widest.from + widest.to) / 2);
  }

  private static besideOnlyMeal(minutes: number): string {
    const later = minutes + AWAY_FROM_ONLY_MEAL;

    return timeAt(
      later > LATEST_AFTER_ONLY_MEAL ? minutes - AWAY_FROM_ONLY_MEAL : later,
    );
  }

  private static minutesOf(time: string): number {
    return MEAL_TIMES.indexOf(time) * QUARTER_HOUR;
  }
}
