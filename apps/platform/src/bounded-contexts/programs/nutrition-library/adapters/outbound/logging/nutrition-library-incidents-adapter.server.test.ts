import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsoleLoggerAdapter } from "~/shared/logging/console-logger-adapter.server";

import { NutritionLibraryIncidentsAdapter } from "./nutrition-library-incidents-adapter.server";

describe("NutritionLibraryIncidentsAdapter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs a food that could not be created by the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());
    const cause = Object.assign(new Error("secret row contents"), {
      code: "ECONNREFUSED",
    });

    // act
    nutritionLibraryIncidentsAdapter.foodCreationFailed({ error: cause });

    // assert
    expect(consoleError).toHaveBeenCalledWith("Food could not be created.", {
      errorCategory: "food_creation_failure",
      errorClass: "Error",
      errorCode: "ECONNREFUSED",
    });
  });

  it("logs a food edit that could not be written by its id and the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());
    const cause = Object.assign(new Error("secret row contents"), {
      code: "ECONNREFUSED",
    });

    // act
    nutritionLibraryIncidentsAdapter.foodEditFailed({
      foodId: "food-1",
      error: cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledWith(
      "Food edit could not be written.",
      {
        errorCategory: "food_edit_failure",
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
        foodId: "food-1",
      },
    );
  });

  it("logs a recipe that could not be created by the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());
    const cause = Object.assign(new Error("secret row contents"), {
      code: "ECONNREFUSED",
    });

    // act
    nutritionLibraryIncidentsAdapter.recipeCreationFailed({ error: cause });

    // assert
    expect(consoleError).toHaveBeenCalledWith("Recipe could not be created.", {
      errorCategory: "recipe_creation_failure",
      errorClass: "Error",
      errorCode: "ECONNREFUSED",
    });
  });

  it("logs a recipe photo file it could not remove by its photo id and the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());
    const cause = Object.assign(new Error("/srv/recipe-photos/photos/x"), {
      code: "EACCES",
    });

    // act
    nutritionLibraryIncidentsAdapter.recipePhotoCleanupFailed({
      photoId: "photo-1",
      error: cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledWith(
      "Recipe photo file could not be removed.",
      {
        errorCategory: "recipe_photo_cleanup_failure",
        errorClass: "Error",
        errorCode: "EACCES",
        photoId: "photo-1",
      },
    );
  });

  it("logs a recipe edit that could not be written by its id and the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());
    const cause = Object.assign(new Error("secret row contents"), {
      code: "ECONNREFUSED",
    });

    // act
    nutritionLibraryIncidentsAdapter.recipeEditFailed({
      recipeId: "recipe-1",
      error: cause,
    });

    // assert
    expect(consoleError).toHaveBeenCalledWith(
      "Recipe edit could not be written.",
      {
        errorCategory: "recipe_edit_failure",
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
        recipeId: "recipe-1",
      },
    );
  });

  it("logs a saved food by its id and its coach's account id only", () => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());

    // act
    nutritionLibraryIncidentsAdapter.foodSaved({
      ownerAccountId: "coach-account-1",
      foodId: "food-1",
    });

    // assert
    expect(consoleInfo.mock.calls).toStrictEqual([
      [
        "Food saved.",
        {
          eventCategory: "food_saved",
          foodId: "food-1",
          ownerAccountId: "coach-account-1",
        },
      ],
    ]);
  });

  it("logs a refused edit of a food by its id and its coach's account id only", () => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());

    // act
    nutritionLibraryIncidentsAdapter.foodSaveRefused({
      ownerAccountId: "coach-account-1",
      foodId: "food-1",
    });

    // assert
    expect(consoleInfo.mock.calls).toStrictEqual([
      [
        "Food save refused.",
        {
          eventCategory: "food_save_refused",
          foodId: "food-1",
          ownerAccountId: "coach-account-1",
        },
      ],
    ]);
  });

  it("logs a refused new food by its coach's account id only", () => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());

    // act
    nutritionLibraryIncidentsAdapter.foodSaveRefused({
      ownerAccountId: "coach-account-1",
      foodId: null,
    });

    // assert
    expect(consoleInfo.mock.calls).toStrictEqual([
      [
        "Food save refused.",
        {
          eventCategory: "food_save_refused",
          ownerAccountId: "coach-account-1",
        },
      ],
    ]);
  });

  it.each([
    [
      "swapGroupSaved",
      "Swap group saved.",
      { eventCategory: "swap_group_saved", swapGroupId: "group-1" },
    ],
    [
      "swapGroupDeleted",
      "Swap group deleted.",
      { eventCategory: "swap_group_deleted", swapGroupId: "group-1" },
    ],
  ] as const)("logs %s by the group's id only", (method, message, fields) => {
    // arrange
    const consoleInfo = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());

    // act
    nutritionLibraryIncidentsAdapter[method]({ swapGroupId: "group-1" });

    // assert
    expect(consoleInfo).toHaveBeenCalledExactlyOnceWith(message, fields);
  });

  it("logs a swap group that could not be created by the class and code of its cause only", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const nutritionLibraryIncidentsAdapter =
      new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());
    const cause = Object.assign(new Error("secret row contents"), {
      code: "ECONNREFUSED",
    });

    // act
    nutritionLibraryIncidentsAdapter.swapGroupCreationFailed({ error: cause });

    // assert
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "Swap group could not be created.",
      {
        errorCategory: "swap_group_creation_failure",
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
      },
    );
  });

  it.each([
    [
      "swapGroupEditFailed",
      "Swap group edit could not be written.",
      "swap_group_edit_failure",
    ],
    [
      "swapGroupDeletionFailed",
      "Swap group could not be deleted.",
      "swap_group_deletion_failure",
    ],
  ] as const)(
    "logs %s by the group's id and the class and code of its cause only",
    (method, message, errorCategory) => {
      // arrange
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const nutritionLibraryIncidentsAdapter =
        new NutritionLibraryIncidentsAdapter(new ConsoleLoggerAdapter());
      const cause = Object.assign(new Error("secret row contents"), {
        code: "ECONNREFUSED",
      });

      // act
      nutritionLibraryIncidentsAdapter[method]({
        swapGroupId: "group-1",
        error: cause,
      });

      // assert
      expect(consoleError).toHaveBeenCalledExactlyOnceWith(message, {
        errorCategory,
        errorClass: "Error",
        errorCode: "ECONNREFUSED",
        swapGroupId: "group-1",
      });
    },
  );
});
