import type { CyclePhase } from "./cycle-phase-port";
import { WEEKDAYS, type Weekday } from "./vocabulary";

export type FoodValuesPer100g = {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
};

export type PlacedFood = {
  id: string;
  kind: "food";
  foodId: string;
  name: string;
  icon: string;
  grams: number;
  per100g: FoodValuesPer100g;
};

export type PlacedIngredient = {
  foodId: string;
  name: string;
  grams: number;
  method: string;
  per100g: FoodValuesPer100g;
  locked?: boolean;
};

export type PlacedRecipe = {
  id: string;
  kind: "recipe";
  recipeId: string;
  name: string;
  icon: string | null;
  prepMinutes: number;
  cookMinutes: number;
  instructions: string;
  ingredients: PlacedIngredient[];
  servings?: number;
  alternatives?: PlacedAlternative[];
};

export type PlacedAlternative = Omit<
  PlacedRecipe,
  "alternatives" | "servings" | "ingredients"
> & { ingredients: Omit<PlacedIngredient, "locked">[] };

export type PlacedItem = PlacedRecipe | PlacedFood;
type IngredientPlace = { itemId: string; position: number };
export type MealSlot = { day: Weekday; mealId: string };
export type FilledMeal = MealSlot & { items: PlacedItem[] };
export type Meal = { id: string; name: string; time: string };
export type PhaseExtra = {
  id: string;
  phase: CyclePhase;
  name: string;
  time: string;
  items: PlacedItem[];
};
export type MealPlan = {
  meals: Meal[];
  filledMeals?: FilledMeal[];
  phaseExtras?: PhaseExtra[];
};
export type MealCopy = { days: readonly Weekday[]; newId: () => string };

export const MOST_ITEMS_IN_A_MEAL = 8;
export const MOST_ALTERNATIVES = 5;
export const MOST_GRAMS = 99_999;
export const LEAST_SERVINGS = 0.1;
export const MOST_SERVINGS = 20;

const LONGEST_PLACED_NAME = 80;
const LONGEST_INSTRUCTIONS = 2_000;
const MOST_MINUTES = 9_999;
const MOST_PER_100G = 9_999.99;
const COOKING_METHODS: readonly string[] = [
  "raw",
  "boiled",
  "grilled",
  "baked",
  "pan-fried",
  "steamed",
];

/** The food of the plan: copies of the coach's recipes and foods, placed in a meal of one day or in a phase extra. */
export class MealFilling {
  static itemsOf(plan: MealPlan, slot: MealSlot): PlacedItem[] {
    return (
      plan.filledMeals?.find((filled) => MealFilling.isSameSlot(filled, slot))
        ?.items ?? []
    );
  }

  /** Every item of the plan, in the meals of the week and in the phase extras. */
  static allItemsOf({
    filledMeals = [],
    phaseExtras = [],
  }: MealPlan): PlacedItem[] {
    return [...filledMeals, ...phaseExtras].flatMap(({ items }) => items);
  }

  static methodTellingApart(
    { name, method }: PlacedIngredient,
    { ingredients }: PlacedRecipe,
  ): string | null {
    return ingredients.filter((other) => other.name === name).length > 1
      ? method
      : null;
  }

  static withItem(plan: MealPlan, slot: MealSlot, item: PlacedItem): MealPlan {
    const items = MealFilling.itemsOf(plan, slot);
    if (items.length >= MOST_ITEMS_IN_A_MEAL) return plan;

    const { filledMeals = [] } = plan;
    if (items.length === 0) {
      const { day, mealId } = slot;

      return {
        ...plan,
        filledMeals: [...filledMeals, { day, mealId, items: [item] }],
      };
    }

    return {
      ...plan,
      filledMeals: filledMeals.map((filled) =>
        MealFilling.isSameSlot(filled, slot)
          ? { ...filled, items: [...items, item] }
          : filled,
      ),
    };
  }

