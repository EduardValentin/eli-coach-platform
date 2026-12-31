import { describe, expect, it } from "vitest";

import {
  MealFilling,
  MOST_ITEMS_IN_A_MEAL,
  type FilledMeal,
  type MealSlot,
  type PlacedFood,
  type PlacedIngredient,
  type PlacedItem,
  type PlacedRecipe,
} from "./meal-filling";
import { MealPlanEditing, type MealPlan } from "./meal-plan";
import { WEEKDAYS } from "./vocabulary";

const MONDAY_BREAKFAST: MealSlot = { day: "mon", mealId: "breakfast" };
const MONDAY_LUNCH: MealSlot = { day: "mon", mealId: "lunch" };
const SUNDAY_LUNCH: MealSlot = { day: "sun", mealId: "lunch" };

function banana(id: string, changes: Partial<PlacedFood> = {}): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: "food-banana",
    name: "Banana",
    icon: "banana",
    grams: 120,
    per100g: { kcal: 89, protein: 1.1, carb: 22.8, fat: 0.3 },
    ...changes,
  };
}

function oats(changes: Partial<PlacedIngredient> = {}): PlacedIngredient {
  return {
    foodId: "food-oats",
    name: "Oats",
    grams: 60,
    method: "boiled",
    per100g: { kcal: 389, protein: 16.9, carb: 66.3, fat: 6.9 },
    ...changes,
  };
}

function porridge(
  id: string,
  changes: Partial<PlacedRecipe> = {},
): PlacedRecipe {
  return {
    id,
    kind: "recipe",
    recipeId: "recipe-porridge",
    name: "Porridge",
    icon: null,
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "Simmer the oats.",
    ingredients: [oats()],
    ...changes,
  };
}

function bananas(count: number): PlacedFood[] {
  return Array.from({ length: count }, (_, index) => banana(`item-${index}`));
}

function planWith(filledMeals?: FilledMeal[]): MealPlan {
  return {
    meals: [
      { id: "breakfast", name: "Breakfast", time: "08:00" },
      { id: "lunch", name: "Lunch", time: "12:30" },
    ],
    ...(filledMeals && { filledMeals }),
  };
}

function mondayBreakfastOf(...items: PlacedItem[]): MealPlan {
  return planWith([{ ...MONDAY_BREAKFAST, items }]);
}

function planEmptyOnlyAt(...empty: MealSlot[]): MealPlan {
  const slots = WEEKDAYS.flatMap((day) =>
    ["breakfast", "lunch"].map((mealId) => ({ day, mealId })),
  );

  return planWith(
    slots
      .filter(
        (slot) =>
          !empty.some(
            ({ day, mealId }) => day === slot.day && mealId === slot.mealId,
          ),
      )
      .map((slot) => ({
        ...slot,
        items: [banana(`${slot.day}-${slot.mealId}`)],
      })),
  );
}

