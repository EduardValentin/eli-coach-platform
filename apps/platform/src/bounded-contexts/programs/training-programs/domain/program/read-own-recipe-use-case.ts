import type { OwnClientPort } from "./own-client-port";
import type { RecipeReading } from "./placed-recipe-reading";
import type { ProgramStorePort } from "./program-store-port";
import type { RecipePhotosPort } from "./recipe-photos-port";

type ReadOwnRecipeCommand = {
  authSubjectId: string;
  placedRecipeId: string;
  versionNumber: number | null;
};

export type OwnRecipeReading =
  | { status: "not-found" }
  | { status: "recipe"; recipe: RecipeReading; photoId: string | null };

type ReadOwnRecipeUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  recipePhotosPort: Pick<RecipePhotosPort, "currentPhotoIdOf">;
};

const NOT_FOUND: OwnRecipeReading = Object.freeze({ status: "not-found" });

export class ReadOwnRecipeUseCase {
  constructor(private readonly options: ReadOwnRecipeUseCaseOptions) {}

  async execute({
    authSubjectId,
    ...request
  }: ReadOwnRecipeCommand): Promise<OwnRecipeReading> {
    const { ownClientPort, programStorePort, recipePhotosPort } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);
    const program = clientId
      ? await programStorePort.findByClientId(clientId)
      : null;
    const recipe = program?.publishedRecipe(request);

    if (!recipe) {
      return NOT_FOUND;
    }

    return {
      status: "recipe",
      recipe,
      photoId: await recipePhotosPort.currentPhotoIdOf(recipe.libraryRecipeId),
    };
  }
}