  static withoutItem(plan: MealPlan, itemId: string): MealPlan {
    return MealFilling.withItemsChanged(plan, (items) =>
      items.filter((item) => item.id !== itemId),
    );
  }

  static withFoodGrams(
    plan: MealPlan,
    itemId: string,
    grams: number,
  ): MealPlan {
    return MealFilling.withItemsChanged(plan, (items) =>
      items.map((item) =>
        item.kind === "food" && item.id === itemId ? { ...item, grams } : item,
      ),
    );
  }

  static isServings(value: number): boolean {
    return (
      value >= LEAST_SERVINGS &&
      value <= MOST_SERVINGS &&
      Math.round(value * 100) / 100 === value
    );
  }

  static servingsOf(recipe: PlacedRecipe): number {
    return recipe.servings ?? 1;
  }

  static scaledTo(recipe: PlacedRecipe, servings: number): PlacedRecipe {
    const ratio = {
      from: Math.round(MealFilling.servingsOf(recipe) * 100),
      to: Math.round(servings * 100),
    };

    return {
      ...recipe,
      servings,
      ingredients: recipe.ingredients.map((ingredient) => ({
        ...ingredient,
        grams: MealFilling.gramsAt(ingredient.grams, ratio),
      })),
    };
  }

  static gramsAt(grams: number, ratio: { from: number; to: number }): number {
    const scaled = Math.round((grams * ratio.to) / ratio.from);

    return Math.min(Math.max(scaled, 1), MOST_GRAMS);
  }

  static withRecipe(plan: MealPlan, recipe: PlacedRecipe): MealPlan {
    return MealFilling.withRecipeChanged(plan, recipe.id, () => recipe);
  }

  static withIngredientGrams(
    plan: MealPlan,
    place: IngredientPlace,
    grams: number,
  ): MealPlan {
    return MealFilling.withIngredientChanged(plan, place, (ingredient) => ({
      ...ingredient,
      grams,
    }));
  }

  static withIngredientLocked(
    plan: MealPlan,
    place: IngredientPlace,
  ): MealPlan {
    return MealFilling.withIngredientChanged(plan, place, (ingredient) => ({
      ...ingredient,
      locked: true,
    }));
  }

  static withIngredientUnlocked(
    plan: MealPlan,
    place: IngredientPlace,
  ): MealPlan {
    return MealFilling.withIngredientChanged(
      plan,
      place,
      ({ locked: _locked, ...ingredient }) => ingredient,
    );
  }

  static alternativesOf(recipe: PlacedRecipe): PlacedAlternative[] {
    return recipe.alternatives ?? [];
  }

  static withAlternative(
    plan: MealPlan,
    itemId: string,
    alternative: PlacedAlternative,
  ): MealPlan {
    const original = MealFilling.allItemsOf(plan).find(
      (item) => item.id === itemId,
    );
    if (original?.kind !== "recipe") return plan;

    const changed: PlacedRecipe = {
      ...original,
      alternatives: [...MealFilling.alternativesOf(original), alternative],
    };

    return MealFilling.areAlternativesAllowed(changed)
      ? MealFilling.withRecipe(plan, changed)
      : plan;
  }

  static withoutAlternative(plan: MealPlan, alternativeId: string): MealPlan {
    return MealFilling.withItemsChanged(plan, (items) =>
      items.map((item) => {
        if (item.kind === "food" || item.alternatives === undefined) {
          return item;
        }

        const { alternatives, ...recipe } = item;
        const kept = alternatives.filter(({ id }) => id !== alternativeId);

        return kept.length > 0 ? { ...recipe, alternatives: kept } : recipe;
      }),
    );
  }

  static withMealCopied(
    plan: MealPlan,
    source: MealSlot,
    copy: MealCopy,
  ): MealPlan {
    return MealFilling.withSlotsCopied(plan, [source], copy);
  }

  static withDayCopied(
    plan: MealPlan,
    source: Weekday,
    copy: MealCopy,
  ): MealPlan {
    const slots = plan.meals.map((meal) => ({ day: source, mealId: meal.id }));

    return MealFilling.withSlotsCopied(plan, slots, copy);
  }

