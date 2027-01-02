import { describe, expect, it } from "vitest";

import {
  DailyTargetsCalculation,
  type DailyTargets,
  type MealPlan,
  type PlaceableFood,
  type PlaceableRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { PhaseWeek } from "./phase-week";
import {
  closestFirst,
  extrasShare,
  mealTimeTagFor,
  placedFoodFrom,
  placedRecipeFrom,
  remainingShare,
} from "./placing";

const CHICKEN: PlaceableFood = {
  foodId: "chicken",
  name: "Chicken breast",
  category: "protein",
  icon: "meat",
  kcal: 120,
  protein: 22.5,
  carb: 0,
  fat: 2.6,
  defaultPortionGrams: 140,
};

const PILAF: PlaceableRecipe = {
  recipeId: "pilaf",
  name: "Chicken pilaf",
  icon: "pot",
  prepMinutes: 10,
  cookMinutes: 25,
  instructions: "Grill the chicken. Boil the rice.",
  tagIds: ["tag-lunch"],
  ingredients: [
    {
      foodId: "chicken",
      name: "Chicken breast",
      grams: 140,
      method: "grilled",
      kcal: 120,
      protein: 22.5,
      carb: 0,
      fat: 2.6,
      allergens: [],
    },
    {
      foodId: "rice",
      name: "Rice",
      grams: 162,
      method: "boiled",
      kcal: 130,
      protein: 2.7,
      carb: 28.2,
      fat: 0.3,
      allergens: [],
    },
  ],
};

function recipeOf(name: string, kcal: number): PlaceableRecipe {
  return {
    ...PILAF,
    recipeId: name,
    name,
    ingredients: [{ ...PILAF.ingredients[0], grams: 100, kcal }],
  };
}

function targetsOf(dailyCalories: number | null): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    ageYears: 34,
    heightCm: null,
    weightKg: null,
    gender: "female",
    activityLevel: null,
  });

  return calculation.withDailyCalories(
    calculation.shown(undefined),
    dailyCalories,
  );
}

type Monday = { kcal: number; emptyMeals: number };

function mondayWith({ kcal, emptyMeals }: Monday): MealPlan {
  const empty = Array.from({ length: emptyMeals }, (_, index) => ({
    id: `empty-${index}`,
    name: `Empty ${index}`,
    time: `1${index}:00`,
  }));
  const food = placedFoodFrom({ ...CHICKEN, kcal }, { id: "item", grams: 100 });

  return {
    meals: [{ id: "breakfast", name: "Breakfast", time: "08:00" }, ...empty],
    filledMeals: [{ day: "mon", mealId: "breakfast", items: [food] }],
  };
}

function names(recipes: readonly PlaceableRecipe[]): string[] {
  return recipes.map((recipe) => recipe.name);
}

describe("placedRecipeFrom", () => {
  it("copies the recipe and its ingredients, keeps the recipe it came from, and leaves its tags", () => {
    expect(placedRecipeFrom(PILAF, "item-1")).toEqual({
      id: "item-1",
      kind: "recipe",
      recipeId: "pilaf",
      name: "Chicken pilaf",
      icon: "pot",
      prepMinutes: 10,
      cookMinutes: 25,
      instructions: "Grill the chicken. Boil the rice.",
      ingredients: [
        {
          foodId: "chicken",
          name: "Chicken breast",
          grams: 140,
          method: "grilled",
          per100g: { kcal: 120, protein: 22.5, carb: 0, fat: 2.6 },
        },
        {
          foodId: "rice",
          name: "Rice",
          grams: 162,
          method: "boiled",
          per100g: { kcal: 130, protein: 2.7, carb: 28.2, fat: 0.3 },
        },
      ],
    });
  });
});

describe("placedFoodFrom", () => {
  it("copies the food with the given grams and keeps the food it came from", () => {
    expect(placedFoodFrom(CHICKEN, { id: "item-1", grams: 150 })).toEqual({
      id: "item-1",
      kind: "food",
      foodId: "chicken",
      name: "Chicken breast",
      icon: "meat",
      grams: 150,
      per100g: { kcal: 120, protein: 22.5, carb: 0, fat: 2.6 },
    });
  });
});

