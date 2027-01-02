import type { CoachingEndedPort } from "./coaching-ended-port";
import type { OwnClientPort } from "./own-client-port";
import type { ProgramStorePort } from "./program-store-port";
import type {
  RecipePhotoOpening,
  RecipePhotoRequest,
  RecipePhotosPort,
} from "./recipe-photos-port";

type OpenOwnRecipePhotoCommand = RecipePhotoRequest & {
  authSubjectId: string;
};

type OpenOwnRecipePhotoUseCaseOptions = {
  ownClientPort: OwnClientPort;
  coachingEndedPort: CoachingEndedPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  recipePhotosPort: Pick<RecipePhotosPort, "open">;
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

    if (!program?.publishedRecipeIds().has(request.recipeId)) {
      return NOT_FOUND;
    }

    return recipePhotosPort.open(request);
  }
}
