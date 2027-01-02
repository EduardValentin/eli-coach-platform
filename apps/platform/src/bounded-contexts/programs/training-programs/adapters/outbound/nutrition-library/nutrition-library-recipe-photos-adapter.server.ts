import type {
  RecipePhotoOpening,
  RecipePhotoRequest,
  RecipePhotosPort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { RecipePhotosFacade } from "~/bounded-contexts/programs/nutrition-library/public/recipe-photos-facade";

export class NutritionLibraryRecipePhotosAdapter implements RecipePhotosPort {
  constructor(private readonly recipePhotosFacade: RecipePhotosFacade) {}

  currentPhotoIdOf(recipeId: string): Promise<string | null> {
    return this.recipePhotosFacade.currentPhotoIdOf(recipeId);
  }

  open(request: RecipePhotoRequest): Promise<RecipePhotoOpening> {
    return this.recipePhotosFacade.openPhoto(request);
  }
}
