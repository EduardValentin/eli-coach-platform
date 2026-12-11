import type {
  OpenExerciseVideoResult,
  RequestedByteRange,
} from "~/bounded-contexts/programs/exercise-library/domain/exercise";

export type ExerciseVideoRequest = {
  exerciseId: string;
  videoId: string;
  requested: RequestedByteRange | null;
};

export type ExerciseVideoAnswer = OpenExerciseVideoResult;

export interface ExerciseVideosFacade {
  openVideo(request: ExerciseVideoRequest): Promise<ExerciseVideoAnswer>;
}
