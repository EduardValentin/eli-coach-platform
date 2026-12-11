import type { ExerciseLibraryPort } from "./exercise-library-port";
import { ExerciseVideoAccess } from "./exercise-video-access";
import type {
  ExerciseVideoStorePort,
  RequestedByteRange,
} from "./exercise-video-store-port";
import type { ExerciseVideoViewer } from "./exercise-video-viewer";
import {
  openStoredExerciseVideo,
  type OpenExerciseVideoResult,
} from "./open-stored-exercise-video";

export type { OpenExerciseVideoResult };

type OpenExerciseVideoCommand = {
  viewer: ExerciseVideoViewer;
  exerciseId: string;
  videoId: string;
  requested: RequestedByteRange | null;
};

type OpenExerciseVideoUseCaseOptions = {
  exerciseLibraryPort: Pick<ExerciseLibraryPort, "find">;
  exerciseVideoStorePort: Pick<ExerciseVideoStorePort, "open">;
};

const NOT_FOUND: OpenExerciseVideoResult = { status: "not-found" };

export class OpenExerciseVideoUseCase {
  private readonly access = new ExerciseVideoAccess();

  constructor(private readonly options: OpenExerciseVideoUseCaseOptions) {}

  async execute(
    command: OpenExerciseVideoCommand,
  ): Promise<OpenExerciseVideoResult> {
    const ownerAccountId = await this.access.libraryOwnerAccountIdFor(
      command.viewer,
    );

    if (!ownerAccountId) return NOT_FOUND;

    const exercise = await this.options.exerciseLibraryPort.find({
      ownerAccountId,
      exerciseId: command.exerciseId,
    });

    if (!exercise) return NOT_FOUND;
    if (!(await this.access.admits(command.viewer, exercise))) return NOT_FOUND;

    return openStoredExerciseVideo(
      {
        exerciseVideoStorePort: this.options.exerciseVideoStorePort,
        video: exercise.video,
        videoId: command.videoId,
      },
      command.requested,
    );
  }
}
