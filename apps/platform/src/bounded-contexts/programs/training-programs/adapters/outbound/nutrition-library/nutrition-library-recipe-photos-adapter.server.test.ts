import { describe, expect, it } from "vitest";

import type {
  RecipePhotoAnswer,
  RecipePhotoRequest,
  RecipePhotosFacade,
} from "~/bounded-contexts/programs/nutrition-library/public/recipe-photos-facade";

import { NutritionLibraryRecipePhotosAdapter } from "./nutrition-library-recipe-photos-adapter.server";

type Answers = { currentPhotoId: string | null; opening: RecipePhotoAnswer };

class RecipePhotosFacadeDouble implements RecipePhotosFacade {
  readonly askedForPhotoIdOf: string[] = [];
  readonly asked: RecipePhotoRequest[] = [];

  constructor(private readonly answers: Answers) {}

  async currentPhotoIdOf(recipeId: string): Promise<string | null> {
    this.askedForPhotoIdOf.push(recipeId);

    return this.answers.currentPhotoId;
  }

  async openPhoto(request: RecipePhotoRequest): Promise<RecipePhotoAnswer> {
    this.asked.push(request);

    return this.answers.opening;
  }
}

const NOT_FOUND: RecipePhotoAnswer = { status: "not-found" };

describe("NutritionLibraryRecipePhotosAdapter.currentPhotoIdOf", () => {
  it.each([["photo-1"], [null]])(
    "asks the library for the recipe and answers its photo id %s",
    async (currentPhotoId) => {
      // arrange
      const recipePhotosFacadeDouble = new RecipePhotosFacadeDouble({
        currentPhotoId,
        opening: NOT_FOUND,
      });

      // act
      const photoId = await new NutritionLibraryRecipePhotosAdapter(
        recipePhotosFacadeDouble,
      ).currentPhotoIdOf("recipe-1");

      // assert
      expect(recipePhotosFacadeDouble.askedForPhotoIdOf).toEqual(["recipe-1"]);
      expect(photoId).toBe(currentPhotoId);
    },
  );
});

describe("NutritionLibraryRecipePhotosAdapter.open", () => {
  it("asks the library for the request as given and answers what it opened", async () => {
    // arrange
    const opened: RecipePhotoAnswer = {
      status: "opened",
      mediaType: "image/webp",
      bytes: (async function* () {
        yield new Uint8Array([1, 2, 3]);
      })(),
      sizeBytes: 3,
    };
    const recipePhotosFacadeDouble = new RecipePhotosFacadeDouble({
      currentPhotoId: "photo-1",
      opening: opened,
    });
    const request: RecipePhotoRequest = {
      recipeId: "recipe-1",
      photoId: "photo-1",
    };

    // act
    const answer = await new NutritionLibraryRecipePhotosAdapter(
      recipePhotosFacadeDouble,
    ).open(request);

    // assert
    expect(recipePhotosFacadeDouble.asked).toEqual([request]);
    expect(answer).toBe(opened);
  });

  it("answers the library's not-found answer as it is", async () => {
    // arrange
    const adapter = new NutritionLibraryRecipePhotosAdapter(
      new RecipePhotosFacadeDouble({
        currentPhotoId: null,
        opening: NOT_FOUND,
      }),
    );

    // act
    const answer = await adapter.open({
      recipeId: "recipe-1",
      photoId: "photo-1",
    });

    // assert
    expect(answer).toEqual({ status: "not-found" });
  });
});
