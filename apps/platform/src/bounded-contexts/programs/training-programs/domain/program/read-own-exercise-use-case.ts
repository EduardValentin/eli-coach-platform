import type { LibraryExercise } from "./library-exercise";
import type { LibraryExercisesPort } from "./library-exercises-port";
import type { OwnClientPort } from "./own-client-port";
import type { ProgramStorePort } from "./program-store-port";

type ReadOwnExerciseCommand = { authSubjectId: string; exerciseId: string };

export type OwnExerciseReading =
  | { status: "not-found" }
  | {
      status: "exercise";
      exercise: LibraryExercise;
      cues: string[];
      swaps: LibraryExercise[];
    };

type ReadOwnExerciseUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  libraryExercisesPort: Pick<LibraryExercisesPort, "listUsedByProgram">;
};

const NOT_FOUND: OwnExerciseReading = Object.freeze({ status: "not-found" });

export class ReadOwnExerciseUseCase {
  constructor(private readonly options: ReadOwnExerciseUseCaseOptions) {}

  async execute({
    authSubjectId,
    exerciseId,
  }: ReadOwnExerciseCommand): Promise<OwnExerciseReading> {
    const { ownClientPort, programStorePort, libraryExercisesPort } =
      this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);
    const program = clientId
      ? await programStorePort.findByClientId(clientId)
      : null;

    if (!program?.publishedExerciseIds().has(exerciseId)) {
      return NOT_FOUND;
    }

    const swapIds = program.publishedSwapIdsOf(exerciseId);
    const listed = await libraryExercisesPort.listUsedByProgram([
      exerciseId,
      ...swapIds,
    ]);
    const byId = new Map(
      listed.map((listedExercise) => [
        listedExercise.id,
        { ...listedExercise, archived: false },
      ]),
    );
    const exercise = byId.get(exerciseId);

    if (!exercise) {
      return NOT_FOUND;
    }

    return {
      status: "exercise",
      exercise,
      cues: program.publishedCuesOf(exerciseId, exercise.cues),
      swaps: swapIds.flatMap((swapId) => byId.get(swapId) ?? []),
    };
  }
}
