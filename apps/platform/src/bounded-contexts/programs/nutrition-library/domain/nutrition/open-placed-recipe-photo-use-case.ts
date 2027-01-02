import type { RecipeLibraryPort } from "./recipe-library-port";
import { RecipePhoto, type OpenRecipePhotoResult } from "./recipe-photo";
import type { RecipePhotoStorePort } from "./recipe-photo-store-port";

type OpenPlacedRecipePhotoCommand = {
  recipeId: string;
  photoId: string;
};

type OpenPlacedRecipePhotoUseCaseOptions = {
  recipeLibraryPort: Pick<RecipeLibraryPort, "findById">;
  recipePhotoStorePort: Pick<RecipePhotoStorePort, "open">;
};

export class OpenPlacedRecipePhotoUseCase {
  constructor(private readonly options: OpenPlacedRecipePhotoUseCaseOptions) {}

  async execute(
    command: OpenPlacedRecipePhotoCommand,
  ): Promise<OpenRecipePhotoResult> {
    const recipe = await this.options.recipeLibraryPort.findById(
      command.recipeId,
    );

    return RecipePhoto.openCurrent({
      photo: recipe?.photo,
      photoId: command.photoId,
      recipePhotoStorePort: this.options.recipePhotoStorePort,
    });
  }
}