describe("mealTimeTagFor", () => {
  const TAGS = [
    { id: "tag-lunch", label: "Lunch" },
    { id: "tag-snack", label: "Snack" },
  ];

  it.each([
    ["Lunch", "tag-lunch"],
    ["lunch ", "tag-lunch"],
    ["Snack 2", "tag-snack"],
  ])("matches a meal named %j", (mealName, tagId) => {
    expect(mealTimeTagFor(mealName, TAGS)?.id).toBe(tagId);
  });

  it.each(["Afternoon meal", "Late lunch", "2"])(
    "matches nothing for a meal named %j",
    (mealName) => {
      expect(mealTimeTagFor(mealName, TAGS)).toBeUndefined();
    },
  );
});

describe("remainingShare", () => {
  it.each([
    { emptyMeals: 1, share: 692 },
    { emptyMeals: 2, share: 346 },
    { emptyMeals: 3, share: 231 },
    { emptyMeals: 0, share: 692 },
  ])(
    "shares the 692 kcal left among $emptyMeals empty meals as $share",
    ({ emptyMeals, share }) => {
      const plan = mondayWith({ kcal: 1468, emptyMeals });

      expect(remainingShare(plan, "mon", targetsOf(2160))).toBe(share);
    },
  );

  it.each([2160, 2300])(
    "is nothing on a day already at %d of 2,160 kcal with a meal still empty",
    (kcal) => {
      const plan = mondayWith({ kcal, emptyMeals: 1 });

      expect(remainingShare(plan, "mon", targetsOf(2160))).toBeNull();
    },
  );

  it.each([
    ["no daily calories", targetsOf(null)],
    ["no targets", undefined],
  ])("is nothing with %s", (_case, targets) => {
    const plan = mondayWith({ kcal: 1468, emptyMeals: 1 });

    expect(remainingShare(plan, "mon", targets)).toBeNull();
  });
});

describe("extrasShare", () => {
  const LUTEAL: PhaseWeek = {
    phase: "luteal",
    change: 180,
    targets: targetsOf(2340),
    takesExtras: true,
  };

  function planWithLutealExtras(...kcal: number[]): MealPlan {
    return {
      meals: [{ id: "breakfast", name: "Breakfast", time: "08:00" }],
      phaseExtras: [
        {
          id: "follicular-extra",
          phase: "follicular",
          name: "Extra snack",
          time: "21:00",
          items: [
            placedFoodFrom(
              { ...CHICKEN, kcal: 500 },
              { id: "other-phase", grams: 100 },
            ),
          ],
        },
        ...kcal.map((held, index) => ({
          id: `extra-${index}`,
          phase: "luteal" as const,
          name: "Extra snack",
          time: `2${index}:00`,
          items: [
            placedFoodFrom(
              { ...CHICKEN, kcal: held },
              { id: `item-${index}`, grams: 100 },
            ),
          ],
        })),
      ],
    };
  }

  it("is the whole change while the phase has no extras", () => {
    expect(extrasShare(planWithLutealExtras(), LUTEAL)).toBe(180);
  });

  it("is the change less what the phase's extras hold", () => {
    expect(extrasShare(planWithLutealExtras(60, 40), LUTEAL)).toBe(80);
  });

  it.each([180, 250])(
    "is nothing once the extras hold %d of the 180 kcal",
    (held) => {
      expect(extrasShare(planWithLutealExtras(held), LUTEAL)).toBeNull();
    },
  );
});

describe("closestFirst", () => {
  const RECIPES = [
    recipeOf("Omelette", 482),
    recipeOf("Trout", 670),
    recipeOf("Salmon", 692),
    recipeOf("Burrito", 635),
    recipeOf("Curry", 685),
  ];

  it("orders recipes by how close their calories are to the share", () => {
    expect(names(closestFirst(RECIPES, 692))).toEqual([
      "Salmon",
      "Curry",
      "Trout",
      "Burrito",
      "Omelette",
    ]);
  });

  it("orders recipes equally close, above or below, by name", () => {
    const tied = [recipeOf("Wrap", 702), recipeOf("bowl", 682)];

    expect(names(closestFirst(tied, 692))).toEqual(["bowl", "Wrap"]);
  });

  it("orders recipes by name without a share", () => {
    expect(names(closestFirst(RECIPES, null))).toEqual([
      "Burrito",
      "Curry",
      "Omelette",
      "Salmon",
      "Trout",
    ]);
  });
});
