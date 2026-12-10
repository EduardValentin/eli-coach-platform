import type { ExerciseLibraryPort } from "./exercise-library-port";
import type {
  ExerciseVideoStorePort,
  RequestedByteRange,
} from "./exercise-video-store-port";
import {
  openStoredExerciseVideo,
  type OpenExerciseVideoResult,
} from "./open-stored-exercise-video";

type OpenAdmittedExerciseVideoCommand = {
  exerciseId: string;
  videoId: string;
  requested: RequestedByteRange | null;
};

type OpenAdmittedExerciseVideoUseCaseOptions = {
  exerciseLibraryPort: Pick<ExerciseLibraryPort, "findById">;
  exerciseVideoStorePort: Pick<ExerciseVideoStorePort, "open">;
};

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

    return openStoredExerciseVideo(
      {
        exerciseVideoStorePort: this.options.exerciseVideoStorePort,
        video: exercise?.video,
        videoId: command.videoId,
      },
      command.requested,
    );
  }
}
