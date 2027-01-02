import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";
import {
  type CycleDetails,
  type CyclePhase,
  type CyclePhasePort,
} from "./cycle-phase-port";
import {
  NO_CALORIE_CHANGES,
  type PhaseCalorieChanges,
} from "./cycle-phase-targets";
import { DayNutritionReading } from "./day-nutrition";
import { type RecipeSwap } from "./recipe-swap";
import {
  type NutritionAlternative,
  type NutritionItem,
  type NutritionMeal,
  type VersionNutrition,
} from "./version-nutrition";

const CYCLE: CycleDetails = {
  lastPeriodStart: "2027-02-20",
  cycleLengthDays: 28,
};
const LUTEAL_UP_200: PhaseCalorieChanges = {
  ...NO_CALORIE_CHANGES,
  luteal: 200,
};
const THURSDAY = CalendarDay.of(2027, 3, 11);

function mealNamed(name: string): NutritionMeal {
  return {
    id: name.toLowerCase(),
    name,
    time: "12:30",
    calories: 48,
    items: [
      { kind: "food", name: "Apple", icon: "fruit", grams: 92, calories: 48 },
    ],
  };
}

function nutritionWith(changes: Partial<VersionNutrition>): VersionNutrition {
  return {
    targets: {
      dailyCalories: 2140,
      macroShares: { protein: 30, carbs: 40, fat: 30 },
    },
    phaseCalorieChanges: NO_CALORIE_CHANGES,
    cycle: null,
    mealWeek: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    phaseExtras: { menstrual: [], follicular: [], ovulatory: [], luteal: [] },
    notes: "",
    ...changes,
  };
}

function portGiving(phase: CyclePhase | null): CyclePhasePort {
  return {
    cycleDayOn: (details) => (details && phase ? { day: 20, phase } : null),
  };
}

describe("DayNutritionReading meals", () => {
  const nutrition = nutritionWith({
    mealWeek: {
      mon: [mealNamed("Monday lunch")],
      tue: [],
      wed: [],
      thu: [mealNamed("Thursday breakfast"), mealNamed("Thursday dinner")],
      fri: [],
      sat: [],
      sun: [],
    },
  });

  it.each([
    ["Thursday 11 March", CalendarDay.of(2027, 3, 11)],
    ["the Thursday a week later", CalendarDay.of(2027, 3, 18)],
    ["a Thursday before the plan began", CalendarDay.of(2026, 12, 31)],
  ])("reads Thursday's meals on %s", (_case, day) => {
    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      day,
      portGiving(null),
    );

    // assert
    expect(reading.meals.map((meal) => meal.name)).toEqual([
      "Thursday breakfast",
      "Thursday dinner",
    ]);
  });

  it("reads Monday's meals on a Monday and none on a day that holds none", () => {
    // arrange
    const monday = CalendarDay.of(2027, 3, 15);
    const tuesday = CalendarDay.of(2027, 3, 16);

    // act
    const onMonday = DayNutritionReading.on(
      { nutrition, swaps: [] },
      monday,
      portGiving(null),
    );
    const onTuesday = DayNutritionReading.on(
      { nutrition, swaps: [] },
      tuesday,
      portGiving(null),
    );

    // assert
    expect(onMonday.meals).toEqual([mealNamed("Monday lunch")]);
    expect(onTuesday.meals).toEqual([]);
  });
});

