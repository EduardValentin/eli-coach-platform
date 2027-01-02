import type { AllergenFactsReading } from "./allergen-facts-reading";
import type { OwnClientPort } from "./own-client-port";
import type { RecipeReading } from "./placed-recipe-reading";
import type { Program, RecipeRequest } from "./program";
import type { ProgramStorePort } from "./program-store-port";
import type { RecipePhotosPort } from "./recipe-photos-port";
import type { RecipeSwapsPort } from "./recipe-swaps-port";

type ReadOwnRecipeCommand = RecipeRequest & { authSubjectId: string };

export type OwnRecipeReading =
  | { status: "not-found" }
  | { status: "recipe"; recipe: RecipeReading; photoId: string | null };

type ReadOwnRecipeUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  recipePhotosPort: Pick<RecipePhotosPort, "currentPhotoIdOf">;
  recipeSwapsPort: Pick<RecipeSwapsPort, "listOf">;
  allergenFactsReading: AllergenFactsReading;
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
    const recipe =
      program &&
      (program.publishedRecipe(request) ??
        (await this.chosenAlternative(program, request)));

    if (!recipe) {
      return NOT_FOUND;
    }

    return {
      status: "recipe",
      recipe,
      photoId: await recipePhotosPort.currentPhotoIdOf(recipe.libraryRecipeId),
    };
  }

  private async chosenAlternative(
    program: Program,
    request: RecipeRequest,
  ): Promise<RecipeReading | null> {
    const { recipeSwapsPort, allergenFactsReading } = this.options;

    return program.chosenAlternative(request, {
      swaps: await recipeSwapsPort.listOf(program.id),
      facts: await allergenFactsReading.of(program),
    });
  }
}
