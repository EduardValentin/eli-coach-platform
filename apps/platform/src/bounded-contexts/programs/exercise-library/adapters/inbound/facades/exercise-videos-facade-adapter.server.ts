import type { OpenAdmittedExerciseVideoUseCase } from "~/bounded-contexts/programs/exercise-library/domain/exercise";
import type {
  ExerciseVideoAnswer,
  ExerciseVideoRequest,
  ExerciseVideosFacade,
} from "~/bounded-contexts/programs/exercise-library/public/exercise-videos-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type ExerciseVideosFacadeAdapterOptions = {
  openAdmittedExerciseVideoUseCase: OpenAdmittedExerciseVideoUseCase;
  unitOfWork: UnitOfWork;
};

export class ExerciseVideosFacadeAdapter implements ExerciseVideosFacade {
  constructor(private readonly options: ExerciseVideosFacadeAdapterOptions) {}

  openVideo(request: ExerciseVideoRequest): Promise<ExerciseVideoAnswer> {
    return this.options.unitOfWork(() =>
      this.options.openAdmittedExerciseVideoUseCase.execute(request),
    );
  }
}
