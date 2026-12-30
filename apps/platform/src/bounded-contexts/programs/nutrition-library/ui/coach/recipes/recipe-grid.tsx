import type { NutritionTagView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import type { RecipeCardView } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import type { LibraryReturnState } from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/library-address";

import { RecipeCard } from "./recipe-card";

type RecipeGridProps = {
  recipes: readonly RecipeCardView[];
  returnState: LibraryReturnState;
  tags: readonly NutritionTagView[];
};

export function RecipeGrid({ recipes, returnState, tags }: RecipeGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {recipes.map((recipe) => (
        <RecipeCard
          key={recipe.id}
          recipe={recipe}
          returnState={returnState}
          tags={tags}
        />
      ))}
    </div>
  );
}
