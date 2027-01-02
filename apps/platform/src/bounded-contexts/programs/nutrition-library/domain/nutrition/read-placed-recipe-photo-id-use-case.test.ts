import { describe, expect, it, vi } from "vitest";

import { ReadPlacedRecipePhotoIdUseCase } from "./read-placed-recipe-photo-id-use-case";
import { Recipe, type RecipeSnapshot } from "./recipe";
import type { RecipeLibraryPort } from "./recipe-library-port";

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

function createUseCase(snapshot: RecipeSnapshot = PORRIDGE) {
  const recipes = {
    findById: vi.fn(async (recipeId: string) =>
      snapshot.id === recipeId ? Recipe.reconstitute(snapshot) : null,
    ),
  } satisfies Pick<RecipeLibraryPort, "findById">;

  return {
    readPlacedRecipePhotoIdUseCase: new ReadPlacedRecipePhotoIdUseCase({
      recipeLibraryPort: recipes,
    }),
    recipes,
  };
}

describe("ReadPlacedRecipePhotoIdUseCase", () => {
  it("gives the id of the recipe's photo, asking for the recipe by its id alone", async () => {
    // arrange
    const { readPlacedRecipePhotoIdUseCase, recipes } = createUseCase();

    // act
    const photoId = await readPlacedRecipePhotoIdUseCase.execute(RECIPE_ID);

    // assert
    expect(photoId).toBe(PHOTO_ID);
    expect(recipes.findById).toHaveBeenCalledExactlyOnceWith(RECIPE_ID);
  });

  it("gives the id of an archived recipe's photo", async () => {
    // arrange
    const { readPlacedRecipePhotoIdUseCase } = createUseCase({
      ...PORRIDGE,
      archivedAt: new Date("2026-11-01T09:00:00.000Z"),
    });

    // act
    const photoId = await readPlacedRecipePhotoIdUseCase.execute(RECIPE_ID);

    // assert
    expect(photoId).toBe(PHOTO_ID);
  });

  it("gives none for a recipe without a photo", async () => {
    // arrange
    const { readPlacedRecipePhotoIdUseCase } = createUseCase({
      ...PORRIDGE,
      photo: null,
    });

    // act
    const photoId = await readPlacedRecipePhotoIdUseCase.execute(RECIPE_ID);

    // assert
    expect(photoId).toBeNull();
  });

  it("gives none for an unknown recipe", async () => {
    // arrange
    const { readPlacedRecipePhotoIdUseCase } = createUseCase();

    // act
    const photoId = await readPlacedRecipePhotoIdUseCase.execute(
      "r0000000-0000-4000-8000-000000000009",
    );

    // assert
    expect(photoId).toBeNull();
  });
});
