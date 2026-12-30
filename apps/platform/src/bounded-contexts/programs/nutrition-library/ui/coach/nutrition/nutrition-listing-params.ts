import { FOOD_LISTING_PARAMS } from "~/bounded-contexts/programs/nutrition-library/ui/coach/foods/food-listing-params";
import { RECIPE_LISTING_PARAMS } from "~/bounded-contexts/programs/nutrition-library/ui/coach/recipes/recipe-listing-params";

export const NUTRITION_LISTING_PARAMS: readonly string[] = [
  ...new Set([
    ...Object.values(FOOD_LISTING_PARAMS),
    ...Object.values(RECIPE_LISTING_PARAMS),
  ]),
];
