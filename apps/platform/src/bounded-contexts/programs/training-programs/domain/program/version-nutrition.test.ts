import { describe, expect, it } from "vitest";

import { NO_CALORIE_CHANGES } from "./cycle-phase-targets";
import { DailyTargetsCalculation, type DailyTargets } from "./daily-targets";
import {
  type FilledMeal,
  type PhaseExtra,
  type PlacedAlternative,
  type PlacedFood,
  type PlacedRecipe,
} from "./meal-filling";
import { type MealPlan } from "./meal-plan";
import { MealTotals } from "./meal-totals";
import { type Nutrition, type ProgramContent } from "./program-content";
import { VersionNutritionReading } from "./version-nutrition";

const NO_MEALS = {
  mon: [],
  tue: [],
  wed: [],
  thu: [],
  fri: [],
  sat: [],
  sun: [],
};

const NO_EXTRAS = { menstrual: [], follicular: [], ovulatory: [], luteal: [] };

const OATS: PlacedRecipe = {
  id: "item-oats",
  kind: "recipe",
  recipeId: "overnight-oats",
  name: "Overnight oats",
  icon: "bowl",
  prepMinutes: 10,
  cookMinutes: 25,
  instructions: "Soak the oats overnight.",
  ingredients: [
    {
      foodId: "rolled-oats",
      name: "Rolled oats",
      grams: 60,
      method: "raw",
      per100g: { kcal: 379, protein: 13.2, carb: 67.7, fat: 6.5 },
    },
    {
      foodId: "whole-milk",
      name: "Whole milk",
      grams: 200,
      method: "raw",
      per100g: { kcal: 64, protein: 3.3, carb: 4.7, fat: 3.6 },
    },
  ],
};

const APPLE: PlacedFood = {
  id: "item-apple",
  kind: "food",
  foodId: "apple",
  name: "Apple",
  icon: "fruit",
  grams: 92,
  per100g: { kcal: 52, protein: 0.3, carb: 14, fat: 0.2 },
};

const SALMON: PlacedFood = {
  id: "item-salmon",
  kind: "food",
  foodId: "salmon",
  name: "Salmon",
  icon: "fish",
  grams: 150,
  per100g: { kcal: 208, protein: 20, carb: 0, fat: 13 },
};

function halfCalorieFood(id: string): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: id,
    name: id,
    icon: "fruit",
    grams: 50,
    per100g: { kcal: 21, protein: 0, carb: 0, fat: 0 },
  };
}

function contentWith(
  nutrition: Nutrition | undefined,
  nutritionNotes = "",
): ProgramContent {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks: [] },
    nutritionNotes,
    lifestyleNotes: "Sleep eight hours.",
    ...(nutrition && { nutrition }),
  };
}

function targetsAt(dailyCalories: number | null): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    weightKg: 70.6,
    heightCm: 168,
    ageYears: 34,
    gender: "female",
    activityLevel: "Active",
  });

  return calculation.withDailyCalories(
    calculation.shown(undefined),
    dailyCalories,
  );
}

function threeMealsHolding(filledMeals?: FilledMeal[]): MealPlan {
  return {
    meals: [
      { id: "breakfast", name: "Breakfast", time: "08:00" },
      { id: "lunch", name: "Lunch", time: "12:30" },
      { id: "dinner", name: "Dinner", time: "19:30" },
    ],
    ...(filledMeals && { filledMeals }),
  };
}

describe("VersionNutritionReading targets", () => {
  it("reads the daily calories and the macro percentages, and nothing else of the daily targets", () => {
    // arrange
    const dailyTargets: DailyTargets = {
      ...targetsAt(2340),
      macroShares: { protein: 25, carbs: 45, fat: 30 },
    };

    // act
    const reading = VersionNutritionReading.of(contentWith({ dailyTargets }));

    // assert
    expect(reading).toEqual({
      targets: {
        dailyCalories: 2340,
        macroShares: { protein: 25, carbs: 45, fat: 30 },
      },
      phaseCalorieChanges: NO_CALORIE_CHANGES,
      cycle: null,
      mealWeek: NO_MEALS,
      phaseExtras: NO_EXTRAS,
      notes: "",
    });
  });

  it("reads no targets while the daily calories are not set", () => {
    // arrange
    const content = contentWith(
      { dailyTargets: targetsAt(null) },
      "Eat slowly.",
    );

    // act
    const reading = VersionNutritionReading.of(content);

    // assert
    expect(reading?.targets).toBeNull();
  });
});

