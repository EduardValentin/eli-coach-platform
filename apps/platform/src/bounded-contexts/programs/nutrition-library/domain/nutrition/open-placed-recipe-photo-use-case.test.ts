import { describe, expect, it, vi } from "vitest";

import { OpenPlacedRecipePhotoUseCase } from "./open-placed-recipe-photo-use-case";
import { Recipe, type RecipeSnapshot } from "./recipe";
import type { RecipeLibraryPort } from "./recipe-library-port";
import type {
  RecipePhotoOpening,
  RecipePhotoStorePort,
} from "./recipe-photo-store-port";

const STORED_AT = new Date("2026-10-15T09:00:00.000Z");
const RECIPE_ID = "r0000000-0000-4000-8000-000000000001";
const PHOTO_ID = "7a1b0000-0000-4000-8000-000000000001";

const PORRIDGE: RecipeSnapshot = {
  id: RECIPE_ID,
  ownerAccountId: "c0000000-0000-4000-8000-000000000001",
  name: "Porridge",
  ingredients: [],
  prepMinutes: 5,
  cookMinutes: 10,
  instructions: "",
  icon: null,
  mealRoleIds: [],
  tagIds: [],
  photo: { photoId: PHOTO_ID },
  archivedAt: null,
  createdAt: STORED_AT,
  updatedAt: STORED_AT,
};

const BYTES: AsyncIterable<Uint8Array> = {
  async *[Symbol.asyncIterator]() {
    yield new Uint8Array([1, 2, 3]);
  },
};

function createUseCase(snapshot: RecipeSnapshot = PORRIDGE) {
  const recipes = {
    findById: vi.fn(async (recipeId: string) =>
      snapshot.id === recipeId ? Recipe.reconstitute(snapshot) : null,
    ),
  } satisfies Pick<RecipeLibraryPort, "findById">;
  const store = {
    open: vi.fn(async (_photoId: string): Promise<RecipePhotoOpening> => ({
      status: "opened",
      bytes: BYTES,
      sizeBytes: 3,
    })),
  } satisfies Pick<RecipePhotoStorePort, "open">;

  return {
    openPlacedRecipePhotoUseCase: new OpenPlacedRecipePhotoUseCase({
      recipeLibraryPort: recipes,
      recipePhotoStorePort: store,
    }),
    recipes,
    store,
  };
}

describe("OpenPlacedRecipePhotoUseCase", () => {
  it("opens the recipe's current photo as a WebP image, asking for the recipe by its id alone", async () => {
    // arrange
    const { openPlacedRecipePhotoUseCase, recipes, store } = createUseCase();

    // act
    const result = await openPlacedRecipePhotoUseCase.execute({
      recipeId: RECIPE_ID,
      photoId: PHOTO_ID,
    });

    // assert
    expect(result).toEqual({
      status: "opened",
      mediaType: "image/webp",
      bytes: BYTES,
      sizeBytes: 3,
    });
    expect(recipes.findById).toHaveBeenCalledExactlyOnceWith(RECIPE_ID);
    expect(store.open).toHaveBeenCalledExactlyOnceWith(PHOTO_ID);
  });

  it("opens an archived recipe's current photo", async () => {
    // arrange
    const { openPlacedRecipePhotoUseCase } = createUseCase({
      ...PORRIDGE,
      archivedAt: new Date("2026-11-01T09:00:00.000Z"),
    });

    // act
    const result = await openPlacedRecipePhotoUseCase.execute({
      recipeId: RECIPE_ID,
      photoId: PHOTO_ID,
    });

    // assert
    expect(result).toMatchObject({ status: "opened" });
  });

  it("answers not found for a photo id that is no longer the recipe's photo", async () => {
    // arrange
    const { openPlacedRecipePhotoUseCase, store } = createUseCase();

    // act
    const result = await openPlacedRecipePhotoUseCase.execute({
      recipeId: RECIPE_ID,
      photoId: "7a1b0000-0000-4000-8000-000000000000",
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(store.open).not.toHaveBeenCalled();
  });

  it("answers not found for a recipe without a photo", async () => {
    // arrange
    const { openPlacedRecipePhotoUseCase, store } = createUseCase({
      ...PORRIDGE,
      photo: null,
    });

    // act
    const result = await openPlacedRecipePhotoUseCase.execute({
      recipeId: RECIPE_ID,
      photoId: PHOTO_ID,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(store.open).not.toHaveBeenCalled();
  });

  it("answers not found for an unknown recipe", async () => {
    // arrange
    const { openPlacedRecipePhotoUseCase, store } = createUseCase();

    // act
    const result = await openPlacedRecipePhotoUseCase.execute({
      recipeId: "r0000000-0000-4000-8000-000000000009",
      photoId: PHOTO_ID,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(store.open).not.toHaveBeenCalled();
  });

  it("answers not found when the stored file has gone", async () => {
    // arrange
    const { openPlacedRecipePhotoUseCase, store } = createUseCase();
    store.open.mockResolvedValueOnce({ status: "missing" });

    // act
    const result = await openPlacedRecipePhotoUseCase.execute({
      recipeId: RECIPE_ID,
      photoId: PHOTO_ID,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
  });
});
