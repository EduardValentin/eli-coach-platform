import { describe, expect, it } from "vitest";

import {
  MealFilling,
  MOST_ALTERNATIVES,
  MOST_ITEMS_IN_A_MEAL,
  type FilledMeal,
  type MealSlot,
  type PhaseExtra,
  type PlacedAlternative,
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

function pudding(
  id: string,
  changes: Partial<PlacedAlternative> = {},
): PlacedAlternative {
  return {
    id,
    kind: "recipe",
    recipeId: "recipe-pudding",
    name: "Chia pudding",
    icon: "bowl",
    prepMinutes: 10,
    cookMinutes: 0,
    instructions: "Leave overnight.",
    ingredients: [oats({ foodId: "food-chia", name: "Chia", method: "raw" })],
    ...changes,
  };
}

function puddings(count: number): PlacedAlternative[] {
  return Array.from({ length: count }, (_, index) =>
    pudding(`alternative-${index}`, { recipeId: `recipe-${index}` }),
  );
}

function countingIds(): () => string {
  let count = 0;

  return () => `copy-${++count}`;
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
    const plan = mondayBreakfastOf(
      banana("a"),
      porridge("c", { ingredients: [oats(), oats({ locked: true })] }),
    );
    const asGiven = structuredClone(plan);

    // act
    MealFilling.withItem(plan, MONDAY_BREAKFAST, banana("b"));
    MealFilling.withFoodGrams(plan, "a", 10);
    MealFilling.withoutItem(plan, "a");
    MealFilling.withRecipe(plan, porridge("c", { servings: 2 }));
    MealFilling.withIngredientGrams(plan, { itemId: "c", position: 0 }, 10);
    MealFilling.withIngredientLocked(plan, { itemId: "c", position: 0 });
    MealFilling.withIngredientUnlocked(plan, { itemId: "c", position: 1 });

    // assert
    expect(plan).toEqual(asGiven);
  });
});

