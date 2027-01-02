import { describe, expect, it } from "vitest";

import type { FilledMeal, PhaseExtra } from "./meal-filling";
import {
  MealPlanEditing,
  MOST_MEALS,
  type Meal,
  type MealPlan,
} from "./meal-plan";
import { LONGEST_MEAL_NAME, MEAL_TIMES } from "./meal-rules";

const BREAKFAST: Meal = { id: "breakfast", name: "Breakfast", time: "08:00" };
const LUNCH: Meal = { id: "lunch", name: "Lunch", time: "12:30" };
const DINNER: Meal = { id: "dinner", name: "Dinner", time: "19:30" };
const SNACK: PhaseExtra = {
  id: "extra",
  phase: "luteal",
  name: "Extra snack",
  time: "21:00",
  items: [],
};

function threeMeals(): MealPlan {
  return { meals: [BREAKFAST, LUNCH, DINNER] };
}

function mealsAt(times: string[]): MealPlan {
  return {
    meals: times.map((time, index) => ({
      id: `meal-${index + 1}`,
      name: `Meal ${index + 1}`,
      time,
    })),
  };
}

function bananaIn(day: FilledMeal["day"], mealId: string): FilledMeal {
  return {
    day,
    mealId,
    items: [
      {
        id: `banana-${day}-${mealId}`,
        kind: "food",
        foodId: "food-banana",
        name: "Banana",
        icon: "banana",
        grams: 120,
        per100g: { kcal: 89, protein: 1.1, carb: 22.8, fat: 0.3 },
      },
    ],
  };
}

function editing(): MealPlanEditing {
  let next = 0;

  return new MealPlanEditing({ newId: () => `new-${(next += 1)}` });
}

describe("MEAL_TIMES", () => {
  it("lists every quarter hour of the day, from 00:00 to 23:45", () => {
    // assert
    expect(MEAL_TIMES).toHaveLength(96);
    expect(MEAL_TIMES.slice(0, 5)).toEqual([
      "00:00",
      "00:15",
      "00:30",
      "00:45",
      "01:00",
    ]);
    expect(MEAL_TIMES.at(-1)).toBe("23:45");
    expect(new Set(MEAL_TIMES).size).toBe(96);
  });
});