  static mealsHeldOn(plan: MealPlan, day: Weekday): Meal[] {
    return plan.meals.filter((meal) =>
      MealFilling.isFilled(plan, { day, mealId: meal.id }),
    );
  }

  static daysHolding(plan: MealPlan, mealId: string): Weekday[] {
    return WEEKDAYS.filter((day) =>
      MealFilling.isFilled(plan, { day, mealId }),
    );
  }

  static isFinished(plan: MealPlan, day: Weekday): boolean {
    return plan.meals.every((meal) =>
      MealFilling.isFilled(plan, { day, mealId: meal.id }),
    );
  }

  static emptySlots(plan: MealPlan): MealSlot[] {
    return MealFilling.slotsOf(plan).filter(
      (slot) => !MealFilling.isFilled(plan, slot),
    );
  }

  static nextEmptyAfter(plan: MealPlan, slot: MealSlot): MealSlot | undefined {
    const slots = MealFilling.slotsOf(plan);
    const place = slots.findIndex((other) =>
      MealFilling.isSameSlot(other, slot),
    );

    return [
      ...slots.slice(place + 1),
      ...slots.slice(0, Math.max(place, 0)),
    ].find((other) => !MealFilling.isFilled(plan, other));
  }

  static isWellFormed(plan: MealPlan): boolean {
    const { meals, filledMeals = [] } = plan;
    const mealIds = new Set(meals.map((meal) => meal.id));
    const items = MealFilling.allItemsOf(plan);
    const ids = items.flatMap((item) => [
      item.id,
      ...(item.kind === "recipe"
        ? MealFilling.alternativesOf(item).map(({ id }) => id)
        : []),
    ]);

    return (
      filledMeals.every(
        (filled, index) =>
          mealIds.has(filled.mealId) &&
          filled.items.length >= 1 &&
          filled.items.length <= MOST_ITEMS_IN_A_MEAL &&
          filledMeals.findIndex((other) =>
            MealFilling.isSameSlot(other, filled),
          ) === index,
      ) &&
      new Set(ids).size === ids.length &&
      items.every(MealFilling.isItemWellFormed)
    );
  }

  private static slotsOf(plan: MealPlan): MealSlot[] {
    return WEEKDAYS.flatMap((day) =>
      plan.meals.map((meal) => ({ day, mealId: meal.id })),
    );
  }

  private static isFilled(plan: MealPlan, slot: MealSlot): boolean {
    return MealFilling.itemsOf(plan, slot).length > 0;
  }

  private static isSameSlot(one: MealSlot, other: MealSlot): boolean {
    return one.day === other.day && one.mealId === other.mealId;
  }

  private static withItemsChanged(
    plan: MealPlan,
    change: (items: PlacedItem[]) => PlacedItem[],
  ): MealPlan {
    return {
      ...plan,
      ...(plan.filledMeals && {
        filledMeals: plan.filledMeals
          .map((filled) => ({ ...filled, items: change(filled.items) }))
          .filter((filled) => filled.items.length > 0),
      }),
      ...(plan.phaseExtras && {
        phaseExtras: plan.phaseExtras.map((extra) => ({
          ...extra,
          items: change(extra.items),
        })),
      }),
    };
  }

  private static withRecipeChanged(
    plan: MealPlan,
    itemId: string,
    change: (recipe: PlacedRecipe) => PlacedRecipe,
  ): MealPlan {
    return MealFilling.withItemsChanged(plan, (items) =>
      items.map((item) =>
        item.kind === "recipe" && item.id === itemId ? change(item) : item,
      ),
    );
  }

  private static withIngredientChanged(
    plan: MealPlan,
    { itemId, position }: IngredientPlace,
    change: (ingredient: PlacedIngredient) => PlacedIngredient,
  ): MealPlan {
    return MealFilling.withRecipeChanged(plan, itemId, (recipe) => ({
      ...recipe,
      ingredients: recipe.ingredients.map((ingredient, index) =>
        index === position ? change(ingredient) : ingredient,
      ),
    }));
  }

