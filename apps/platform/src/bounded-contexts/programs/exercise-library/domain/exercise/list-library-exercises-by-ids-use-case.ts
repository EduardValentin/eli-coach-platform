import type { ExerciseLibraryPort } from "./exercise-library-port";
import type { LibraryExerciseEntry } from "./list-library-exercises-use-case";

type ListLibraryExercisesByIdsUseCaseOptions = {
  exerciseLibraryPort: Pick<ExerciseLibraryPort, "listByIds">;
};

export class ListLibraryExercisesByIdsUseCase {
  constructor(
    private readonly options: ListLibraryExercisesByIdsUseCaseOptions,
  ) {}

  async execute(
    exerciseIds: readonly string[],
  ): Promise<LibraryExerciseEntry[]> {
    const exercises =
      await this.options.exerciseLibraryPort.listByIds(exerciseIds);

    return exercises.map((exercise) => ({
      ...exercise.toSnapshot(),
      status: exercise.status,
    }));
  }
}
