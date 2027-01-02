import type { RecipeReading } from "~/bounded-contexts/programs/training-programs/domain/program";

export type OwnRecipe = Omit<
  RecipeReading,
  "placedRecipeId" | "libraryRecipeId"
> & { photoPath: string | null };

export type OwnRecipeView =
  { state: "not-found" } | { state: "recipe"; recipe: OwnRecipe };