describe("DayNutritionReading recipe swaps", () => {
  const SWAP_MONDAY = CalendarDay.of(2026, 12, 28);
  const NEXT_MONDAY = CalendarDay.of(2027, 1, 4);
  const CURRY: NutritionAlternative = {
    id: "curry",
    name: "Chickpea curry",
    icon: "pot",
    minutes: 40,
    calories: 638,
  };
  const TOAST: NutritionAlternative = {
    id: "toast",
    name: "Avocado toast",
    icon: null,
    minutes: 10,
    calories: 320,
  };
  const PILAF: NutritionItem = {
    id: "pilaf",
    kind: "recipe",
    name: "Chicken pilaf",
    icon: "rice",
    minutes: 35,
    calories: 596,
    alternatives: [CURRY],
  };
  const OATS: NutritionItem = {
    id: "oats",
    kind: "recipe",
    name: "Overnight oats",
    icon: null,
    minutes: 5,
    calories: 400,
    alternatives: [TOAST],
  };
  const APPLE: NutritionItem = {
    kind: "food",
    name: "Apple",
    icon: "fruit",
    grams: 92,
    calories: 48,
  };
  const PILAF_AS_PLANNED = { ...PILAF, swappedFrom: null };
  const CURRY_FOR_PILAF = {
    ...CURRY,
    kind: "recipe",
    alternatives: [],
    swappedFrom: {
      placedRecipeId: "pilaf",
      name: "Chicken pilaf",
      calories: 596,
    },
  };
  const PILAF_TO_CURRY: RecipeSwap = {
    day: "2026-12-28",
    placedRecipeId: "pilaf",
    alternativeId: "curry",
  };
  const OATS_TO_TOAST: RecipeSwap = {
    day: "2026-12-28",
    placedRecipeId: "oats",
    alternativeId: "toast",
  };

  function mondayLunchOf(...items: NutritionItem[]): VersionNutrition {
    const planned = nutritionWith({});

    return {
      ...planned,
      mealWeek: {
        ...planned.mealWeek,
        mon: [
          {
            id: "lunch",
            name: "Lunch",
            time: "12:30",
            calories: items.reduce((sum, { calories }) => sum + calories, 0),
            items,
          },
        ],
      },
    };
  }

  it("shows the alternative and the recipe it replaced on the swap's date, with the meal's calories from 644 to 686", () => {
    // arrange
    const version = {
      nutrition: mondayLunchOf(PILAF, APPLE),
      swaps: [PILAF_TO_CURRY],
    };

    // act
    const { meals } = DayNutritionReading.on(
      version,
      SWAP_MONDAY,
      portGiving(null),
    );

    // assert
    expect(meals).toEqual([
      {
        id: "lunch",
        name: "Lunch",
        time: "12:30",
        calories: 686,
        items: [CURRY_FOR_PILAF, APPLE],
      },
    ]);
  });

  it("shows the plan on the Monday after the swap's date", () => {
    // arrange
    const version = {
      nutrition: mondayLunchOf(PILAF, APPLE),
      swaps: [PILAF_TO_CURRY],
    };

    // act
    const { meals } = DayNutritionReading.on(
      version,
      NEXT_MONDAY,
      portGiving(null),
    );

    // assert
    expect(meals).toMatchObject([
      { calories: 644, items: [PILAF_AS_PLANNED, APPLE] },
    ]);
  });

  it("keeps the day's targets and phase the same with a swap as without it", () => {
    // arrange
    const nutrition = {
      ...mondayLunchOf(PILAF, APPLE),
      cycle: CYCLE,
      phaseCalorieChanges: LUTEAL_UP_200,
    };

    // act
    const swapped = DayNutritionReading.on(
      { nutrition, swaps: [PILAF_TO_CURRY] },
      SWAP_MONDAY,
      portGiving("luteal"),
    );
    const planned = DayNutritionReading.on(
      { nutrition, swaps: [] },
      SWAP_MONDAY,
      portGiving("luteal"),
    );

    // assert
    expect(swapped.targets).toEqual(planned.targets);
    expect(swapped.targets?.calories).toBe(2340);
    expect(swapped.phase).toBe("luteal");
  });

  it.each([
    [
      "an alternative the recipe does not offer",
      { ...PILAF_TO_CURRY, alternativeId: "toast" },
    ],
    [
      "a recipe the day does not hold",
      { ...PILAF_TO_CURRY, placedRecipeId: "oats" },
    ],
  ])("ignores a swap naming %s", (_case, swap) => {
    // arrange
    const version = { nutrition: mondayLunchOf(PILAF, APPLE), swaps: [swap] };

    // act
    const { meals } = DayNutritionReading.on(
      version,
      SWAP_MONDAY,
      portGiving(null),
    );

    // assert
    expect(meals).toMatchObject([
      { calories: 644, items: [PILAF_AS_PLANNED, APPLE] },
    ]);
  });

  it("applies the swaps of two recipes on one date, each on its own", () => {
    // arrange
    const version = {
      nutrition: mondayLunchOf(PILAF, OATS),
      swaps: [OATS_TO_TOAST, PILAF_TO_CURRY],
    };

    // act
    const { meals } = DayNutritionReading.on(
      version,
      SWAP_MONDAY,
      portGiving(null),
    );

    // assert
    expect(meals).toMatchObject([
      {
        calories: 958,
        items: [
          CURRY_FOR_PILAF,
          { id: "toast", swappedFrom: { placedRecipeId: "oats" } },
        ],
      },
    ]);
  });
});

