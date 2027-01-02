import type { AllergenFactsReading } from "./allergen-facts-reading";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { OwnClientPort } from "./own-client-port";
import type { Program } from "./program";
import type { ProgramStorePort } from "./program-store-port";
import type {
  RecipePhotoOpening,
  RecipePhotoRequest,
  RecipePhotosPort,
} from "./recipe-photos-port";
import type { RecipeSwapsPort } from "./recipe-swaps-port";

type OpenOwnRecipePhotoCommand = RecipePhotoRequest & {
  authSubjectId: string;
};

type OpenOwnRecipePhotoUseCaseOptions = {
  ownClientPort: OwnClientPort;
  coachingEndedPort: CoachingEndedPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  recipePhotosPort: Pick<RecipePhotosPort, "open">;
  recipeSwapsPort: Pick<RecipeSwapsPort, "listOf">;
  allergenFactsReading: AllergenFactsReading;
};

const NOT_FOUND: RecipePhotoOpening = { status: "not-found" };

export class OpenOwnRecipePhotoUseCase {
  constructor(private readonly options: OpenOwnRecipePhotoUseCaseOptions) {}

  async execute({
    authSubjectId,
    ...request
  }: OpenOwnRecipePhotoCommand): Promise<RecipePhotoOpening> {
    const {
      ownClientPort,
      coachingEndedPort,
      programStorePort,
      recipePhotosPort,
    } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);

    if (!clientId || (await coachingEndedPort.hasEnded(clientId))) {
      return NOT_FOUND;
    }

    const program = await programStorePort.findByClientId(clientId);

    if (!program || !(await this.isHers(program, request.recipeId))) {
      return NOT_FOUND;
    }

    return recipePhotosPort.open(request);
  }

  private async isHers(program: Program, recipeId: string): Promise<boolean> {
    const { recipeSwapsPort, allergenFactsReading } = this.options;

    if (program.publishedRecipeIds().has(recipeId)) {
      return true;
    }

    return program
      .chosenAlternativeRecipeIds({
        swaps: await recipeSwapsPort.listOf(program.id),
        facts: await allergenFactsReading.of(program),
      })
      .has(recipeId);
  }
}