describe("MealFilling placing items", () => {
  it("holds nothing in a meal of a plan that was never filled", () => {
    // act
    const items = MealFilling.itemsOf(planWith(), MONDAY_BREAKFAST);

    // assert
    expect(items).toEqual([]);
  });

  it("appends items in the order they are placed, the same recipe twice included", () => {
    // act
    const plan = [porridge("a"), banana("b"), porridge("c")].reduce(
      (filled, item) => MealFilling.withItem(filled, MONDAY_BREAKFAST, item),
      planWith(),
    );

    // assert
    expect(MealFilling.itemsOf(plan, MONDAY_BREAKFAST)).toEqual([
      porridge("a"),
      banana("b"),
      porridge("c"),
    ]);
    expect(plan.filledMeals).toHaveLength(1);
  });

  it("fills only the meal of the day it is given", () => {
    // arrange
    const plan = mondayBreakfastOf(banana("a"));

    // act
    const filled = MealFilling.withItem(plan, SUNDAY_LUNCH, banana("b"));

    // assert
    expect(filled.filledMeals).toEqual([
      { ...MONDAY_BREAKFAST, items: [banana("a")] },
      { ...SUNDAY_LUNCH, items: [banana("b")] },
    ]);
  });

  it("returns the same plan when the meal is full", () => {
    // arrange
    const plan = mondayBreakfastOf(...bananas(MOST_ITEMS_IN_A_MEAL));

    // act
    const filled = MealFilling.withItem(
      plan,
      MONDAY_BREAKFAST,
      banana("one-more"),
    );

    // assert
    expect(MOST_ITEMS_IN_A_MEAL).toBe(8);
    expect(filled).toBe(plan);
  });

  it("removes one item and keeps the others in order", () => {
    // arrange
    const plan = mondayBreakfastOf(banana("a"), porridge("b"), banana("c"));

    // act
    const emptied = MealFilling.withoutItem(plan, "b");

    // assert
    expect(MealFilling.itemsOf(emptied, MONDAY_BREAKFAST)).toEqual([
      banana("a"),
      banana("c"),
    ]);
  });

  it("drops the filled meal when its last item goes", () => {
    // arrange
    const plan = planWith([
      { ...MONDAY_BREAKFAST, items: [banana("a")] },
      { ...MONDAY_LUNCH, items: [banana("b")] },
    ]);

    // act
    const emptied = MealFilling.withoutItem(plan, "a");

    // assert
    expect(emptied.filledMeals).toEqual([
      { ...MONDAY_LUNCH, items: [banana("b")] },
    ]);
  });

  it("changes the grams of only the food it is given", () => {
    // arrange
    const plan = mondayBreakfastOf(banana("a"), banana("b"), porridge("c"));

    // act
    const changed = MealFilling.withFoodGrams(plan, "b", 200);

    // assert
    expect(MealFilling.itemsOf(changed, MONDAY_BREAKFAST)).toEqual([
      banana("a"),
      banana("b", { grams: 200 }),
      porridge("c"),
    ]);
  });

  it("leaves a recipe as it is when given its id for grams", () => {
    // arrange
    const plan = mondayBreakfastOf(porridge("a"));

    // act
    const changed = MealFilling.withFoodGrams(plan, "a", 200);

    // assert
    expect(changed).toEqual(plan);
  });

  it("changes no plan it is given", () => {
    // arrange
    const plan = mondayBreakfastOf(banana("a"));
    const asGiven = structuredClone(plan);

    // act
    MealFilling.withItem(plan, MONDAY_BREAKFAST, banana("b"));
    MealFilling.withFoodGrams(plan, "a", 10);
    MealFilling.withoutItem(plan, "a");

    // assert
    expect(plan).toEqual(asGiven);
  });
});

describe("MealFilling across the week", () => {
  it("lists the days that hold a meal in week order", () => {
    // arrange
    const plan = planWith([
      { day: "sun", mealId: "lunch", items: [banana("a")] },
      { day: "tue", mealId: "breakfast", items: [banana("b")] },
      { day: "mon", mealId: "lunch", items: [banana("c")] },
      { day: "wed", mealId: "lunch", items: [banana("d")] },
    ]);

    // act
    const days = MealFilling.daysHolding(plan, "lunch");

    // assert
    expect(days).toEqual(["mon", "wed", "sun"]);
  });

  it("finishes a day only when every meal of it holds an item", () => {
    // arrange
    const half = mondayBreakfastOf(banana("a"));
    const whole = MealFilling.withItem(half, MONDAY_LUNCH, banana("b"));

    // act
    const finished = [half, whole].map((plan) =>
      MealFilling.isFinished(plan, "mon"),
    );

    // assert
    expect(finished).toEqual([false, true]);
    expect(MealFilling.isFinished(whole, "tue")).toBe(false);
  });

  it("lists the empty slots from Monday, each day in meal time order", () => {
    // arrange
    const plan = planEmptyOnlyAt(
      SUNDAY_LUNCH,
      { day: "tue", mealId: "lunch" },
      { day: "tue", mealId: "breakfast" },
    );

    // act
    const empty = MealFilling.emptySlots(plan);

    // assert
    expect(empty).toEqual([
      { day: "tue", mealId: "breakfast" },
      { day: "tue", mealId: "lunch" },
      SUNDAY_LUNCH,
    ]);
  });

  it.each<[string, MealSlot[], MealSlot, MealSlot | undefined]>([
    [
      "the next one in the week, not an earlier one",
      [MONDAY_BREAKFAST, { day: "wed", mealId: "breakfast" }],
      { day: "tue", mealId: "lunch" },
      { day: "wed", mealId: "breakfast" },
    ],
    [
      "the first of Monday after Sunday's last meal",
      [MONDAY_LUNCH, SUNDAY_LUNCH],
      SUNDAY_LUNCH,
      MONDAY_LUNCH,
    ],
    [
      "nothing when only the slot itself is empty",
      [SUNDAY_LUNCH],
      SUNDAY_LUNCH,
      undefined,
    ],
    ["nothing when the week is full", [], SUNDAY_LUNCH, undefined],
  ])("finds as the next empty slot %s", (_case, empty, slot, expected) => {
    // arrange
    const plan = planEmptyOnlyAt(...empty);

    // act
    const next = MealFilling.nextEmptyAfter(plan, slot);

    // assert
    expect(next).toEqual(expected);
  });

  it("keeps the food of a meal that is renamed and retimed, on every day", () => {
    // arrange
    const plan = planEmptyOnlyAt({ day: "thu", mealId: "breakfast" });

    // act
    const renamed = MealPlanEditing.renamed(plan, "breakfast", "Brunch");
    const retimed = MealPlanEditing.retimed(renamed, "breakfast", "14:00");

    // assert
    expect(retimed.meals.map((meal) => meal.id)).toEqual([
      "lunch",
      "breakfast",
    ]);
    for (const day of WEEKDAYS) {
      for (const mealId of ["breakfast", "lunch"]) {
        const slot = { day, mealId };
        const items = MealFilling.itemsOf(plan, slot);

        expect(MealFilling.itemsOf(renamed, slot)).toEqual(items);
        expect(MealFilling.itemsOf(retimed, slot)).toEqual(items);
      }
    }
  });
});

