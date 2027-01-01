import type { OpenRecipePhotoResult } from "./open-recipe-photo-use-case";
import type { RecipeLibraryPort } from "./recipe-library-port";
import type { RecipePhotoStorePort } from "./recipe-photo-store-port";

type OpenPlacedRecipePhotoCommand = {
  recipeId: string;
  photoId: string;
};

type OpenPlacedRecipePhotoUseCaseOptions = {
  recipeLibraryPort: Pick<RecipeLibraryPort, "findById">;
  recipePhotoStorePort: Pick<RecipePhotoStorePort, "open">;
};

const NOT_FOUND: OpenRecipePhotoResult = { status: "not-found" };

export class OpenPlacedRecipePhotoUseCase {
  constructor(private readonly options: OpenPlacedRecipePhotoUseCaseOptions) {}

  async execute(
    command: OpenPlacedRecipePhotoCommand,
  ): Promise<OpenRecipePhotoResult> {
    const recipe = await this.options.recipeLibraryPort.findById(
      command.recipeId,
    );
    const photo = recipe?.photo;

    if (!photo?.isStoredAs(command.photoId)) return NOT_FOUND;

    const opening = await this.options.recipePhotoStorePort.open(photo.photoId);

    if (opening.status === "missing") return NOT_FOUND;

    return { ...opening, mediaType: photo.mediaType };
  }
}