describe("VersionNutritionReading meal week", () => {
  it("lists each weekday's meals that hold food, in the meal list's time order, with each item's calories and the meal's sum", () => {
    // arrange
    const mealPlan = threeMealsHolding([
      { day: "thu", mealId: "dinner", items: [SALMON] },
      { day: "thu", mealId: "breakfast", items: [OATS, APPLE] },
      { day: "mon", mealId: "lunch", items: [APPLE] },
    ]);

    // act
    const reading = VersionNutritionReading.of(contentWith({ mealPlan }));

    // assert
    expect(reading?.mealWeek).toEqual({
      ...NO_MEALS,
      mon: [
        {
          id: "lunch",
          name: "Lunch",
          time: "12:30",
          calories: 48,
          items: [
            {
              kind: "food",
              name: "Apple",
              icon: "fruit",
              grams: 92,
              calories: 48,
            },
          ],
        },
      ],
      thu: [
        {
          id: "breakfast",
          name: "Breakfast",
          time: "08:00",
          calories: 403,
          items: [
            {
              id: "item-oats",
              kind: "recipe",
              name: "Overnight oats",
              icon: "bowl",
              minutes: 35,
              calories: 355,
              alternatives: [],
            },
            {
              kind: "food",
              name: "Apple",
              icon: "fruit",
              grams: 92,
              calories: 48,
            },
          ],
        },
        {
          id: "dinner",
          name: "Dinner",
          time: "19:30",
          calories: 312,
          items: [
            {
              kind: "food",
              name: "Salmon",
              icon: "fish",
              grams: 150,
              calories: 312,
            },
          ],
        },
      ],
    });
  });

  it("gives each item the calories the coach's builder shows for it", () => {
    // arrange
    const mealPlan = threeMealsHolding([
      { day: "thu", mealId: "breakfast", items: [OATS, APPLE] },
    ]);

    // act
    const reading = VersionNutritionReading.of(contentWith({ mealPlan }));

    // assert
    const calories = reading?.mealWeek.thu[0].items.map(
      (item) => item.calories,
    );
    expect(calories).toEqual([
      MealTotals.ofItem(OATS).kcal,
      MealTotals.ofItem(APPLE).kcal,
    ]);
  });

  it("adds a meal up from its items' whole calories, not from their exact ones", () => {
    // arrange
    const mealPlan = threeMealsHolding([
      {
        day: "tue",
        mealId: "lunch",
        items: [halfCalorieFood("first"), halfCalorieFood("second")],
      },
    ]);

    // act
    const reading = VersionNutritionReading.of(contentWith({ mealPlan }));

    // assert
    expect(reading?.mealWeek.tue[0].calories).toBe(22);
  });

  it("reads a recipe without an icon or a time as it is", () => {
    // arrange
    const recipe: PlacedRecipe = {
      ...OATS,
      icon: null,
      prepMinutes: 0,
      cookMinutes: 0,
    };
    const mealPlan = threeMealsHolding([
      { day: "fri", mealId: "breakfast", items: [recipe] },
    ]);

    // act
    const reading = VersionNutritionReading.of(contentWith({ mealPlan }));

    // assert
    expect(reading?.mealWeek.fri[0].items).toEqual([
      {
        id: "item-oats",
        kind: "recipe",
        name: "Overnight oats",
        icon: null,
        minutes: 0,
        calories: 355,
        alternatives: [],
      },
    ]);
  });

  it("leaves out a stored meal that holds no item", () => {
    // arrange
    const mealPlan = threeMealsHolding([
      { day: "wed", mealId: "lunch", items: [] },
      { day: "wed", mealId: "dinner", items: [SALMON] },
    ]);

    // act
    const reading = VersionNutritionReading.of(contentWith({ mealPlan }));

    // assert
    expect(reading?.mealWeek.wed.map((meal) => meal.name)).toEqual(["Dinner"]);
  });
});

