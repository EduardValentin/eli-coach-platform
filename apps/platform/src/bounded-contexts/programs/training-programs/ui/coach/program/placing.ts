import {
  MealFilling,
  MealTotals,
  type DailyTargets,
  type FoodValuesPer100g,
  type MealPlan,
  type MealTimeTag,
  type PlaceableFood,
  type PlaceableRecipe,
  type PlacedFood,
  type PlacedRecipe,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { PhaseWeek } from "./phase-week";

const TRAILING_NUMBER_PATTERN = /\s*\d+$/;

function per100gOf({
  kcal,
  protein,
  carb,
  fat,
}: FoodValuesPer100g): FoodValuesPer100g {
  return { kcal, protein, carb, fat };
}

export function placedRecipeFrom(
  recipe: PlaceableRecipe,
  id: string,
): PlacedRecipe {
  return {
    id,
    kind: "recipe",
    recipeId: recipe.recipeId,
    name: recipe.name,
    icon: recipe.icon,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    instructions: recipe.instructions,
    ingredients: recipe.ingredients.map((ingredient) => ({
      foodId: ingredient.foodId,
      name: ingredient.name,
      grams: ingredient.grams,
      method: ingredient.method,
      per100g: per100gOf(ingredient),
    })),
  };
}

export function recipeFactsOf(recipe: PlaceableRecipe) {
  return {
    name: recipe.name,
    tagIds: recipe.tagIds,
    macros: MealTotals.ofItem(placedRecipeFrom(recipe, recipe.recipeId)),
    totalMinutes: recipe.prepMinutes + recipe.cookMinutes,
  };
}

export function placedFoodFrom(
  food: PlaceableFood,
  { id, grams }: { id: string; grams: number },
): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: food.foodId,
    name: food.name,
    icon: food.icon,
    grams,
    per100g: per100gOf(food),
  };
}

export function mealTimeTagFor(
  mealName: string,
  tags: readonly MealTimeTag[],
): MealTimeTag | undefined {
  const mealTime = mealName
    .trim()
    .replace(TRAILING_NUMBER_PATTERN, "")
    .toLowerCase();

  return tags.find((tag) => tag.label.toLowerCase() === mealTime);
}

/** The whole calories left for each empty meal of the day, or null when there is no target or nothing is left. */
export function remainingShare(
  plan: MealPlan,
  day: Weekday,
  targets: DailyTargets | undefined,
): number | null {
  const dailyCalories = targets?.dailyCalories ?? null;
  if (dailyCalories === null) return null;
  const emptyMeals = MealFilling.emptySlots(plan).filter(
    (slot) => slot.day === day,
  ).length;
  const remaining = dailyCalories - MealTotals.ofDay(plan, day).kcal;
  const share = Math.round(remaining / Math.max(emptyMeals, 1));

  return share > 0 ? share : null;
}

/** The calories of the phase's change that its extras do not hold yet, or null when nothing is left. */
export function extrasShare(
  plan: MealPlan,
  { phase, change }: PhaseWeek,
): number | null {
  const share = change - MealTotals.ofExtras(plan, phase).kcal;

  return share > 0 ? share : null;
}

function byName(one: PlaceableRecipe, other: PlaceableRecipe): number {
  return one.name.localeCompare(other.name, undefined, { sensitivity: "base" });
}

export function closestFirst(
  recipes: readonly PlaceableRecipe[],
  share: number | null,
): PlaceableRecipe[] {
  const named = [...recipes].sort(byName);
  if (share === null) return named;

  return named
    .map((recipe) => {
      const placed = placedRecipeFrom(recipe, recipe.recipeId);

      return {
        recipe,
        distance: Math.abs(MealTotals.ofItem(placed).kcal - share),
      };
    })
    .sort((one, other) => one.distance - other.distance)
    .map(({ recipe }) => recipe);
}