describe("DayNutritionReading targets", () => {
  it("gives 2,340 kcal at 30, 40 and 30 as 176 g, 234 g and 78 g", () => {
    // arrange
    const nutrition = nutritionWith({
      targets: {
        dailyCalories: 2340,
        macroShares: { protein: 30, carbs: 40, fat: 30 },
      },
    });

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving(null),
    );

    // assert
    expect(reading.targets).toEqual({
      calories: 2340,
      protein: 176,
      carbs: 234,
      fat: 78,
    });
    expect(reading.phase).toBeNull();
  });

  it("gives no targets and no phase for a version without daily calories", () => {
    // arrange
    const nutrition = nutritionWith({
      targets: null,
      cycle: CYCLE,
      phaseCalorieChanges: LUTEAL_UP_200,
    });

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving("luteal"),
    );

    // assert
    expect(reading.targets).toBeNull();
    expect(reading.phase).toBeNull();
  });
});

describe("DayNutritionReading in a cycle phase", () => {
  const adapted = nutritionWith({
    cycle: CYCLE,
    phaseCalorieChanges: { ...LUTEAL_UP_200, menstrual: -100 },
  });

  it("raises 2,140 kcal by the luteal 200 to 2,340 and works the macros out again", () => {
    // act
    const reading = DayNutritionReading.on(
      { nutrition: adapted, swaps: [] },
      THURSDAY,
      portGiving("luteal"),
    );

    // assert
    expect(reading).toEqual({
      targets: { calories: 2340, protein: 176, carbs: 234, fat: 78 },
      phase: "luteal",
      meals: [],
    });
  });

  it("lowers the calories by a phase's negative change", () => {
    // act
    const reading = DayNutritionReading.on(
      { nutrition: adapted, swaps: [] },
      THURSDAY,
      portGiving("menstrual"),
    );

    // assert
    expect(reading.targets).toEqual({
      calories: 2040,
      protein: 153,
      carbs: 204,
      fat: 68,
    });
    expect(reading.phase).toBe("menstrual");
  });

  it("names a phase whose own change is 0 and keeps the daily calories", () => {
    // act
    const reading = DayNutritionReading.on(
      { nutrition: adapted, swaps: [] },
      THURSDAY,
      portGiving("follicular"),
    );

    // assert
    expect(reading.targets).toEqual({
      calories: 2140,
      protein: 161,
      carbs: 214,
      fat: 71,
    });
    expect(reading.phase).toBe("follicular");
  });

  it("asks the estimate about the version's cycle on the chosen day", () => {
    // arrange
    const asked: { details: CycleDetails | null; isoDay: string }[] = [];
    const port: CyclePhasePort = {
      cycleDayOn: (details, date) => {
        asked.push({ details, isoDay: date.toIso() });

        return { day: 20, phase: "luteal" };
      },
    };

    // act
    DayNutritionReading.on({ nutrition: adapted, swaps: [] }, THURSDAY, port);

    // assert
    expect(asked).toEqual([{ details: CYCLE, isoDay: "2027-03-11" }]);
  });

  it.each([
    ["to 10,100", 7960],
    ["to 10,000", 7860],
    ["to 0", -2140],
    ["below 0", -2500],
  ])(
    "keeps the daily calories when the change would take them %s, and still names the phase",
    (_case, luteal) => {
      // arrange
      const nutrition = nutritionWith({
        cycle: CYCLE,
        phaseCalorieChanges: { ...NO_CALORIE_CHANGES, luteal },
      });

      // act
      const reading = DayNutritionReading.on(
        { nutrition, swaps: [] },
        THURSDAY,
        portGiving("luteal"),
      );

      // assert
      expect(reading.targets).toEqual({
        calories: 2140,
        protein: 161,
        carbs: 214,
        fat: 71,
      });
      expect(reading.phase).toBe("luteal");
    },
  );

  it.each([
    ["up to 9,999", 7859, 9999],
    ["down to 1", -2139, 1],
  ])("takes a change %s", (_case, luteal, calories) => {
    // arrange
    const nutrition = nutritionWith({
      cycle: CYCLE,
      phaseCalorieChanges: { ...NO_CALORIE_CHANGES, luteal },
    });

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving("luteal"),
    );

    // assert
    expect(reading.targets?.calories).toBe(calories);
  });
});