describe("VersionNutritionReading alternatives", () => {
  const { ingredients } = OATS;
  const MILK_BOWL: PlacedAlternative = {
    ...OATS,
    id: "alternative-milk",
    recipeId: "milk-bowl",
    name: "Milk bowl",
    icon: null,
    prepMinutes: 5,
    cookMinutes: 0,
    ingredients: [ingredients[1]],
  };
  const DRY_OATS: PlacedAlternative = {
    ...OATS,
    id: "alternative-dry",
    recipeId: "dry-oats",
    name: "Dry oats",
    icon: "grain",
    prepMinutes: 2,
    cookMinutes: 6,
    ingredients: [ingredients[0]],
  };
  const TOASTED_OATS: PlacedAlternative = {
    ...DRY_OATS,
    id: "alternative-toasted",
    recipeId: "toasted-oats",
  };
  const CONTENT = contentWith({
    mealPlan: threeMealsHolding([
      {
        day: "mon",
        mealId: "breakfast",
        items: [
          { ...OATS, alternatives: [MILK_BOWL, TOASTED_OATS, DRY_OATS] },
          APPLE,
        ],
      },
    ]),
  });

  it("lists none when nothing says which are offered", () => {
    // act
    const reading = VersionNutritionReading.of(CONTENT);

    // assert
    expect(reading?.mealWeek.mon[0].items[0]).toMatchObject({
      id: "item-oats",
      alternatives: [],
    });
  });

  it("lists the offered ones in the coach's order, without counting them in the meal's calories", () => {
    // arrange
    const offered = new Set(["alternative-dry", "alternative-milk"]);

    // act
    const reading = VersionNutritionReading.of(CONTENT, offered);

    // assert
    const [breakfast] = reading?.mealWeek.mon ?? [];
    expect(breakfast.calories).toBe(403);
    expect(breakfast.items[0]).toEqual({
      id: "item-oats",
      kind: "recipe",
      name: "Overnight oats",
      icon: "bowl",
      minutes: 35,
      calories: 355,
      alternatives: [
        {
          id: "alternative-milk",
          name: "Milk bowl",
          icon: null,
          minutes: 5,
          calories: 128,
        },
        {
          id: "alternative-dry",
          name: "Dry oats",
          icon: "grain",
          minutes: 8,
          calories: 227,
        },
      ],
    });
  });
});

describe("VersionNutritionReading phase extras", () => {
  const SNACK: PhaseExtra = {
    id: "extra-snack",
    phase: "luteal",
    name: "Extra snack",
    time: "21:00",
    items: [APPLE],
  };

  const LUTEAL_UP_IN_A_KNOWN_CYCLE: Nutrition = {
    dailyTargets: targetsAt(2140),
    cyclePhases: {
      calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 200 },
      publishedCycle: {
        cycleMode: "adapted",
        lastPeriodStart: "2027-02-20",
        cycleLengthDays: 28,
      },
    },
  };

  function extrasRead(
    phaseExtras: PhaseExtra[],
    nutrition = LUTEAL_UP_IN_A_KNOWN_CYCLE,
  ) {
    const mealPlan = {
      ...threeMealsHolding([{ day: "mon", mealId: "lunch", items: [APPLE] }]),
      phaseExtras,
    };

    return VersionNutritionReading.of(contentWith({ ...nutrition, mealPlan }))
      ?.phaseExtras;
  }

  it("reads an extra like a meal, under its phase", () => {
    // act
    const extras = extrasRead([SNACK]);

    // assert
    expect(extras).toEqual({
      ...NO_EXTRAS,
      luteal: [
        {
          id: "extra-snack",
          name: "Extra snack",
          time: "21:00",
          calories: 48,
          items: [
            {
              kind: "food",
              name: "Apple",
              icon: "fruit",
              grams: 92,
              calories: 48,
            },
          ],
        },
      ],
    });
  });

  it("lists no alternatives under an extra's recipe, even when they are offered", () => {
    // arrange
    const alternative: PlacedAlternative = { ...OATS, id: "alternative-oats" };
    const extra: PhaseExtra = {
      ...SNACK,
      items: [{ ...OATS, alternatives: [alternative] }],
    };
    const content = contentWith({
      ...LUTEAL_UP_IN_A_KNOWN_CYCLE,
      mealPlan: { ...threeMealsHolding([]), phaseExtras: [extra] },
    });

    // act
    const reading = VersionNutritionReading.of(
      content,
      new Set([alternative.id]),
    );

    // assert
    expect(reading?.phaseExtras.luteal[0].items[0]).toMatchObject({
      id: "item-oats",
      alternatives: [],
    });
  });

  it("lists a phase's extras in time order and leaves out one without items", () => {
    // act
    const extras = extrasRead([
      SNACK,
      { ...SNACK, id: "extra-empty", time: "16:00", items: [] },
      { ...SNACK, id: "extra-early", time: "07:00" },
    ]);

    // assert
    expect(extras?.luteal.map(({ id }) => id)).toEqual([
      "extra-early",
      "extra-snack",
    ]);
  });

  it.each<[string, Nutrition]>([
    [
      "whose change lowers the calories",
      {
        ...LUTEAL_UP_IN_A_KNOWN_CYCLE,
        cyclePhases: {
          ...LUTEAL_UP_IN_A_KNOWN_CYCLE.cyclePhases,
          calorieChanges: { ...NO_CALORIE_CHANGES, luteal: -100 },
        },
      },
    ],
    [
      "whose change takes the calories out of range",
      {
        ...LUTEAL_UP_IN_A_KNOWN_CYCLE,
        cyclePhases: {
          ...LUTEAL_UP_IN_A_KNOWN_CYCLE.cyclePhases,
          calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 7860 },
        },
      },
    ],
    [
      "of a version published in general mode",
      {
        ...LUTEAL_UP_IN_A_KNOWN_CYCLE,
        cyclePhases: {
          calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 200 },
          publishedCycle: {
            cycleMode: "general",
            lastPeriodStart: null,
            cycleLengthDays: null,
          },
        },
      },
    ],
    [
      "of a version without daily calories",
      { cyclePhases: LUTEAL_UP_IN_A_KNOWN_CYCLE.cyclePhases },
    ],
    [
      "of a version without cycle phases",
      { dailyTargets: LUTEAL_UP_IN_A_KNOWN_CYCLE.dailyTargets },
    ],
  ])("leaves out the extras of a phase %s", (_case, nutrition) => {
    // act
    const extras = extrasRead([SNACK], nutrition);

    // assert
    expect(extras).toEqual(NO_EXTRAS);
  });

  it("reads four empty lists for a version without extras", () => {
    // arrange
    const mealPlan = threeMealsHolding([
      { day: "mon", mealId: "lunch", items: [APPLE] },
    ]);

    // act
    const reading = VersionNutritionReading.of(contentWith({ mealPlan }));

    // assert
    expect(reading?.phaseExtras).toEqual(NO_EXTRAS);
  });
});

