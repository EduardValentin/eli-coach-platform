import { describe, expect, it } from "vitest";

import type {
  FilledMeal,
  MealPlan,
  PlacedFood,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CopyWording, type CopySource } from "./copy-wording";

const MEALS = [
  { id: "breakfast", name: "Breakfast", time: "08:00" },
  { id: "lunch", name: "Lunch", time: "13:00" },
  { id: "snack", name: "Snack", time: "16:00" },
  { id: "dinner", name: "Dinner", time: "19:00" },
];

function food(id: string, name: string, kcal: number): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: id,
    name,
    icon: "fruit",
    grams: 100,
    per100g: { kcal, protein: 0, carb: 0, fat: 0 },
  };
}

function filled(
  day: Weekday,
  mealId: string,
  items: FilledMeal["items"] = [food(`${day}-${mealId}`, "Oats", 500)],
): FilledMeal {
  return { day, mealId, items };
}

const PLAN: MealPlan = {
  meals: MEALS,
  filledMeals: [
    filled("mon", "breakfast"),
    filled("mon", "lunch", [
      food("pilaf", "Chicken pilaf", 550),
      food("apple", "Apple", 94),
    ]),
    filled("mon", "snack"),
    filled("mon", "dinner"),
    ...MEALS.map((meal) => filled("tue", meal.id)),
    filled("thu", "lunch", [
      food("soup", "Soup", 200),
      food("bread", "Bread", 250),
    ]),
    filled("fri", "breakfast"),
    filled("fri", "lunch"),
    filled("sat", "breakfast"),
  ],
};

const MONDAY_LUNCH: CopySource = {
  kind: "meal",
  slot: { day: "mon", mealId: "lunch" },
};
const MONDAY: CopySource = { kind: "day", day: "mon" };

const ofLunch = new CopyWording(PLAN, MONDAY_LUNCH);
const ofMonday = new CopyWording(PLAN, MONDAY);

describe("CopyWording of a meal", () => {
  it("names the meal and its day in the title", () => {
    expect(ofLunch.title()).toBe("Copy Monday’s lunch");
  });

  it("sums up what the meal holds", () => {
    expect(ofLunch.summary()).toBe("Chicken pilaf + Apple · 644 kcal");
  });

  it("says what each day holds in that meal", () => {
    expect(ofLunch.heldOn("thu")).toBe("Soup + Bread");
    expect(ofLunch.heldOn("sun")).toBe("Empty");
  });

  it("warns of nothing when no ticked day holds the meal", () => {
    expect(ofLunch.replacement([])).toBeNull();
    expect(ofLunch.replacement(["sun"])).toBeNull();
  });

  it("names the days whose meal will be replaced in week order", () => {
    expect(ofLunch.replacement(["sun", "thu"])).toBe(
      "Thursday’s lunch will be replaced.",
    );
    expect(ofLunch.replacement(["thu", "tue"])).toBe(
      "Tuesday’s and Thursday’s lunch will be replaced.",
    );
    expect(ofLunch.replacement(["fri", "tue", "thu"])).toBe(
      "Tuesday’s, Thursday’s and Friday’s lunch will be replaced.",
    );
  });

  it("counts the ticked days on the button", () => {
    expect(ofLunch.button([])).toBe("Copy lunch");
    expect(ofLunch.button(["thu"])).toBe("Copy lunch to 1 day");
    expect(ofLunch.button(["thu", "sun"])).toBe("Copy lunch to 2 days");
  });

  it("announces where the meal was copied", () => {
    expect(ofLunch.copied(["sun", "thu"])).toBe(
      "Lunch copied to Thursday and Sunday",
    );
  });

  it.each([
    ["Lunch", "lunch"],
    ["PWO shake", "PWO shake"],
    ["Élan", "élan"],
    ["7 pm snack", "7 pm snack"],
    ["X", "x"],
  ])("writes %s as %s inside a sentence", (name, written) => {
    const plan: MealPlan = {
      meals: [{ id: "lunch", name, time: "13:00" }],
      filledMeals: PLAN.filledMeals,
    };

    expect(new CopyWording(plan, MONDAY_LUNCH).title()).toBe(
      `Copy Monday’s ${written}`,
    );
  });
});

describe("CopyWording of a day", () => {
  it("names the day in the title", () => {
    expect(CopyWording.dayTitle("mon")).toBe("Copy Monday");
    expect(ofMonday.title()).toBe("Copy Monday");
  });

  it("sums up the day’s meals and calories", () => {
    expect(ofMonday.summary()).toBe("4 meals · 2,144 kcal");
  });

  it("says how many meals each day holds", () => {
    expect(ofMonday.heldOn("thu")).toBe("1 meal");
    expect(ofMonday.heldOn("sun")).toBe("Empty");
  });

  it("warns of nothing when no ticked day holds a meal", () => {
    expect(ofMonday.replacement([])).toBeNull();
    expect(ofMonday.replacement(["sun"])).toBeNull();
  });

  it("counts the meals that will be replaced, day by day in week order", () => {
    expect(ofMonday.replacement(["sun", "thu"])).toBe(
      "Thursday’s 1 meal will be replaced.",
    );
    expect(ofMonday.replacement(["thu", "tue"])).toBe(
      "Tuesday’s 4 meals and Thursday’s 1 meal will be replaced.",
    );
    expect(ofMonday.replacement(["fri", "tue", "thu"])).toBe(
      "Tuesday’s 4 meals, Thursday’s 1 meal and Friday’s 2 meals will be replaced.",
    );
  });

  it("says that meals empty on the source will be left empty", () => {
    const ofSaturday = new CopyWording(PLAN, { kind: "day", day: "sat" });

    expect(ofSaturday.replacement(["tue"])).toBe(
      "Tuesday’s 4 meals will be replaced. Meals that are empty on Saturday will be left empty.",
    );
  });

  it("says nothing of empty meals when the copy empties none", () => {
    const ofFriday = new CopyWording(PLAN, { kind: "day", day: "fri" });

    expect(ofFriday.replacement(["sat"])).toBe(
      "Saturday’s 1 meal will be replaced.",
    );
  });

  it("counts the ticked days on the button", () => {
    expect(ofMonday.button([])).toBe("Copy day");
    expect(ofMonday.button(["thu"])).toBe("Copy day to 1 day");
    expect(ofMonday.button(["thu", "sun"])).toBe("Copy day to 2 days");
  });

  it("announces where the day was copied", () => {
    expect(ofMonday.copied(["sun", "thu"])).toBe(
      "Monday copied to Thursday and Sunday",
    );
  });
});
