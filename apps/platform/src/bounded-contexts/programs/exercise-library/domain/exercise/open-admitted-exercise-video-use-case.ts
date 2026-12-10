import type { ExerciseLibraryPort } from "./exercise-library-port";
import type {
  ExerciseVideoStorePort,
  RequestedByteRange,
} from "./exercise-video-store-port";
import type { OpenExerciseVideoResult } from "./open-exercise-video-use-case";

type OpenAdmittedExerciseVideoCommand = {
  exerciseId: string;
  videoId: string;
  requested: RequestedByteRange | null;
};

type OpenAdmittedExerciseVideoUseCaseOptions = {
  exerciseLibraryPort: Pick<ExerciseLibraryPort, "findById">;
  exerciseVideoStorePort: Pick<ExerciseVideoStorePort, "open">;
};

const NOT_FOUND: OpenExerciseVideoResult = { status: "not-found" };

export class OpenAdmittedExerciseVideoUseCase {
  constructor(
    private readonly options: OpenAdmittedExerciseVideoUseCaseOptions,
  ) {}

  async execute(
    command: OpenAdmittedExerciseVideoCommand,
  ): Promise<OpenExerciseVideoResult> {
    const exercise = await this.options.exerciseLibraryPort.findById(
      command.exerciseId,
    );
    const video = exercise?.video;

    if (!video?.isStoredAs(command.videoId)) return NOT_FOUND;

    const opening = await this.options.exerciseVideoStorePort.open(
      video.videoId,
      command.requested,
    );

    switch (opening.status) {
      case "missing":
        return NOT_FOUND;
      case "unsatisfiable":
        return opening;
      case "opened":
        return { ...opening, mediaType: video.mediaType };
    }
  }
}
