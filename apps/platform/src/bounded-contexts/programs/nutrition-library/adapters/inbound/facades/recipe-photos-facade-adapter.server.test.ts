import { describe, expect, it, vi } from "vitest";

import type {
  OpenPlacedRecipePhotoUseCase,
  OpenRecipePhotoResult,
  ReadPlacedRecipePhotoIdUseCase,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { RecipePhotosFacadeAdapter } from "./recipe-photos-facade-adapter.server";

const RECIPE_ID = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const PHOTO_ID = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";

function recipePhotosFacadeAdapterAnswering(answers: {
  currentPhotoId: string | null;
  opening: OpenRecipePhotoResult;
}) {
  let unitsOfWorkOpened = 0;
  const readPhotoId = vi.fn(async () => answers.currentPhotoId);
  const openPhoto = vi.fn(async () => answers.opening);
  const unitOfWork: UnitOfWork = async (work) => {
    unitsOfWorkOpened += 1;

    return work();
  };

  return {
    recipePhotosFacadeAdapter: new RecipePhotosFacadeAdapter({
      readPlacedRecipePhotoIdUseCase: {
        execute: readPhotoId,
      } as unknown as ReadPlacedRecipePhotoIdUseCase,
      openPlacedRecipePhotoUseCase: {
        execute: openPhoto,
      } as unknown as OpenPlacedRecipePhotoUseCase,
      unitOfWork,
    }),
    readPhotoId,
    openPhoto,
    unitsOfWorkOpened: () => unitsOfWorkOpened,
  };
}

describe("RecipePhotosFacadeAdapter", () => {
  it("answers the current photo id the use case gives for the asked recipe, inside a unit of work", async () => {
    // arrange
    const { recipePhotosFacadeAdapter, readPhotoId, unitsOfWorkOpened } =
      recipePhotosFacadeAdapterAnswering({
        currentPhotoId: PHOTO_ID,
        opening: { status: "not-found" },
      });

    // act
    const photoId = await recipePhotosFacadeAdapter.currentPhotoIdOf(RECIPE_ID);

    // assert
    expect(photoId).toBe(PHOTO_ID);
    expect(readPhotoId).toHaveBeenCalledExactlyOnceWith(RECIPE_ID);
    expect(unitsOfWorkOpened()).toBe(1);
  });

  it("answers what the use case answers for the asked recipe and photo, inside a unit of work", async () => {
    // arrange
    const opening: OpenRecipePhotoResult = { status: "not-found" };
    const { recipePhotosFacadeAdapter, openPhoto, unitsOfWorkOpened } =
      recipePhotosFacadeAdapterAnswering({ currentPhotoId: null, opening });
    const request = { recipeId: RECIPE_ID, photoId: PHOTO_ID };

    // act
    const answer = await recipePhotosFacadeAdapter.openPhoto(request);

    // assert
    expect(answer).toBe(opening);
    expect(openPhoto).toHaveBeenCalledExactlyOnceWith(request);
    expect(unitsOfWorkOpened()).toBe(1);
  });
});
