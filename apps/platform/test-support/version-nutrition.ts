import type {
  NutritionAlternative,
  NutritionItem,
  VersionNutrition,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** The reading of a version whose only nutrition is its notes. */
export function notesOnlyNutrition(notes: string): VersionNutrition {
  return {
    targets: null,
    phaseCalorieChanges: {
      menstrual: 0,
      follicular: 0,
      ovulatory: 0,
      luteal: 0,
    },
    cycle: null,
    mealWeek: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    phaseExtras: { menstrual: [], follicular: [], ovulatory: [], luteal: [] },
    notes,
  };
}

export const TUNA_RICE_BOWL: NutritionAlternative = {
  id: "tuna-bowl",
  name: "Tuna rice bowl",
  icon: null,
  minutes: 20,
  calories: 638,
};

export const TURKEY_WRAP: NutritionAlternative = {
  id: "turkey-wrap",
  name: "Turkey wrap",
  icon: null,
  minutes: 15,
  calories: 644,
};

/** Chicken pilaf, 596 kcal in 35 minutes, offered with Tuna rice bowl (638 kcal, 20 min) and Turkey wrap (644 kcal, 15 min). */
export const SWAPPABLE_PILAF = {
  id: "pilaf",
  kind: "recipe",
  name: "Chicken pilaf",
  icon: null,
  minutes: 35,
  calories: 596,
  alternatives: [TUNA_RICE_BOWL, TURKEY_WRAP],
} satisfies NutritionItem;

const APPLE: NutritionItem = {
  kind: "food",
  name: "Apple",
  icon: "apple",
  grams: 92,
  calories: 48,
};

/** Targets of 2,140 kcal and, every day, a 12:30 Lunch of the items; the swappable Chicken pilaf and an Apple, 644 kcal, unless others are given. */
export function everyDayLunchNutrition(
  items: NutritionItem[] = [SWAPPABLE_PILAF, APPLE],
): VersionNutrition {
  const lunch = {
    id: "lunch",
    name: "Lunch",
    time: "12:30",
    calories: items.reduce((sum, { calories }) => sum + calories, 0),
    items,
  };

  return {
    ...notesOnlyNutrition(""),
    targets: {
      dailyCalories: 2140,
      macroShares: { protein: 30, carbs: 40, fat: 30 },
    },
    mealWeek: {
      mon: [lunch],
      tue: [lunch],
      wed: [lunch],
      thu: [lunch],
      fri: [lunch],
      sat: [lunch],
      sun: [lunch],
    },
  };
}
