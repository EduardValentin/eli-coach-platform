import type { NutritionLibraryIncidentsPort } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type { LoggerPort } from "~/shared/logging/logger-port.server";
import {
  errorClassOf,
  errorCodeOf,
} from "~/shared/logging/error-fields.server";

export class NutritionLibraryIncidentsAdapter implements NutritionLibraryIncidentsPort {
  constructor(private readonly loggerPort: LoggerPort) {}

  foodCreationFailed({
    error,
  }: Parameters<NutritionLibraryIncidentsPort["foodCreationFailed"]>[0]) {
    this.loggerPort.error("Food could not be created.", {
      errorCategory: "food_creation_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
    });
  }

  foodEditFailed({
    error,
    foodId,
  }: Parameters<NutritionLibraryIncidentsPort["foodEditFailed"]>[0]) {
    this.loggerPort.error("Food edit could not be written.", {
      errorCategory: "food_edit_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      foodId,
    });
  }

  foodSaved({
    foodId,
    ownerAccountId,
  }: Parameters<NutritionLibraryIncidentsPort["foodSaved"]>[0]) {
    this.loggerPort.info("Food saved.", {
      eventCategory: "food_saved",
      foodId,
      ownerAccountId,
    });
  }

  foodSaveRefused({
    foodId,
    ownerAccountId,
  }: Parameters<NutritionLibraryIncidentsPort["foodSaveRefused"]>[0]) {
    this.loggerPort.info("Food save refused.", {
      eventCategory: "food_save_refused",
      ...(foodId !== null && { foodId }),
      ownerAccountId,
    });
  }

  recipeCreationFailed({
    error,
  }: Parameters<NutritionLibraryIncidentsPort["recipeCreationFailed"]>[0]) {
    this.loggerPort.error("Recipe could not be created.", {
      errorCategory: "recipe_creation_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
    });
  }

  recipeEditFailed({
    error,
    recipeId,
  }: Parameters<NutritionLibraryIncidentsPort["recipeEditFailed"]>[0]) {
    this.loggerPort.error("Recipe edit could not be written.", {
      errorCategory: "recipe_edit_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      recipeId,
    });
  }

  recipePhotoCleanupFailed({
    error,
    photoId,
  }: Parameters<NutritionLibraryIncidentsPort["recipePhotoCleanupFailed"]>[0]) {
    this.loggerPort.error("Recipe photo file could not be removed.", {
      errorCategory: "recipe_photo_cleanup_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      photoId,
    });
  }

  swapGroupSaved({
    swapGroupId,
  }: Parameters<NutritionLibraryIncidentsPort["swapGroupSaved"]>[0]) {
    this.loggerPort.info("Swap group saved.", {
      eventCategory: "swap_group_saved",
      swapGroupId,
    });
  }

  swapGroupDeleted({
    swapGroupId,
  }: Parameters<NutritionLibraryIncidentsPort["swapGroupDeleted"]>[0]) {
    this.loggerPort.info("Swap group deleted.", {
      eventCategory: "swap_group_deleted",
      swapGroupId,
    });
  }

  swapGroupCreationFailed({
    error,
  }: Parameters<NutritionLibraryIncidentsPort["swapGroupCreationFailed"]>[0]) {
    this.loggerPort.error("Swap group could not be created.", {
      errorCategory: "swap_group_creation_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
    });
  }

  swapGroupEditFailed({
    error,
    swapGroupId,
  }: Parameters<NutritionLibraryIncidentsPort["swapGroupEditFailed"]>[0]) {
    this.loggerPort.error("Swap group edit could not be written.", {
      errorCategory: "swap_group_edit_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      swapGroupId,
    });
  }

  swapGroupDeletionFailed({
    error,
    swapGroupId,
  }: Parameters<NutritionLibraryIncidentsPort["swapGroupDeletionFailed"]>[0]) {
    this.loggerPort.error("Swap group could not be deleted.", {
      errorCategory: "swap_group_deletion_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      swapGroupId,
    });
  }
}
