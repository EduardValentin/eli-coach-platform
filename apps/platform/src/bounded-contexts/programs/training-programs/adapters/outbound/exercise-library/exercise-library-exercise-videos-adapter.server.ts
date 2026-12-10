import type {
  ExerciseVideoOpening,
  ExerciseVideoRequest,
  ExerciseVideosPort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ExerciseVideosFacade } from "~/bounded-contexts/programs/exercise-library/public/exercise-videos-facade";

export class ExerciseLibraryExerciseVideosAdapter implements ExerciseVideosPort {
  constructor(private readonly exerciseVideosFacade: ExerciseVideosFacade) {}

  open(request: ExerciseVideoRequest): Promise<ExerciseVideoOpening> {
    return this.exerciseVideosFacade.openVideo(request);
  }
}