describe("VersionNutritionReading cycle and phase calorie changes", () => {
  const calorieChanges = {
    menstrual: -100,
    follicular: 0,
    ovulatory: 0,
    luteal: 200,
  };

  it("reads the phase calorie changes and the cycle the version was published with", () => {
    // arrange
    const content = contentWith({
      dailyTargets: targetsAt(2140),
      cyclePhases: {
        calorieChanges,
        correctedCycle: { lastPeriodStart: "2027-01-03", cycleLengthDays: 31 },
        publishedCycle: {
          cycleMode: "adapted",
          lastPeriodStart: "2027-02-20",
          cycleLengthDays: 28,
        },
      },
    });

    // act
    const reading = VersionNutritionReading.of(content);

    // assert
    expect(reading?.phaseCalorieChanges).toEqual(calorieChanges);
    expect(reading?.cycle).toEqual({
      lastPeriodStart: "2027-02-20",
      cycleLengthDays: 28,
    });
  });

  it.each([
    [
      "in general mode",
      {
        cycleMode: "general" as const,
        lastPeriodStart: null,
        cycleLengthDays: null,
      },
    ],
    [
      "without a known last period",
      {
        cycleMode: "adapted" as const,
        lastPeriodStart: null,
        cycleLengthDays: 28,
      },
    ],
    [
      "without a known cycle length",
      {
        cycleMode: "adapted" as const,
        lastPeriodStart: "2027-02-20",
        cycleLengthDays: null,
      },
    ],
  ])("reads no cycle for a version published %s", (_case, publishedCycle) => {
    // arrange
    const content = contentWith({
      dailyTargets: targetsAt(2140),
      cyclePhases: { calorieChanges, publishedCycle },
    });

    // act
    const reading = VersionNutritionReading.of(content);

    // assert
    expect(reading?.cycle).toBeNull();
  });

  it("reads no cycle from a correction that was never published", () => {
    // arrange
    const content = contentWith({
      dailyTargets: targetsAt(2140),
      cyclePhases: {
        calorieChanges,
        correctedCycle: { lastPeriodStart: "2027-01-03", cycleLengthDays: 31 },
      },
    });

    // act
    const reading = VersionNutritionReading.of(content);

    // assert
    expect(reading?.cycle).toBeNull();
  });
});

