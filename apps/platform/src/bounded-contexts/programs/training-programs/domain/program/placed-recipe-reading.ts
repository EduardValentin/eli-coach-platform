import {
  MealFilling,
  type Meal,
  type PlacedAlternative,
  type PlacedRecipe,
} from "./meal-filling";
import { MealTotals, type Macros } from "./meal-totals";
import { MethodSteps } from "./method-steps";
import type { ProgramContent } from "./program-content";
import type { Weekday } from "./vocabulary";

type RecipeIngredientReading = {
  name: string;
  grams: number;
  method: string;
};

export type RecipeReading = {
  placedRecipeId: string;
  libraryRecipeId: string;
  name: string;
  icon: string | null;
  weekday: Weekday;
  mealName: string;
  servings: number;
  minutes: number;
  macros: Macros;
  ingredients: RecipeIngredientReading[];
  steps: string[];
};

type RecipeInMeal = { recipe: PlacedRecipe; weekday: Weekday; meal: Meal };
type AlternativeInMeal = Omit<RecipeInMeal, "recipe"> & {
  recipe: PlacedAlternative;
};

/** What a version gives its reader to cook a recipe placed in one of its meals, or an alternative of one. */
export class PlacedRecipeReading {
  static of(
    content: ProgramContent,
    placedRecipeId: string,
  ): RecipeReading | null {
    const placed = PlacedRecipeReading.recipesIn(content).find(
      ({ recipe }) => recipe.id === placedRecipeId,
    );

    return placed ? PlacedRecipeReading.readingOf(placed) : null;
  }

  /** The alternative as it is stored, at one serving, under the weekday and meal of the recipe it is an alternative of. */
  static ofAlternative(
    content: ProgramContent,
    alternativeId: string,
  ): RecipeReading | null {
    const alternative = PlacedRecipeReading.alternativesIn(content).find(
      ({ recipe }) => recipe.id === alternativeId,
    );

    return alternative ? PlacedRecipeReading.readingOf(alternative) : null;
  }

  static libraryRecipeIdsIn(content: ProgramContent): string[] {
    return PlacedRecipeReading.recipesIn(content).map(
      ({ recipe }) => recipe.recipeId,
    );
  }

  private static recipesIn(content: ProgramContent): RecipeInMeal[] {
    const { meals = [], filledMeals = [] } = content.nutrition?.mealPlan ?? {};

    return filledMeals.flatMap(({ day, mealId, items }) => {
      const meal = meals.find(({ id }) => id === mealId);
      if (!meal) return [];

      return items.flatMap((item) =>
        item.kind === "recipe" ? [{ recipe: item, weekday: day, meal }] : [],
      );
    });
  }

  private static alternativesIn(content: ProgramContent): AlternativeInMeal[] {
    return PlacedRecipeReading.recipesIn(content).flatMap(
      ({ recipe, ...place }) =>
        MealFilling.alternativesOf(recipe).map((alternative) => ({
          ...place,
          recipe: alternative,
        })),
    );
  }

  private static readingOf({
    recipe,
    weekday,
    meal,
  }: RecipeInMeal): RecipeReading {
    return {
      placedRecipeId: recipe.id,
      libraryRecipeId: recipe.recipeId,
      name: recipe.name,
      icon: recipe.icon,
      weekday,
      mealName: meal.name,
      servings: MealFilling.servingsOf(recipe),
      minutes: recipe.prepMinutes + recipe.cookMinutes,
      macros: MealTotals.ofItem(recipe),
      ingredients: recipe.ingredients.map(({ name, grams, method }) => ({
        name,
        grams,
        method,
      })),
      steps: MethodSteps.of(recipe.instructions),
    };
  }
}
