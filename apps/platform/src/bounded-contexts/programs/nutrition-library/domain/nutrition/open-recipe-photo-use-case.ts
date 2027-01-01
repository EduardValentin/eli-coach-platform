import type { RecipeLibraryPort } from "./recipe-library-port";
import { RecipePhoto, type OpenRecipePhotoResult } from "./recipe-photo";
import type { RecipePhotoStorePort } from "./recipe-photo-store-port";
import type { RecipePhotoViewer } from "./recipe-photo-viewer";

type OpenRecipePhotoCommand = {
  viewer: RecipePhotoViewer;
  recipeId: string;
  photoId: string;
};

type OpenRecipePhotoUseCaseOptions = {
  recipeLibraryPort: Pick<RecipeLibraryPort, "find">;
  recipePhotoStorePort: Pick<RecipePhotoStorePort, "open">;
};

export class OpenRecipePhotoUseCase {
  constructor(private readonly options: OpenRecipePhotoUseCaseOptions) {}

  async execute(
    command: OpenRecipePhotoCommand,
  ): Promise<OpenRecipePhotoResult> {
    const ownerAccountId = this.ownerAccountIdOf(command.viewer);

    if (!ownerAccountId) return { status: "not-found" };

    const recipe = await this.options.recipeLibraryPort.find({
      ownerAccountId,
      recipeId: command.recipeId,
    });

    return RecipePhoto.openCurrent({
      photo: recipe?.photo,
      photoId: command.photoId,
      recipePhotoStorePort: this.options.recipePhotoStorePort,
    });
  }

  private ownerAccountIdOf(viewer: RecipePhotoViewer): string | null {
    switch (viewer.kind) {
      case "coach":
        return viewer.accountId;
      case "client":
      case "visitor":
        return null;
    }
  }
}
