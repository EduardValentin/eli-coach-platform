import type {
  OpenPlacedRecipePhotoUseCase,
  ReadPlacedRecipePhotoIdUseCase,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type {
  RecipePhotoAnswer,
  RecipePhotoRequest,
  RecipePhotosFacade,
} from "~/bounded-contexts/programs/nutrition-library/public/recipe-photos-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type RecipePhotosFacadeAdapterOptions = {
  readPlacedRecipePhotoIdUseCase: ReadPlacedRecipePhotoIdUseCase;
  openPlacedRecipePhotoUseCase: OpenPlacedRecipePhotoUseCase;
  unitOfWork: UnitOfWork;
};

export class RecipePhotosFacadeAdapter implements RecipePhotosFacade {
  constructor(private readonly options: RecipePhotosFacadeAdapterOptions) {}

  currentPhotoIdOf(recipeId: string): Promise<string | null> {
    return this.options.unitOfWork(() =>
      this.options.readPlacedRecipePhotoIdUseCase.execute(recipeId),
    );
  }

  openPhoto(request: RecipePhotoRequest): Promise<RecipePhotoAnswer> {
    return this.options.unitOfWork(() =>
      this.options.openPlacedRecipePhotoUseCase.execute(request),
    );
  }
}