describe("MealPlanEditing", () => {
  it("renames a meal and keeps every id", () => {
    // act
    const renamed = MealPlanEditing.renamed(
      threeMeals(),
      "lunch",
      "Second breakfast",
    );

    // assert
    expect(renamed.meals).toEqual([
      BREAKFAST,
      { id: "lunch", name: "Second breakfast", time: "12:30" },
      DINNER,
    ]);
  });

  it("keeps a new name without the spaces around it", () => {
    // act
    const renamed = MealPlanEditing.renamed(threeMeals(), "lunch", "  Brunch ");

    // assert
    expect(renamed.meals[1].name).toBe("Brunch");
  });

  it("puts a retimed meal back in time order and keeps every id", () => {
    // act
    const retimed = MealPlanEditing.retimed(threeMeals(), "breakfast", "13:00");

    // assert
    expect(retimed.meals).toEqual([
      LUNCH,
      { id: "breakfast", name: "Breakfast", time: "13:00" },
      DINNER,
    ]);
  });

  it("finds the meal at a time, and nothing at a free time", () => {
    // act
    const holder = MealPlanEditing.mealAt(threeMeals(), "12:30");
    const nobody = MealPlanEditing.mealAt(threeMeals(), "12:45");

    // assert
    expect(holder).toEqual(LUNCH);
    expect(nobody).toBeUndefined();
  });

  it("drops only the meal that is removed", () => {
    // act
    const without = MealPlanEditing.without(threeMeals(), "lunch");

    // assert
    expect(without).toStrictEqual({ meals: [BREAKFAST, DINNER] });
  });

  it("removes the food of a removed meal on every day and keeps the other meals' food", () => {
    // arrange
    const plan: MealPlan = {
      ...threeMeals(),
      filledMeals: [
        bananaIn("mon", "lunch"),
        bananaIn("mon", "dinner"),
        bananaIn("sat", "lunch"),
        bananaIn("sun", "breakfast"),
      ],
    };

    // act
    const without = MealPlanEditing.without(plan, "lunch");

    // assert
    expect(without).toStrictEqual({
      meals: [BREAKFAST, DINNER],
      filledMeals: [bananaIn("mon", "dinner"), bananaIn("sun", "breakfast")],
    });
  });

  it("keeps the phase extras when a meal is retimed or removed", () => {
    // arrange
    const plan: MealPlan = { ...threeMeals(), phaseExtras: [SNACK] };

    // act
    const retimed = MealPlanEditing.retimed(plan, "breakfast", "13:00");
    const without = MealPlanEditing.without(plan, "lunch");

    // assert
    expect(retimed.phaseExtras).toEqual([SNACK]);
    expect(without.phaseExtras).toEqual([SNACK]);
  });

  it("stays well formed when a meal is retimed onto a phase extra's time", () => {
    // act
    const retimed = MealPlanEditing.retimed(
      { ...threeMeals(), phaseExtras: [SNACK] },
      "dinner",
      SNACK.time,
    );

    // assert
    expect(MealPlanEditing.isWellFormed(retimed)).toBe(true);
  });

  it("changes no plan it is given", () => {
    // arrange
    const plan = threeMeals();
    const asGiven = structuredClone(plan);

    // act
    MealPlanEditing.renamed(plan, "lunch", "Brunch");
    MealPlanEditing.retimed(plan, "breakfast", "13:00");
    MealPlanEditing.without(plan, "dinner");
    editing().withNewMeal(plan);

    // assert
    expect(plan).toEqual(asGiven);
  });

  it.each<[string, string[], string]>([
    [
      "the middle of the widest gap",
      ["08:00", "12:30", "16:00", "19:30"],
      "10:30",
    ],
    ["the first of two equal gaps", ["08:00", "12:00", "16:00"], "10:00"],
    ["three hours after the only meal", ["12:30"], "15:30"],
    ["21:00 when the only meal is at 18:00", ["18:00"], "21:00"],
    [
      "three hours before an only meal that later would put after 21:00",
      ["18:15"],
      "15:15",
    ],
    ["three hours before an only meal in the evening", ["19:30"], "16:30"],
    [
      "the first quarter hour after the last meal when the gap's middle is taken",
      ["08:00", "08:15"],
      "08:30",
    ],
    [
      "the first free quarter hour of the day when none is left after the last meal",
      ["23:30", "23:45"],
      "00:00",
    ],
  ])("adds a new meal at %s", (_case, times, expected) => {
    // arrange
    const plan = mealsAt(times);

    // act
    const { plan: grown, added } = editing().withNewMeal(plan);

    // assert
    expect(added).toEqual({ id: "new-1", name: "New meal", time: expected });
    expect(grown.meals).toHaveLength(times.length + 1);
    expect(grown.meals).toContainEqual(added);
    expect(grown.meals).toEqual(expect.arrayContaining(plan.meals));
    expect(MealPlanEditing.isWellFormed(grown)).toBe(true);
  });

  it("finds a free time for every meal added up to the most a day holds", () => {
    // arrange
    const adding = editing();
    let plan = mealsAt(["23:15", "23:30", "23:45"]);

    // act
    while (plan.meals.length < MOST_MEALS) {
      plan = adding.withNewMeal(plan).plan;
    }

    // assert
    expect(plan.meals).toHaveLength(MOST_MEALS);
    expect(MealPlanEditing.isWellFormed(plan)).toBe(true);
  });

  it.each<[string, MealPlan]>([
    ["one meal", { meals: [LUNCH] }],
    ["the most meals a day holds", mealsAt(MEAL_TIMES.slice(0, MOST_MEALS))],
    [
      "two meals of one name",
      {
        meals: [
          { id: "snack-1", name: "Snack", time: "10:00" },
          { id: "snack-2", name: "Snack", time: "16:00" },
        ],
      },
    ],
    [
      "a name of the longest length",
      { meals: [{ ...LUNCH, name: "a".repeat(LONGEST_MEAL_NAME) }] },
    ],
    [
      "meals at the first and last time of the day",
      mealsAt(["00:00", "23:45"]),
    ],
  ])("is well formed with %s", (_case, plan) => {
    // act
    const wellFormed = MealPlanEditing.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, MealPlan]>([
    ["no meals", { meals: [] }],
    [
      "more meals than a day holds",
      mealsAt(MEAL_TIMES.slice(0, MOST_MEALS + 1)),
    ],
    ["two meals at one time", { meals: [LUNCH, { ...DINNER, time: "12:30" }] }],
    ["meals out of time order", { meals: [LUNCH, BREAKFAST, DINNER] }],
    ["a meal without a name", { meals: [{ ...LUNCH, name: "" }] }],
    [
      "a name with a space before it",
      { meals: [{ ...LUNCH, name: " Lunch" }] },
    ],
    [
      "a name longer than the longest",
      { meals: [{ ...LUNCH, name: "a".repeat(LONGEST_MEAL_NAME + 1) }] },
    ],
    ["a time off the quarter hour", { meals: [{ ...LUNCH, time: "12:10" }] }],
    ["a time past the day", { meals: [{ ...LUNCH, time: "24:00" }] }],
    ["an hour of one digit", { meals: [{ ...LUNCH, time: "8:00" }] }],
    ["a repeated id", { meals: [BREAKFAST, { ...LUNCH, id: "breakfast" }] }],
    [
      "food in a meal the day does not have",
      { ...threeMeals(), filledMeals: [bananaIn("mon", "supper")] },
    ],
    [
      "a phase extra without a name",
      { ...threeMeals(), phaseExtras: [{ ...SNACK, name: "" }] },
    ],
    ["an empty id", { meals: [{ ...LUNCH, id: "" }] }],
  ])("is not well formed with %s", (_case, plan) => {
    // act
    const wellFormed = MealPlanEditing.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(false);
  });
});
