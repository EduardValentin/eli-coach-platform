import type { RecipeLibraryPort } from "./recipe-library-port";

type ReadPlacedRecipePhotoIdUseCaseOptions = {
  recipeLibraryPort: Pick<RecipeLibraryPort, "findById">;
};

export class ReadPlacedRecipePhotoIdUseCase {
  constructor(
    private readonly options: ReadPlacedRecipePhotoIdUseCaseOptions,
  ) {}

  async execute(recipeId: string): Promise<string | null> {
    const recipe = await this.options.recipeLibraryPort.findById(recipeId);

    return recipe?.photo?.photoId ?? null;
  }
}