  private static withSlotsCopied(
    plan: MealPlan,
    sources: MealSlot[],
    { days, newId }: MealCopy,
  ): MealPlan {
    if (sources.every((source) => !MealFilling.isFilled(plan, source))) {
      return plan;
    }

    const targets = WEEKDAYS.filter(
      (day) =>
        days.includes(day) && sources.every((source) => source.day !== day),
    );
    const replaced = targets.flatMap((day) =>
      sources.map(({ mealId }) => ({ day, mealId })),
    );
    const kept = (plan.filledMeals ?? []).filter(
      (filled) =>
        !replaced.some((slot) => MealFilling.isSameSlot(filled, slot)),
    );
    const copies = targets.flatMap((day) =>
      sources
        .filter((source) => MealFilling.isFilled(plan, source))
        .map((source) => ({
          day,
          mealId: source.mealId,
          items: MealFilling.itemsOf(plan, source).map((item) =>
            MealFilling.copyOf(item, newId),
          ),
        })),
    );

    return { ...plan, filledMeals: [...kept, ...copies] };
  }

  private static copyOf(item: PlacedItem, newId: () => string): PlacedItem {
    const copy = { ...item, id: newId() };
    if (copy.kind === "food" || copy.alternatives === undefined) return copy;

    return {
      ...copy,
      alternatives: copy.alternatives.map((alternative) => ({
        ...alternative,
        id: newId(),
      })),
    };
  }

  private static areAlternativesAllowed(recipe: PlacedRecipe): boolean {
    const alternatives = MealFilling.alternativesOf(recipe);
    const recipeIds = [recipe, ...alternatives].map(({ recipeId }) => recipeId);

    return (
      alternatives.length <= MOST_ALTERNATIVES &&
      new Set(recipeIds).size === recipeIds.length
    );
  }

  private static isItemWellFormed(item: PlacedItem): boolean {
    if (item.id === "" || !MealFilling.isNameWellFormed(item.name)) {
      return false;
    }

    return item.kind === "food"
      ? MealFilling.isAmountWellFormed(item)
      : MealFilling.isRecipeWellFormed(item);
  }

  private static isRecipeWellFormed(recipe: PlacedRecipe): boolean {
    return (
      MealFilling.isWholeWithin(recipe.prepMinutes, 0, MOST_MINUTES) &&
      MealFilling.isWholeWithin(recipe.cookMinutes, 0, MOST_MINUTES) &&
      recipe.instructions.length <= LONGEST_INSTRUCTIONS &&
      MealFilling.isServings(MealFilling.servingsOf(recipe)) &&
      recipe.ingredients.every(
        (ingredient) =>
          MealFilling.isNameWellFormed(ingredient.name) &&
          COOKING_METHODS.includes(ingredient.method) &&
          MealFilling.isAmountWellFormed(ingredient),
      ) &&
      MealFilling.areAlternativesAllowed(recipe) &&
      MealFilling.alternativesOf(recipe).every(MealFilling.isItemWellFormed)
    );
  }

  private static isAmountWellFormed({
    grams,
    per100g: { kcal, protein, carb, fat },
  }: Pick<PlacedFood, "grams" | "per100g">): boolean {
    return (
      MealFilling.isWholeWithin(grams, 1, MOST_GRAMS) &&
      [kcal, protein, carb, fat].every(
        (value) => value >= 0 && value <= MOST_PER_100G,
      )
    );
  }

  private static isNameWellFormed(name: string): boolean {
    return (
      name !== "" && name === name.trim() && name.length <= LONGEST_PLACED_NAME
    );
  }

  private static isWholeWithin(
    value: number,
    least: number,
    most: number,
  ): boolean {
    return Number.isInteger(value) && value >= least && value <= most;
  }
}