describe("DayNutritionReading phase extras", () => {
  function mealAt(time: string, name: string): NutritionMeal {
    return { ...mealNamed(name), time };
  }

  const baseMeals = [
    mealAt("08:00", "Breakfast"),
    mealAt("12:30", "Lunch"),
    mealAt("19:30", "Dinner"),
  ];
  const base = nutritionWith({ cycle: CYCLE });

  function withLutealExtra(
    time: string,
    changes: Partial<VersionNutrition> = {},
  ): VersionNutrition {
    return {
      ...base,
      phaseCalorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 },
      mealWeek: { ...base.mealWeek, thu: baseMeals },
      phaseExtras: { ...base.phaseExtras, luteal: [mealAt(time, "Extra")] },
      ...changes,
    };
  }

  function mealNamesIn(nutrition: VersionNutrition, phase: CyclePhase) {
    return DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving(phase),
    ).meals.map(({ name }) => name);
  }

  it.each([
    [
      "after the meals at 21:00",
      "21:00",
      ["Breakfast", "Lunch", "Dinner", "Extra"],
    ],
    [
      "before the meals at 07:00",
      "07:00",
      ["Extra", "Breakfast", "Lunch", "Dinner"],
    ],
    [
      "right after the meal it shares 12:30 with",
      "12:30",
      ["Breakfast", "Lunch", "Extra", "Dinner"],
    ],
  ])("puts a luteal extra %s on a luteal date", (_case, time, expected) => {
    // act
    const names = mealNamesIn(withLutealExtra(time), "luteal");

    // assert
    expect(names).toEqual(expected);
  });

  it("gives the extra as it was read, on a day without meals too", () => {
    // arrange
    const nutrition = withLutealExtra("21:00", { mealWeek: base.mealWeek });

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving("luteal"),
    );

    // assert
    expect(reading.meals).toEqual([mealAt("21:00", "Extra")]);
  });

  it("plans an extra's recipe as it was placed, whatever swap names it", () => {
    // arrange
    const recipe: NutritionItem = {
      id: "extra-oats",
      kind: "recipe",
      name: "Overnight oats",
      icon: null,
      minutes: 5,
      calories: 400,
      alternatives: [],
    };
    const extra = {
      ...mealAt("21:00", "Extra"),
      calories: 400,
      items: [recipe],
    };
    const nutrition = withLutealExtra("21:00", {
      phaseExtras: { ...base.phaseExtras, luteal: [extra] },
    });
    const swap: RecipeSwap = {
      day: THURSDAY.toIso(),
      placedRecipeId: "extra-oats",
      alternativeId: "toast",
    };

    // act
    const { meals } = DayNutritionReading.on(
      { nutrition, swaps: [swap] },
      THURSDAY,
      portGiving("luteal"),
    );

    // assert
    expect(meals.at(-1)).toEqual({
      ...extra,
      items: [{ ...recipe, swappedFrom: null }],
    });
  });

  it.each<[string, CyclePhase, Partial<VersionNutrition>]>([
    ["on a follicular date", "follicular", {}],
    [
      "when luteal lowers the calories",
      "luteal",
      { phaseCalorieChanges: { ...NO_CALORIE_CHANGES, luteal: -100 } },
    ],
    ["without a published cycle", "luteal", { cycle: null }],
  ])("adds no luteal extra %s", (_case, phase, changes) => {
    // act
    const names = mealNamesIn(withLutealExtra("21:00", changes), phase);

    // assert
    expect(names).toEqual(["Breakfast", "Lunch", "Dinner"]);
  });

  it("keeps the base day when the change takes the calories out of range", () => {
    // arrange
    const nutrition = withLutealExtra("21:00", {
      phaseCalorieChanges: { ...NO_CALORIE_CHANGES, luteal: 7860 },
    });

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving("luteal"),
    );

    // assert
    expect(reading.targets?.calories).toBe(2140);
    expect(reading.meals).toEqual(baseMeals);
  });
});

describe("DayNutritionReading when targets do not depend on the phase", () => {
  const unchanged = {
    calories: 2140,
    protein: 161,
    carbs: 214,
    fat: 71,
  };

  it("names no phase for a version published in general mode or without a known cycle", () => {
    // arrange
    const nutrition = nutritionWith({
      cycle: null,
      phaseCalorieChanges: LUTEAL_UP_200,
    });
    const port: CyclePhasePort = {
      cycleDayOn: () => ({ day: 20, phase: "luteal" }),
    };

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      port,
    );

    // assert
    expect(reading.targets).toEqual(unchanged);
    expect(reading.phase).toBeNull();
  });

  it("names no phase when every phase's calorie change is 0", () => {
    // arrange
    const nutrition = nutritionWith({
      cycle: CYCLE,
      phaseCalorieChanges: NO_CALORIE_CHANGES,
    });

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving("luteal"),
    );

    // assert
    expect(reading.targets).toEqual(unchanged);
    expect(reading.phase).toBeNull();
  });

  it("names no phase when the estimate gives no cycle day", () => {
    // arrange
    const nutrition = nutritionWith({
      cycle: CYCLE,
      phaseCalorieChanges: LUTEAL_UP_200,
    });

    // act
    const reading = DayNutritionReading.on(
      { nutrition, swaps: [] },
      THURSDAY,
      portGiving(null),
    );

    // assert
    expect(reading.targets).toEqual(unchanged);
    expect(reading.phase).toBeNull();
  });
});