describe("MealFilling.scaledTo", () => {
  it.each([
    { from: undefined, to: 1.5, grams: 60, scaled: 90 },
    { from: 2, to: 1, grams: 60, scaled: 30 },
    { from: 1, to: 1.15, grams: 50, scaled: 58 },
    { from: 1, to: 0.1, grams: 3, scaled: 1 },
    { from: 1, to: 20, grams: 99_999, scaled: 99_999 },
    { from: 1.5, to: 1.5, grams: 61, scaled: 61 },
  ])(
    "scales $grams g from $from to $to servings into $scaled g",
    ({ from, to, grams, scaled }) => {
      // arrange
      const recipe = porridge("a", {
        servings: from,
        ingredients: [oats({ grams, locked: true })],
      });

      // act
      const fitted = MealFilling.scaledTo(recipe, to);

      // assert
      expect(fitted).toEqual(
        porridge("a", {
          servings: to,
          ingredients: [oats({ grams: scaled, locked: true })],
        }),
      );
    },
  );

  it("scales every ingredient", () => {
    // arrange
    const recipe = porridge("a", {
      ingredients: [oats({ grams: 60 }), oats({ grams: 25 })],
    });

    // act
    const fitted = MealFilling.scaledTo(recipe, 2);

    // assert
    expect(fitted.ingredients).toEqual([
      oats({ grams: 120 }),
      oats({ grams: 50 }),
    ]);
  });

  it("scales the grams as they are after an edit", () => {
    // arrange
    const plan = MealFilling.withIngredientGrams(
      mondayBreakfastOf(porridge("a")),
      { itemId: "a", position: 0 },
      70,
    );
    const [edited] = MealFilling.itemsOf(plan, MONDAY_BREAKFAST);

    // act
    const fitted = MealFilling.scaledTo(edited as PlacedRecipe, 2);

    // assert
    expect(fitted.ingredients).toEqual([oats({ grams: 140 })]);
  });

  it("never scales an ingredient away", () => {
    // arrange
    const recipe = porridge("a", { ingredients: [oats({ grams: 1 })] });

    // act
    const first = MealFilling.scaledTo(recipe, 0.1);
    const second = MealFilling.scaledTo(first, 0.2);
    const third = MealFilling.scaledTo(second, 0.1);

    // assert
    for (const { ingredients } of [first, second, third]) {
      expect(ingredients[0]?.grams).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("MealFilling.gramsAt", () => {
  it.each([
    { grams: 200, ratio: { from: 2160, to: 2124 }, scaled: 197 },
    { grams: 5, ratio: { from: 2, to: 3 }, scaled: 8 },
    { grams: 61, ratio: { from: 150, to: 150 }, scaled: 61 },
    { grams: 1, ratio: { from: 2400, to: 600 }, scaled: 1 },
    { grams: 99_999, ratio: { from: 1, to: 2 }, scaled: 99_999 },
  ])(
    "scales $grams g from $ratio.from to $ratio.to into $scaled g",
    ({ grams, ratio, scaled }) => {
      // act
      const fitted = MealFilling.gramsAt(grams, ratio);

      // assert
      expect(fitted).toBe(scaled);
    },
  );
});

describe("MealFilling fitting a placed recipe", () => {
  it("counts a recipe without servings as one", () => {
    // act
    const servings = [porridge("a"), porridge("a", { servings: 2.5 })].map(
      (recipe) => MealFilling.servingsOf(recipe),
    );

    // assert
    expect(servings).toEqual([1, 2.5]);
  });

  it("replaces only the recipe with the same id", () => {
    // arrange
    const plan = planWith([
      { ...MONDAY_BREAKFAST, items: [porridge("a")] },
      { ...SUNDAY_LUNCH, items: [porridge("b")] },
    ]);
    const fitted = porridge("a", { servings: 2 });

    // act
    const changed = MealFilling.withRecipe(plan, fitted);

    // assert
    expect(changed.filledMeals).toEqual([
      { ...MONDAY_BREAKFAST, items: [fitted] },
      { ...SUNDAY_LUNCH, items: [porridge("b")] },
    ]);
  });

  it("changes the grams of only the ingredient at the given place", () => {
    // arrange
    const plan = mondayBreakfastOf(
      porridge("a", { ingredients: [oats(), oats()] }),
      porridge("b", { ingredients: [oats(), oats()] }),
    );

    // act
    const changed = MealFilling.withIngredientGrams(
      plan,
      { itemId: "a", position: 1 },
      95,
    );

    // assert
    expect(changed).toEqual(
      mondayBreakfastOf(
        porridge("a", { ingredients: [oats(), oats({ grams: 95 })] }),
        porridge("b", { ingredients: [oats(), oats()] }),
      ),
    );
  });

  it("locks and unlocks only the ingredient at the given place", () => {
    // arrange
    const plan = mondayBreakfastOf(
      porridge("a", { ingredients: [oats(), oats()] }),
    );
    const place = { itemId: "a", position: 0 };

    // act
    const locked = MealFilling.withIngredientLocked(plan, place);
    const unlocked = MealFilling.withIngredientUnlocked(locked, place);

    // assert
    expect(locked).toEqual(
      mondayBreakfastOf(
        porridge("a", { ingredients: [oats({ locked: true }), oats()] }),
      ),
    );
    expect(unlocked).toStrictEqual(plan);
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
    ...[0.1, 1.15, 20].map((servings): [string, MealPlan] => [
      `a recipe at ${servings} servings`,
      mondayBreakfastOf(porridge("a", { servings })),
    ]),
    [
      "a locked ingredient",
      mondayBreakfastOf(
        porridge("a", { ingredients: [oats({ locked: true })] }),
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
    ...[0, 0.09, 1.234, 20.01, Number.NaN].map(
      (servings): [string, PlacedItem] => [
        `a recipe at ${servings} servings`,
        porridge("a", { servings }),
      ],
    ),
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

  it("brings along a recipe's servings, grams and locks, and fits the copy on its own", () => {
    // arrange
    const fitted = porridge("a", {
      servings: 1.5,
      ingredients: [oats({ grams: 95, locked: true })],
    });
    const copied = MealFilling.withMealCopied(
      mondayBreakfastOf(fitted),
      MONDAY_BREAKFAST,
      { days: ["tue"], newId: countingIds() },
    );
    const copy: PlacedRecipe = { ...fitted, id: "copy-1" };

    // act
    const changed = MealFilling.withIngredientUnlocked(
      MealFilling.withRecipe(copied, MealFilling.scaledTo(copy, 3)),
      { itemId: "copy-1", position: 0 },
    );

    // assert
    const tuesday: MealSlot = { day: "tue", mealId: "breakfast" };
    expect(MealFilling.itemsOf(copied, tuesday)).toEqual([copy]);
    expect(MealFilling.itemsOf(changed, tuesday)).toEqual([
      porridge("copy-1", { servings: 3, ingredients: [oats({ grams: 190 })] }),
    ]);
    expect(MealFilling.itemsOf(changed, MONDAY_BREAKFAST)).toEqual([fitted]);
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

describe("alternatives", () => {
  it("lists none for a recipe without alternatives", () => {
    // act
    const alternatives = MealFilling.alternativesOf(porridge("a"));

    // assert
    expect(alternatives).toEqual([]);
  });

  it("adds an alternative to the placed recipe", () => {
    // arrange
    const plan = mondayBreakfastOf(porridge("a"), porridge("b"), banana("c"));

    // act
    const changed = MealFilling.withAlternative(plan, "a", pudding("d"));

    // assert
    expect(changed).toEqual(
      mondayBreakfastOf(
        porridge("a", { alternatives: [pudding("d")] }),
        porridge("b"),
        banana("c"),
      ),
    );
  });

  it("adds an alternative after the ones already there", () => {
    // arrange
    const [first, second] = puddings(2);
    const plan = mondayBreakfastOf(porridge("a", { alternatives: [first] }));

    // act
    const changed = MealFilling.withAlternative(plan, "a", second);

    // assert
    expect(changed).toEqual(
      mondayBreakfastOf(porridge("a", { alternatives: [first, second] })),
    );
  });

  it.each<[string, PlacedItem, string, PlacedAlternative]>([
    [
      "at five alternatives",
      porridge("a", { alternatives: puddings(MOST_ALTERNATIVES) }),
      "a",
      pudding("b"),
    ],
    [
      "for the original's own recipe",
      porridge("a"),
      "a",
      pudding("b", { recipeId: "recipe-porridge" }),
    ],
    [
      "for a recipe already among the alternatives",
      porridge("a", { alternatives: [pudding("b")] }),
      "a",
      pudding("c"),
    ],
    ["for a food item", banana("a"), "a", pudding("b")],
    ["for an unknown item id", porridge("a"), "unknown", pudding("b")],
  ])("returns the plan unchanged %s", (_case, item, itemId, alternative) => {
    // arrange
    const plan = mondayBreakfastOf(item);

    // act
    const changed = MealFilling.withAlternative(plan, itemId, alternative);

    // assert
    expect(changed).toBe(plan);
  });

  it("removes an alternative and drops the key with the last one", () => {
    // arrange
    const [first, second] = puddings(2);
    const plan = mondayBreakfastOf(
      porridge("a", { alternatives: [first, second] }),
      banana("b"),
    );

    // act
    const withOne = MealFilling.withoutAlternative(plan, first.id);
    const withNone = MealFilling.withoutAlternative(withOne, second.id);

    // assert
    expect(withOne).toEqual(
      mondayBreakfastOf(porridge("a", { alternatives: [second] }), banana("b")),
    );
    expect(withNone).toStrictEqual(
      mondayBreakfastOf(porridge("a"), banana("b")),
    );
    expect(
      "alternatives" in MealFilling.itemsOf(withNone, MONDAY_BREAKFAST)[0],
    ).toBe(false);
  });

  it("removing the original removes its alternatives", () => {
    // arrange
    const plan = mondayBreakfastOf(
      porridge("a", { alternatives: puddings(2) }),
      banana("b"),
    );

    // act
    const changed = MealFilling.withoutItem(plan, "a");

    // assert
    expect(changed).toEqual(mondayBreakfastOf(banana("b")));
  });

  it.each([
    [
      "a meal",
      (plan: MealPlan, newId: () => string) =>
        MealFilling.withMealCopied(plan, MONDAY_BREAKFAST, {
          days: ["tue", "wed"],
          newId,
        }),
    ],
    [
      "a day",
      (plan: MealPlan, newId: () => string) =>
        MealFilling.withDayCopied(plan, "mon", {
          days: ["tue", "wed"],
          newId,
        }),
    ],
  ])("copies alternatives with new ids along with %s", (_case, copy) => {
    // arrange
    const source = porridge("a", { alternatives: puddings(2) });

    // act
    const copied = copy(mondayBreakfastOf(source), countingIds());

    // assert
    const copies = (["tue", "wed"] as const)
      .flatMap((day) =>
        MealFilling.itemsOf(copied, { day, mealId: "breakfast" }),
      )
      .filter((item) => item.kind === "recipe");
    const ids = [source, ...copies].flatMap((recipe) => [
      recipe.id,
      ...MealFilling.alternativesOf(recipe).map(({ id }) => id),
    ]);
    const content = puddings(2).map((alternative) => ({
      ...alternative,
      id: expect.any(String),
    }));

    expect(copies.map(MealFilling.alternativesOf)).toEqual([content, content]);
    expect(new Set(ids).size).toBe(9);
    expect(MealFilling.itemsOf(copied, MONDAY_BREAKFAST)).toEqual([source]);
  });

  it("adds no alternatives key to the copy of a recipe without them", () => {
    // act
    const copied = MealFilling.withMealCopied(
      mondayBreakfastOf(porridge("a")),
      MONDAY_BREAKFAST,
      { days: ["tue"], newId: countingIds() },
    );

    // assert
    expect(
      MealFilling.itemsOf(copied, { day: "tue", mealId: "breakfast" }),
    ).toStrictEqual([porridge("copy-1")]);
  });

  it.each<[string, MealPlan]>([
    ["a recipe without alternatives", mondayBreakfastOf(porridge("a"))],
    [
      "a recipe with the most alternatives",
      mondayBreakfastOf(
        porridge("a", { alternatives: puddings(MOST_ALTERNATIVES) }),
      ),
    ],
    [
      "one library recipe as an alternative of two recipes",
      mondayBreakfastOf(
        porridge("a", { alternatives: [pudding("b")] }),
        porridge("c", { alternatives: [pudding("d")] }),
      ),
    ],
  ])("accepts %s as well formed", (_case, plan) => {
    // act
    const wellFormed = MealFilling.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, MealPlan]>([
    [
      "six alternatives",
      mondayBreakfastOf(porridge("a", { alternatives: puddings(6) })),
    ],
    [
      "an alternative of the original's own recipe",
      mondayBreakfastOf(
        porridge("a", {
          alternatives: [pudding("b", { recipeId: "recipe-porridge" })],
        }),
      ),
    ],
    [
      "two alternatives of one recipe",
      mondayBreakfastOf(
        porridge("a", { alternatives: [pudding("b"), pudding("c")] }),
      ),
    ],
    [
      "an alternative with its original's id",
      mondayBreakfastOf(porridge("a", { alternatives: [pudding("a")] })),
    ],
    [
      "an alternative with the id of an item in another meal",
      planWith([
        {
          ...MONDAY_BREAKFAST,
          items: [porridge("a", { alternatives: [pudding("b")] })],
        },
        { ...SUNDAY_LUNCH, items: [banana("b")] },
      ]),
    ],
    [
      "two recipes' alternatives with one id",
      mondayBreakfastOf(
        porridge("a", { alternatives: [pudding("b")] }),
        porridge("c", { alternatives: [pudding("b")] }),
      ),
    ],
    [
      "an alternative with an empty id",
      mondayBreakfastOf(porridge("a", { alternatives: [pudding("")] })),
    ],
    [
      "an alternative with an empty name",
      mondayBreakfastOf(
        porridge("a", { alternatives: [pudding("b", { name: "" })] }),
      ),
    ],
    [
      "an alternative with zero grams of an ingredient",
      mondayBreakfastOf(
        porridge("a", {
          alternatives: [pudding("b", { ingredients: [oats({ grams: 0 })] })],
        }),
      ),
    ],
  ])("rejects %s", (_case, plan) => {
    // act
    const wellFormed = MealFilling.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(false);
  });
});

describe("MealFilling on the items of a phase extra", () => {
  function extraOf(...items: PlacedItem[]): PhaseExtra {
    return {
      id: "extra",
      phase: "luteal",
      name: "Extra snack",
      time: "21:00",
      items,
    };
  }

  function planWithExtraOf(...items: PlacedItem[]): MealPlan {
    return { ...planWith(), phaseExtras: [extraOf(...items)] };
  }

  it.each<[string, MealPlan, MealPlan]>([
    [
      "a food's grams",
      MealFilling.withFoodGrams(planWithExtraOf(banana("a")), "a", 80),
      planWithExtraOf(banana("a", { grams: 80 })),
    ],
    [
      "a recipe",
      MealFilling.withRecipe(
        planWithExtraOf(porridge("a")),
        porridge("a", { servings: 2 }),
      ),
      planWithExtraOf(porridge("a", { servings: 2 })),
    ],
    [
      "an ingredient's lock",
      MealFilling.withIngredientLocked(planWithExtraOf(porridge("a")), {
        itemId: "a",
        position: 0,
      }),
      planWithExtraOf(porridge("a", { ingredients: [oats({ locked: true })] })),
    ],
    [
      "a recipe's alternatives, one added",
      MealFilling.withAlternative(
        planWithExtraOf(porridge("a")),
        "a",
        pudding("b"),
      ),
      planWithExtraOf(porridge("a", { alternatives: [pudding("b")] })),
    ],
    [
      "a recipe's alternatives, one removed",
      MealFilling.withoutAlternative(
        planWithExtraOf(porridge("a", { alternatives: [pudding("b")] })),
        "b",
      ),
      planWithExtraOf(porridge("a")),
    ],
    [
      "its items, one removed",
      MealFilling.withoutItem(planWithExtraOf(banana("a"), porridge("b")), "a"),
      planWithExtraOf(porridge("b")),
    ],
  ])("changes %s", (_case, changed, expected) => {
    // assert
    expect(changed).toStrictEqual(expected);
  });

  it("keeps the extra when its only item is removed", () => {
    // act
    const emptied = MealFilling.withoutItem(planWithExtraOf(banana("a")), "a");

    // assert
    expect(emptied).toStrictEqual(planWithExtraOf());
  });

  it("is well formed when a meal and an extra hold different items", () => {
    // act
    const wellFormed = MealFilling.isWellFormed({
      ...mondayBreakfastOf(banana("a")),
      phaseExtras: [extraOf(banana("b"))],
    });

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, MealPlan]>([
    [
      "an extra's item that shares an id with a meal's",
      {
        ...mondayBreakfastOf(banana("a")),
        phaseExtras: [extraOf(banana("a"))],
      },
    ],
    [
      "an extra's item without an amount",
      planWithExtraOf(banana("a", { grams: 0 })),
    ],
  ])("is not well formed with %s", (_case, plan) => {
    // act
    const wellFormed = MealFilling.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(false);
  });
});
