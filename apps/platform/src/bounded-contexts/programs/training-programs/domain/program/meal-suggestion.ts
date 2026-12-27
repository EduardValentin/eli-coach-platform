import { nearestHalfHour, type MealPlan } from "./meal-plan";

export type MealHabits = {
  /** 4 stands for four or more. */
  mainMeals: 1 | 2 | 3 | 4;
  /** 3 stands for three or more. */
  snacks: 0 | 1 | 2 | 3;
  firstMeal: "before-7" | "7-to-9" | "9-to-11" | "after-11" | "skipped";
  lastMeal: "before-18" | "18-to-20" | "20-to-22" | "after-22";
};

type TimedName = { name: string; minutes: number };

type MainMealNames = { usual: string[]; lateStart: string[] };

const HOUR = 60;

const FIRST_MEAL_MINUTES: Record<MealHabits["firstMeal"], number> = {
  "before-7": 6.5 * HOUR,
  "7-to-9": 8 * HOUR,
  "9-to-11": 10 * HOUR,
  "after-11": 12 * HOUR,
  skipped: 12 * HOUR,
};

const LAST_MEAL_MINUTES: Record<MealHabits["lastMeal"], number> = {
  "before-18": 17.5 * HOUR,
  "18-to-20": 19 * HOUR,
  "20-to-22": 21 * HOUR,
  "after-22": 22.5 * HOUR,
};

const LATE_STARTS: readonly MealHabits["firstMeal"][] = ["after-11", "skipped"];

const MAIN_MEAL_NAMES: Record<MealHabits["mainMeals"], MainMealNames> = {
  1: { usual: ["Dinner"], lateStart: ["Dinner"] },
  2: { usual: ["Breakfast", "Dinner"], lateStart: ["Lunch", "Dinner"] },
  3: {
    usual: ["Breakfast", "Lunch", "Dinner"],
    lateStart: ["Lunch", "Afternoon meal", "Dinner"],
  },
  4: {
    usual: ["Breakfast", "Lunch", "Afternoon meal", "Dinner"],
    lateStart: ["Lunch", "Afternoon meal", "Dinner", "Evening meal"],
  },
};

const WITHOUT_HABITS: readonly TimedName[] = [
  { name: "Breakfast", minutes: 8 * HOUR },
  { name: "Lunch", minutes: 12.5 * HOUR },
  { name: "Dinner", minutes: 19.5 * HOUR },
];

type MealSuggestionOptions = { newId: () => string };

/** The meals a client's list starts from: worked out from her onboarding answers, else breakfast, lunch and dinner. */
export class MealSuggestion {
  constructor(private readonly options: MealSuggestionOptions) {}

  mealsFor(habits: MealHabits | null): MealPlan {
    const timed =
      habits === null ? WITHOUT_HABITS : MealSuggestion.timedFor(habits);

    return {
      meals: [...timed]
        .sort((earlier, later) => earlier.minutes - later.minutes)
        .map(({ name, minutes }) => ({
          id: this.options.newId(),
          name,
          time: nearestHalfHour(minutes),
        })),
    };
  }

  private static timedFor(habits: MealHabits): TimedName[] {
    const mains = MealSuggestion.mainMealsOf(habits);
    const snacks = MealSuggestion.snackMinutes(
      habits,
      mains.map((main) => main.minutes),
    );

    return [
      ...mains,
      ...snacks.map((minutes, index) => ({
        name: snacks.length === 1 ? "Snack" : `Snack ${index + 1}`,
        minutes,
      })),
    ];
  }

  private static mainMealsOf({
    mainMeals,
    firstMeal,
    lastMeal,
  }: MealHabits): TimedName[] {
    const first = FIRST_MEAL_MINUTES[firstMeal];
    const last = LAST_MEAL_MINUTES[lastMeal];
    const names =
      MAIN_MEAL_NAMES[mainMeals][
        LATE_STARTS.includes(firstMeal) ? "lateStart" : "usual"
      ];

    return names.map((name, index): TimedName => ({
      name,
      minutes:
        names.length === 1
          ? last
          : first + (index * (last - first)) / (names.length - 1),
    }));
  }

  /** In time order. Between main meals the last gap is filled first, one snack per gap, then round again. */
  private static snackMinutes(
    { snacks, firstMeal }: MealHabits,
    mains: number[],
  ): number[] {
    if (mains.length === 1) {
      const first = FIRST_MEAL_MINUTES[firstMeal];

      return Array.from(
        { length: snacks },
        (_, snack) => first + (snack * (mains[0] - first)) / snacks,
      );
    }

    const gaps = mains.length - 1;
    const gapOfEachSnack = Array.from(
      { length: snacks },
      (_, snack) => gaps - 1 - (snack % gaps),
    );

    return mains.slice(1).flatMap((to, gap) => {
      const from = mains[gap];
      const held = gapOfEachSnack.filter((other) => other === gap).length;

      return Array.from(
        { length: held },
        (_, place) => from + ((place + 1) * (to - from)) / (held + 1),
      );
    });
  }
}
