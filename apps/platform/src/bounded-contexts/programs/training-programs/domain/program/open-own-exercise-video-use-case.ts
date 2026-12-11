import type { CoachingEndedPort } from "./coaching-ended-port";
import type {
  ExerciseVideoOpening,
  ExerciseVideoRequest,
  ExerciseVideosPort,
} from "./exercise-videos-port";
import type { OwnClientPort } from "./own-client-port";
import type { ProgramStorePort } from "./program-store-port";

type OpenOwnExerciseVideoCommand = ExerciseVideoRequest & {
  authSubjectId: string;
};

type OpenOwnExerciseVideoUseCaseOptions = {
  ownClientPort: OwnClientPort;
  coachingEndedPort: CoachingEndedPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  exerciseVideosPort: ExerciseVideosPort;
};

const NOT_FOUND: ExerciseVideoOpening = { status: "not-found" };

export class OpenOwnExerciseVideoUseCase {
  constructor(private readonly options: OpenOwnExerciseVideoUseCaseOptions) {}

  async execute({
    authSubjectId,
    ...request
  }: OpenOwnExerciseVideoCommand): Promise<ExerciseVideoOpening> {
    const {
      ownClientPort,
      coachingEndedPort,
      programStorePort,
      exerciseVideosPort,
    } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);

    if (!clientId || (await coachingEndedPort.hasEnded(clientId))) {
      return NOT_FOUND;
    }

    const program = await programStorePort.findByClientId(clientId);

    if (!program?.publishedExerciseIds().has(request.exerciseId)) {
      return NOT_FOUND;
    }

    return exerciseVideosPort.open(request);
  }
}
