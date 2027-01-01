import {
  MealFilling,
  type MealPlan,
  type MealSlot,
  type PlacedItem,
} from "./meal-filling";
import { MealTotals } from "./meal-totals";
import { WEEKDAYS, type Weekday } from "./vocabulary";

export type AllergenKey = string;

export type ClientAllergens =
  | { status: "not-asked" }
  | { status: "none" }
  | {
      status: "recorded";
      known: readonly AllergenKey[];
      inOwnWords: readonly string[];
    };

/** Recorded allergen keys, or null for a food nobody checked. A food the library no longer returns is absent and reads as not checked. */
export type FoodAllergens = Readonly<
  Record<string, readonly AllergenKey[] | null>
>;

export type PlacedFoodPlace = {
  slot: MealSlot;
  mealName: string;
  itemId: string;
  /** Null for a food placed on its own; the ingredient's index inside its recipe otherwise. */
  ingredientPosition: number | null;
  foodName: string;
  recipeName: string | null;
  /** Only for an ingredient its recipe lists more than once, to tell one from the other. */
  method: string | null;
};

export type NutritionWarning =
  | { code: "empty-meals"; count: number; first: MealSlot }
  /** Planned minus target, never 0. */
  | { code: "day-off-target"; day: Weekday; difference: number }
  | ({ code: "allergen-in-food"; allergens: AllergenKey[] } & PlacedFoodPlace)
  | ({ code: "unchecked-food" } & PlacedFoodPlace)
  | { code: "own-word-allergens"; entries: string[] }
  | { code: "allergens-not-asked" };

export type NutritionWarningFacts = {
  mealPlan: MealPlan | undefined;
  dailyCalories: number | null;
  clientAllergens: ClientAllergens;
  foodAllergens: FoodAllergens;
};

type FoodOccurrence = { foodId: string; place: PlacedFoodPlace };
type MealPlace = Pick<PlacedFoodPlace, "slot" | "mealName">;

export class NutritionWarnings {
  static of({
    mealPlan,
    dailyCalories,
    clientAllergens,
    foodAllergens,
  }: NutritionWarningFacts): NutritionWarning[] {
    if (!mealPlan || !NutritionWarnings.holdsFood(mealPlan)) return [];

    return [
      ...NutritionWarnings.emptyMeals(mealPlan),
      ...NutritionWarnings.daysOffTarget(mealPlan, dailyCalories),
      ...NutritionWarnings.foodWarnings(
        mealPlan,
        clientAllergens,
        foodAllergens,
      ),
      ...NutritionWarnings.profileWarnings(clientAllergens),
    ];
  }

  /** Where a warning points, so it stays the same warning while its numbers change. */
  static identityOf(warning: NutritionWarning): string {
    switch (warning.code) {
      case "empty-meals":
      case "own-word-allergens":
      case "allergens-not-asked":
        return warning.code;
      case "day-off-target":
        return `${warning.code}:${warning.day}`;
      case "allergen-in-food":
      case "unchecked-food":
        return `${warning.code}:${warning.itemId}:${warning.ingredientPosition ?? "food"}`;
    }
  }

  private static holdsFood(plan: MealPlan): boolean {
    return WEEKDAYS.some(
      (day) => MealFilling.mealsHeldOn(plan, day).length > 0,
    );
  }

  private static emptyMeals(plan: MealPlan): NutritionWarning[] {
    const empty = MealFilling.emptySlots(plan);
    if (empty.length === 0) return [];

    return [{ code: "empty-meals", count: empty.length, first: empty[0] }];
  }

  private static daysOffTarget(
    plan: MealPlan,
    dailyCalories: number | null,
  ): NutritionWarning[] {
    if (dailyCalories === null) return [];

    return WEEKDAYS.filter((day) => MealFilling.isFinished(plan, day))
      .map((day) => ({
        code: "day-off-target" as const,
        day,
        difference: MealTotals.ofDay(plan, day).kcal - dailyCalories,
      }))
      .filter(({ difference }) => difference !== 0);
  }

  private static foodWarnings(
    plan: MealPlan,
    clientAllergens: ClientAllergens,
    foodAllergens: FoodAllergens,
  ): NutritionWarning[] {
    if (clientAllergens.status !== "recorded") return [];
    const occurrences = NutritionWarnings.occurrencesIn(plan);

    return [
      ...occurrences.flatMap(({ foodId, place }): NutritionWarning[] => {
        const allergens = (foodAllergens[foodId] ?? []).filter((allergen) =>
          clientAllergens.known.includes(allergen),
        );

        return allergens.length === 0
          ? []
          : [{ code: "allergen-in-food", allergens, ...place }];
      }),
      ...occurrences
        .filter(({ foodId }) => (foodAllergens[foodId] ?? null) === null)
        .map(({ place }) => ({ code: "unchecked-food" as const, ...place })),
    ];
  }

  private static profileWarnings(
    clientAllergens: ClientAllergens,
  ): NutritionWarning[] {
    switch (clientAllergens.status) {
      case "not-asked":
        return [{ code: "allergens-not-asked" }];
      case "none":
        return [];
      case "recorded":
        return clientAllergens.inOwnWords.length === 0
          ? []
          : [
              {
                code: "own-word-allergens",
                entries: [...clientAllergens.inOwnWords],
              },
            ];
    }
  }

  private static occurrencesIn(plan: MealPlan): FoodOccurrence[] {
    return WEEKDAYS.flatMap((day) =>
      plan.meals.flatMap((meal) => {
        const slot = { day, mealId: meal.id };

        return MealFilling.itemsOf(plan, slot).flatMap((item) =>
          NutritionWarnings.occurrencesOf(item, { slot, mealName: meal.name }),
        );
      }),
    );
  }

  private static occurrencesOf(
    item: PlacedItem,
    mealPlace: MealPlace,
  ): FoodOccurrence[] {
    if (item.kind === "food") {
      return [
        {
          foodId: item.foodId,
          place: {
            ...mealPlace,
            itemId: item.id,
            ingredientPosition: null,
            foodName: item.name,
            recipeName: null,
            method: null,
          },
        },
      ];
    }

    return item.ingredients.map((ingredient, position) => ({
      foodId: ingredient.foodId,
      place: {
        ...mealPlace,
        itemId: item.id,
        ingredientPosition: position,
        foodName: ingredient.name,
        recipeName: item.name,
        method: MealFilling.methodTellingApart(ingredient, item),
      },
    }));
  }
}