describe("MealFilling.isWellFormed", () => {
  it.each<[string, MealPlan]>([
    ["nothing filled yet", planWith()],
    ["an empty list of filled meals", planWith([])],
    [
      "a recipe and a food in one meal",
      mondayBreakfastOf(porridge("a"), banana("b")),
    ],
    [
      "the most items a meal holds",
      mondayBreakfastOf(...bananas(MOST_ITEMS_IN_A_MEAL)),
    ],
    [
      "every value at its lowest",
      mondayBreakfastOf(
        banana("a", {
          grams: 1,
          per100g: { kcal: 0, protein: 0, carb: 0, fat: 0 },
        }),
        porridge("b", {
          prepMinutes: 0,
          cookMinutes: 0,
          instructions: "",
          ingredients: [],
        }),
      ),
    ],
    [
      "every value at its highest",
      mondayBreakfastOf(
        banana("a", {
          name: "a".repeat(80),
          grams: 99_999,
          per100g: {
            kcal: 9_999.99,
            protein: 9_999.99,
            carb: 9_999.99,
            fat: 9_999.99,
          },
        }),
        porridge("b", {
          name: "a".repeat(80),
          prepMinutes: 9_999,
          cookMinutes: 9_999,
          instructions: "a".repeat(2_000),
          ingredients: [oats({ grams: 99_999 })],
        }),
      ),
    ],
    [
      "every cooking method of the library",
      mondayBreakfastOf(
        porridge("a", {
          ingredients: [
            "raw",
            "boiled",
            "grilled",
            "baked",
            "pan-fried",
            "steamed",
          ].map((method) => oats({ method })),
        }),
      ),
    ],
  ])("accepts %s", (_case, plan) => {
    // act
    const wellFormed = MealFilling.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, MealPlan]>([
    [
      "a meal the day does not have",
      planWith([{ day: "mon", mealId: "supper", items: [banana("a")] }]),
    ],
    [
      "two entries for one day and meal",
      planWith([
        { ...MONDAY_BREAKFAST, items: [banana("a")] },
        { ...MONDAY_BREAKFAST, items: [banana("b")] },
      ]),
    ],
    ["an entry with no items", mondayBreakfastOf()],
    [
      "more items than a meal holds",
      mondayBreakfastOf(...bananas(MOST_ITEMS_IN_A_MEAL + 1)),
    ],
    [
      "one item id in two meals",
      planWith([
        { ...MONDAY_BREAKFAST, items: [banana("a")] },
        { ...SUNDAY_LUNCH, items: [porridge("a")] },
      ]),
    ],
    ["an empty item id", mondayBreakfastOf(banana(""))],
  ])("rejects %s", (_case, plan) => {
    // act
    const wellFormed = MealFilling.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(false);
  });

  it.each<[string, PlacedItem]>([
    ...[0, 1.5, 100_000].flatMap((grams): [string, PlacedItem][] => [
      [`${grams} grams of a food`, banana("a", { grams })],
      [
        `${grams} grams of an ingredient`,
        porridge("a", { ingredients: [oats(), oats({ grams })] }),
      ],
    ]),
    ...["", "a".repeat(81), " Oats", "Oats "].flatMap(
      (name): [string, PlacedItem][] => [
        [`a food named "${name}"`, banana("a", { name })],
        [`a recipe named "${name}"`, porridge("a", { name })],
        [
          `an ingredient named "${name}"`,
          porridge("a", { ingredients: [oats({ name })] }),
        ],
      ],
    ),
    ...[-1, 1.5, 10_000].flatMap((minutes): [string, PlacedItem][] => [
      [
        `${minutes} minutes to prepare`,
        porridge("a", { prepMinutes: minutes }),
      ],
      [`${minutes} minutes to cook`, porridge("a", { cookMinutes: minutes })],
    ]),
    [
      "instructions of 2,001 characters",
      porridge("a", { instructions: "a".repeat(2_001) }),
    ],
    ...(["kcal", "protein", "carb", "fat"] as const).flatMap((value) =>
      [-1, 10_000].flatMap((amount): [string, PlacedItem][] => [
        [
          `${amount} ${value} per 100 g of a food`,
          banana("a", {
            per100g: { ...banana("a").per100g, [value]: amount },
          }),
        ],
        [
          `${amount} ${value} per 100 g of an ingredient`,
          porridge("a", {
            ingredients: [
              oats({ per100g: { ...oats().per100g, [value]: amount } }),
            ],
          }),
        ],
      ]),
    ),
    [
      "a cooking method the library does not have",
      porridge("a", { ingredients: [oats({ method: "microwaved" })] }),
    ],
  ])("rejects %s", (_case, item) => {
    // act
    const wellFormed = MealFilling.isWellFormed(mondayBreakfastOf(item));

    // assert
    expect(wellFormed).toBe(false);
  });
});

describe("MealFilling copying to other days", () => {
  function countingIds(): () => string {
    let count = 0;

    return () => `copy-${++count}`;
  }

  const MONDAY_PORRIDGE_AND_BANANA = [
    porridge("a"),
    banana("b", { grams: 90 }),
  ];

  it("replaces the same meal on each chosen day, in the same order, under new ids", () => {
    // arrange
    const plan = planWith([
      { ...MONDAY_BREAKFAST, items: MONDAY_PORRIDGE_AND_BANANA },
      { day: "tue", mealId: "breakfast", items: [banana("c")] },
    ]);

    // act
    const copied = MealFilling.withMealCopied(plan, MONDAY_BREAKFAST, {
      days: ["tue", "sun"],
      newId: countingIds(),
    });

    // assert
    expect(
      MealFilling.itemsOf(copied, { day: "tue", mealId: "breakfast" }),
    ).toEqual([porridge("copy-1"), banana("copy-2", { grams: 90 })]);
    expect(
      MealFilling.itemsOf(copied, { day: "sun", mealId: "breakfast" }),
    ).toEqual([porridge("copy-3"), banana("copy-4", { grams: 90 })]);
    expect(MealFilling.itemsOf(copied, MONDAY_BREAKFAST)).toEqual(
      MONDAY_PORRIDGE_AND_BANANA,
    );
  });

  it("leaves the other meals and days as they were", () => {
    // arrange
    const plan = planWith([
      { ...MONDAY_BREAKFAST, items: [banana("a")] },
      { day: "tue", mealId: "lunch", items: [banana("b")] },
      { day: "wed", mealId: "breakfast", items: [banana("c")] },
    ]);

    // act
    const copied = MealFilling.withMealCopied(plan, MONDAY_BREAKFAST, {
      days: ["tue"],
      newId: countingIds(),
    });

    // assert
    expect(
      MealFilling.itemsOf(copied, { day: "tue", mealId: "lunch" }),
    ).toEqual([banana("b")]);
    expect(
      MealFilling.itemsOf(copied, { day: "wed", mealId: "breakfast" }),
    ).toEqual([banana("c")]);
  });

  it("brings along whatever an item holds", () => {
    // arrange
    const plan = mondayBreakfastOf({
      ...banana("a"),
      servings: 2,
    } as PlacedItem);

    // act
    const copied = MealFilling.withMealCopied(plan, MONDAY_BREAKFAST, {
      days: ["tue"],
      newId: countingIds(),
    });

    // assert
    expect(
      MealFilling.itemsOf(copied, { day: "tue", mealId: "breakfast" }),
    ).toEqual([{ ...banana("copy-1"), servings: 2 }]);
  });

  it("copies every meal of a day and empties the ones the day leaves empty", () => {
    // arrange
    const plan = planWith([
      { ...MONDAY_BREAKFAST, items: [banana("a")] },
      { day: "fri", mealId: "breakfast", items: [banana("b")] },
      { day: "fri", mealId: "lunch", items: [banana("c")] },
    ]);

    // act
    const copied = MealFilling.withDayCopied(plan, "mon", {
      days: ["fri"],
      newId: countingIds(),
    });

    // assert
    expect(
      MealFilling.itemsOf(copied, { day: "fri", mealId: "breakfast" }),
    ).toEqual([banana("copy-1")]);
    expect(
      MealFilling.itemsOf(copied, { day: "fri", mealId: "lunch" }),
    ).toEqual([]);
    expect(copied.filledMeals).toHaveLength(2);
  });

  it("keeps the plan well formed when a copy is copied again", () => {
    // arrange
    const newId = countingIds();
    const once = MealFilling.withMealCopied(
      mondayBreakfastOf(banana("a")),
      MONDAY_BREAKFAST,
      { days: ["tue"], newId },
    );

    // act
    const copied = MealFilling.withDayCopied(once, "tue", {
      days: ["wed", "thu"],
      newId,
    });

    // assert
    expect(MealFilling.isWellFormed(copied)).toBe(true);
    expect(MealFilling.daysHolding(copied, "breakfast")).toEqual([
      "mon",
      "tue",
      "wed",
      "thu",
    ]);
  });

  it("changes a copy without changing its original", () => {
    // arrange
    const copied = MealFilling.withMealCopied(
      mondayBreakfastOf(banana("a")),
      MONDAY_BREAKFAST,
      { days: ["tue"], newId: countingIds() },
    );

    // act
    const changed = MealFilling.withFoodGrams(copied, "copy-1", 10);

    // assert
    expect(MealFilling.itemsOf(changed, MONDAY_BREAKFAST)).toEqual([
      banana("a"),
    ]);
  });

  it("copies nothing from an empty meal or an empty day", () => {
    // arrange
    const plan = mondayBreakfastOf(banana("a"));
    const copy = { days: ["mon" as const], newId: countingIds() };

    // act
    const fromMeal = MealFilling.withMealCopied(plan, SUNDAY_LUNCH, copy);
    const fromDay = MealFilling.withDayCopied(plan, "sun", copy);

    // assert
    expect(fromMeal).toBe(plan);
    expect(fromDay).toBe(plan);
  });

  it("never copies a meal onto its own day", () => {
    // arrange
    const plan = mondayBreakfastOf(banana("a"));

    // act
    const copied = MealFilling.withMealCopied(plan, MONDAY_BREAKFAST, {
      days: ["mon"],
      newId: countingIds(),
    });

    // assert
    expect(MealFilling.itemsOf(copied, MONDAY_BREAKFAST)).toEqual([
      banana("a"),
    ]);
  });

  it("lists the meals a day holds, in the order of the meals", () => {
    // arrange
    const plan = planWith([
      { ...MONDAY_LUNCH, items: [banana("a")] },
      { ...MONDAY_BREAKFAST, items: [banana("b")] },
    ]);

    // act
    const monday = MealFilling.mealsHeldOn(plan, "mon");
    const tuesday = MealFilling.mealsHeldOn(plan, "tue");

    // assert
    expect(monday.map(({ id }) => id)).toEqual(["breakfast", "lunch"]);
    expect(tuesday).toEqual([]);
  });
});
