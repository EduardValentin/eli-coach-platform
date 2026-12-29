import { describe, expect, it } from "vitest";

import { MealPlanEditing } from "./meal-plan";
import { MealSuggestion, type MealHabits } from "./meal-suggestion";

const MAIN_MEALS: MealHabits["mainMeals"][] = [1, 2, 3, 4];
const SNACKS: MealHabits["snacks"][] = [0, 1, 2, 3];
const FIRST_MEALS: MealHabits["firstMeal"][] = [
  "before-7",
  "7-to-9",
  "9-to-11",
  "after-11",
  "skipped",
];
const LAST_MEALS: MealHabits["lastMeal"][] = [
  "before-18",
  "18-to-20",
  "20-to-22",
  "after-22",
];

function suggestion(): MealSuggestion {
  let next = 0;

  return new MealSuggestion({ newId: () => `meal-${(next += 1)}` });
}

function habits(
  mainMeals: MealHabits["mainMeals"],
  snacks: MealHabits["snacks"],
  [firstMeal, lastMeal]: [MealHabits["firstMeal"], MealHabits["lastMeal"]],
): MealHabits {
  return { mainMeals, snacks, firstMeal, lastMeal };
}

describe("MealSuggestion", () => {
  it.each<[string, MealHabits | null, string[]]>([
    [
      "no approved answers",
      null,
      ["Breakfast 08:00", "Lunch 12:30", "Dinner 19:30"],
    ],
    [
      "three meals and a snack between 7 to 9 and 18 to 20",
      habits(3, 1, ["7-to-9", "18-to-20"]),
      ["Breakfast 08:00", "Lunch 13:30", "Snack 16:30", "Dinner 19:00"],
    ],
    [
      "two meals and two snacks between 9 to 11 and 20 to 22",
      habits(2, 2, ["9-to-11", "20-to-22"]),
      ["Breakfast 10:00", "Snack 1 13:30", "Snack 2 17:30", "Dinner 21:00"],
    ],
    [
      "three meals and two snacks between before 7 and after 22",
      habits(3, 2, ["before-7", "after-22"]),
      [
        "Breakfast 06:30",
        "Snack 1 10:30",
        "Lunch 14:30",
        "Snack 2 18:30",
        "Dinner 22:30",
      ],
    ],
    [
      "four meals and three snacks between after 11 and before 18",
      habits(4, 3, ["after-11", "before-18"]),
      [
        "Lunch 12:00",
        "Snack 1 13:00",
        "Afternoon meal 14:00",
        "Snack 2 15:00",
        "Dinner 15:30",
        "Snack 3 16:30",
        "Evening meal 17:30",
      ],
    ],
    [
      "four meals and no snack between 7 to 9 and 18 to 20",
      habits(4, 0, ["7-to-9", "18-to-20"]),
      [
        "Breakfast 08:00",
        "Lunch 11:30",
        "Afternoon meal 15:30",
        "Dinner 19:00",
      ],
    ],
    [
      "two meals, the first one skipped",
      habits(2, 0, ["skipped", "18-to-20"]),
      ["Lunch 12:00", "Dinner 19:00"],
    ],
    [
      "three meals, the first one skipped",
      habits(3, 0, ["skipped", "18-to-20"]),
      ["Lunch 12:00", "Afternoon meal 15:30", "Dinner 19:00"],
    ],
    [
      "one meal and three snacks, the first meal skipped",
      habits(1, 3, ["skipped", "18-to-20"]),
      ["Snack 1 12:00", "Snack 2 14:30", "Snack 3 16:30", "Dinner 19:00"],
    ],
    [
      "one meal and no snack",
      habits(1, 0, ["7-to-9", "18-to-20"]),
      ["Dinner 19:00"],
    ],
  ])("suggests the meals of %s", (_case, reported, expected) => {
    // act
    const { meals } = suggestion().mealsFor(reported);

    // assert
    expect(meals.map((meal) => `${meal.name} ${meal.time}`)).toEqual(expected);
  });

  it("gives each suggested meal an id of its own", () => {
    // act
    const { meals } = suggestion().mealsFor(null);

    // assert
    expect(meals.map((meal) => meal.id)).toEqual([
      "meal-1",
      "meal-2",
      "meal-3",
    ]);
  });

  it("suggests a well formed list for every combination of answers", () => {
    // arrange
    const combinations = MAIN_MEALS.flatMap((mainMeals) =>
      SNACKS.flatMap((snacks) =>
        FIRST_MEALS.flatMap((firstMeal) =>
          LAST_MEALS.map((lastMeal) =>
            habits(mainMeals, snacks, [firstMeal, lastMeal]),
          ),
        ),
      ),
    );

    // act
    const misses = combinations.filter((reported) => {
      const plan = suggestion().mealsFor(reported);

      return (
        !MealPlanEditing.isWellFormed(plan) ||
        plan.meals.length !== reported.mainMeals + reported.snacks
      );
    });

    // assert
    expect(combinations).toHaveLength(320);
    expect(misses).toEqual([]);
  });
});
