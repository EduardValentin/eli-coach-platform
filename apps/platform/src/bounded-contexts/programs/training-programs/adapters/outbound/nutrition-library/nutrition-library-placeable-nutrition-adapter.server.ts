import type {
  NutritionOwnershipQuestion,
  PlaceableNutrition,
  PlaceableNutritionPort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { PlaceableNutritionFacade } from "~/bounded-contexts/programs/nutrition-library/public/placeable-nutrition-facade";

export class NutritionLibraryPlaceableNutritionAdapter implements PlaceableNutritionPort {
  constructor(
    private readonly placeableNutritionFacade: PlaceableNutritionFacade,
  ) {}

  listFor(coachAccountId: string): Promise<PlaceableNutrition> {
    return this.placeableNutritionFacade.listPlaceable(coachAccountId);
  }

  ownsAll(question: NutritionOwnershipQuestion): Promise<boolean> {
    return this.placeableNutritionFacade.ownsAll(question);
  }
}
