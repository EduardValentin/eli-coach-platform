import type { NutritionTagView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import type { RecipeCardView } from "~/bounded-contexts/programs/nutrition-library/public/recipes";

import { RecipeCard } from "./recipe-card";

type RecipeGridProps = {
  recipes: readonly RecipeCardView[];
  tags: readonly NutritionTagView[];
};

export function RecipeGrid({ recipes, tags }: RecipeGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {recipes.map((recipe) => (
        <RecipeCard key={recipe.id} recipe={recipe} tags={tags} />
      ))}
    </div>
  );
}
