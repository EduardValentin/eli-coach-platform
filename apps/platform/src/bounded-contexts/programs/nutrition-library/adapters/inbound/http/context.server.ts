import { createContext, type RouterContext } from "react-router";

import type { FoodLibraryController } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/coach/food-library-controller.server";
import type { RecipeLibraryController } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/coach/recipe-library-controller.server";
import type { SwapGroupLibraryController } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/coach/swap-group-library-controller.server";

export type NutritionLibraryFeature = {
  foodLibraryController: FoodLibraryController;
  recipeLibraryController: RecipeLibraryController;
  swapGroupLibraryController: SwapGroupLibraryController;
};

export const nutritionLibraryContext: RouterContext<NutritionLibraryFeature> =
  createContext<NutritionLibraryFeature>();