describe("VersionNutritionReading of a version with one part only", () => {
  it("reads targets only", () => {
    // arrange
    const content = contentWith({
      dailyTargets: targetsAt(2340),
      mealPlan: threeMealsHolding(),
    });

    // act
    const reading = VersionNutritionReading.of(content);

    // assert
    expect(reading).toEqual({
      targets: {
        dailyCalories: 2340,
        macroShares: { protein: 30, carbs: 40, fat: 30 },
      },
      phaseCalorieChanges: NO_CALORIE_CHANGES,
      cycle: null,
      mealWeek: NO_MEALS,
      phaseExtras: NO_EXTRAS,
      notes: "",
    });
  });

  it("reads notes only, trimmed, also when the version has no nutrition part", () => {
    // arrange
    const content = contentWith(undefined, "  Drink water with every meal.\n");

    // act
    const reading = VersionNutritionReading.of(content);

    // assert
    expect(reading).toEqual({
      targets: null,
      phaseCalorieChanges: NO_CALORIE_CHANGES,
      cycle: null,
      mealWeek: NO_MEALS,
      phaseExtras: NO_EXTRAS,
      notes: "Drink water with every meal.",
    });
  });

  it("reads meals only", () => {
    // arrange
    const mealPlan = threeMealsHolding([
      { day: "sun", mealId: "dinner", items: [SALMON] },
    ]);

    // act
    const reading = VersionNutritionReading.of(contentWith({ mealPlan }));

    // assert
    expect(reading?.targets).toBeNull();
    expect(reading?.notes).toBe("");
    expect(reading?.mealWeek.sun.map((meal) => meal.name)).toEqual(["Dinner"]);
  });
});

describe("VersionNutritionReading of a version without nutrition", () => {
  it.each<[string, Nutrition | undefined]>([
    ["no nutrition part", undefined],
    ["an empty nutrition part", {}],
    ["a meal list with no food", { mealPlan: threeMealsHolding() }],
    [
      "a meal list whose filled meals are none",
      { mealPlan: threeMealsHolding([]) },
    ],
    [
      "a stored meal that holds no item",
      {
        mealPlan: threeMealsHolding([
          { day: "wed", mealId: "lunch", items: [] },
        ]),
      },
    ],
    [
      "phase calorie changes without daily calories",
      {
        cyclePhases: {
          calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 200 },
          publishedCycle: {
            cycleMode: "adapted",
            lastPeriodStart: "2027-02-20",
            cycleLengthDays: 28,
          },
        },
      },
    ],
    [
      "macro percentages without daily calories",
      { dailyTargets: targetsAt(null) },
    ],
  ])("reads nothing for %s and blank notes", (_case, nutrition) => {
    // arrange
    const content = contentWith(nutrition, " \n ");

    // act
    const reading = VersionNutritionReading.of(content);

    // assert
    expect(reading).toBeNull();
  });
});

describe("VersionNutritionReading and the coach's working figures", () => {
  it("carries no body facts, formula, maintenance, ingredients or instructions", () => {
    // arrange
    const calculation = new DailyTargetsCalculation({
      weightKg: 70.6,
      heightCm: 168,
      ageYears: 34,
      gender: "female",
      activityLevel: "Active",
    });
    const dailyTargets = calculation.withAdjustment(
      calculation.withOwnFormula(calculation.shown(undefined), {
        formulaId: "formula-1",
        name: "Katch",
        weightMultiplier: 10,
        heightMultiplier: 6.25,
        ageMultiplier: -5,
        constant: -161,
      }),
      -10,
    );
    const content = contentWith(
      {
        dailyTargets,
        mealPlan: threeMealsHolding([
          { day: "thu", mealId: "breakfast", items: [OATS, APPLE] },
        ]),
      },
      "Eat slowly.",
    );

    // act
    const wire = JSON.stringify(VersionNutritionReading.of(content));

    // assert
    expect(dailyTargets.maintenanceKcal).not.toBeNull();
    expect(Object.keys(JSON.parse(wire).targets)).toEqual([
      "dailyCalories",
      "macroShares",
    ]);
    for (const kept of [
      '"facts"',
      "weightKg",
      "formula",
      "Katch",
      "maintenanceKcal",
      "restingRateKcal",
      "adjustmentPercent",
      "activityLevel",
      "ingredients",
      "Rolled oats",
      "per100g",
      "instructions",
      "Soak the oats overnight.",
      "Sleep eight hours.",
    ]) {
      expect(wire).not.toContain(kept);
    }
  });
});
