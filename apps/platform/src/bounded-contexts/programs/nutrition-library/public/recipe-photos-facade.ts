import type { OpenRecipePhotoResult } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";

export type RecipePhotoRequest = {
  recipeId: string;
  photoId: string;
};

export type RecipePhotoAnswer = OpenRecipePhotoResult;

/**
 * Answers for any recipe, whoever owns it and archived or not: the caller
 * decides who may read before it asks.
 */
export interface RecipePhotosFacade {
  currentPhotoIdOf(recipeId: string): Promise<string | null>;
  openPhoto(request: RecipePhotoRequest): Promise<RecipePhotoAnswer>;
}
