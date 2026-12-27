type FoodCreationFailedIncident = {
  error: unknown;
};

type FoodEditFailedIncident = {
  foodId: string;
  error: unknown;
};

type FoodSavedIncident = {
  ownerAccountId: string;
  foodId: string;
};

type FoodSaveRefusedIncident = {
  ownerAccountId: string;
  foodId: string | null;
};

type RecipeCreationFailedIncident = {
  error: unknown;
};

type RecipeEditFailedIncident = {
  recipeId: string;
  error: unknown;
};

type RecipePhotoCleanupFailedIncident = {
  photoId: string;
  error: unknown;
};

type SwapGroupSavedIncident = {
  swapGroupId: string;
};

type SwapGroupDeletedIncident = {
  swapGroupId: string;
};

type SwapGroupCreationFailedIncident = {
  error: unknown;
};

type SwapGroupEditFailedIncident = {
  swapGroupId: string;
  error: unknown;
};

type SwapGroupDeletionFailedIncident = {
  swapGroupId: string;
  error: unknown;
};

export interface NutritionLibraryIncidentsPort {
  foodCreationFailed(incident: FoodCreationFailedIncident): void;
  foodEditFailed(incident: FoodEditFailedIncident): void;
  foodSaved(incident: FoodSavedIncident): void;
  foodSaveRefused(incident: FoodSaveRefusedIncident): void;
  recipeCreationFailed(incident: RecipeCreationFailedIncident): void;
  recipeEditFailed(incident: RecipeEditFailedIncident): void;
  recipePhotoCleanupFailed(incident: RecipePhotoCleanupFailedIncident): void;
  swapGroupSaved(incident: SwapGroupSavedIncident): void;
  swapGroupDeleted(incident: SwapGroupDeletedIncident): void;
  swapGroupCreationFailed(incident: SwapGroupCreationFailedIncident): void;
  swapGroupEditFailed(incident: SwapGroupEditFailedIncident): void;
  swapGroupDeletionFailed(incident: SwapGroupDeletionFailedIncident): void;
}
