import { describe, expect, it } from "vitest";

import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  snapshotOf,
} from "~test-support/version-documents";

import type { PlacedAlternative, PlacedRecipe } from "./meal-filling";
import { Program } from "./program";
import type { ProgramContent } from "./program-content";
import {
  ReadOwnRecipeUseCase,
  type OwnRecipeReading,
} from "./read-own-recipe-use-case";

const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";
const OTHER_CLIENT_ID = "client-2";

const PORRIDGE_PHOTO_ID = "photo-porridge";

function porridgeOf(grams: number): PlacedRecipe {
  return {
    id: "item-porridge",
    kind: "recipe",
    recipeId: "porridge",
    name: "Porridge",
    icon: "pot",
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "1. Simmer the oats.\nServe warm.",
    ingredients: [
      {
        foodId: "oats",
        name: "Oats",
        grams,
        method: "boiled",
        per100g: { kcal: 380, protein: 13, carb: 68, fat: 7 },
      },
    ],
  };
}

const CURRY_ALTERNATIVE: PlacedAlternative = {
  ...porridgeOf(50),
  id: "alternative-curry",
  recipeId: "curry",
};

const DRAFTED_SALAD: PlacedRecipe = {
  ...porridgeOf(50),
  id: "item-salad",
  recipeId: "salad",
};

const MARIAS_SOUP: PlacedRecipe = {
  ...porridgeOf(50),
  id: "item-soup",
  recipeId: "soup",
};

function contentPlacing(...items: PlacedRecipe[]): ProgramContent {
  return {
    ...contentOf("Plan", []),
    nutrition: {
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        filledMeals: [{ day: "wed", mealId: "lunch", items }],
      },
    },
  };
}

function programOf(
  clientId: string,
  versions: ReturnType<typeof snapshotOf>[],
): Program {
  return Program.reconstitute({
    id: `program-${clientId}`,
    clientId,
    goal: "Build muscle",
    level: "intermediate",
    language: "ro",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: FIRST_PUBLISHED_AT,
    versions,
  });
}

const PROGRAM = programOf(CLIENT_ID, [
  snapshotOf(1, "superseded", contentPlacing(porridgeOf(40))),
  snapshotOf(
    2,
    "published",
    contentPlacing({ ...porridgeOf(60), alternatives: [CURRY_ALTERNATIVE] }),
  ),
  snapshotOf(3, "draft", contentPlacing(porridgeOf(80), DRAFTED_SALAD)),
]);

const OTHER_CLIENT_PROGRAM = programOf(OTHER_CLIENT_ID, [
  snapshotOf(1, "published", contentPlacing(MARIAS_SOUP)),
]);

type Arrangement = {
  clientId?: string | null;
  programs?: Program[];
  photoIds?: Record<string, string>;
};

type Asked = { placedRecipeId: string; versionNumber: number | null };

function arrangeUseCase({
  clientId = CLIENT_ID,
  programs = [PROGRAM, OTHER_CLIENT_PROGRAM],
  photoIds = { porridge: PORRIDGE_PHOTO_ID },
}: Arrangement = {}) {
  const photoAskedFor: string[] = [];
  const readOwnRecipeUseCase = new ReadOwnRecipeUseCase({
    ownClientPort: {
      clientIdOf: async (authSubjectId) =>
        authSubjectId === AUTH_SUBJECT_ID ? clientId : null,
    },
    programStorePort: {
      findByClientId: async (id) =>
        programs.find((program) => program.clientId === id) ?? null,
    },
    recipePhotosPort: {
      currentPhotoIdOf: async (recipeId) => {
        photoAskedFor.push(recipeId);

        return photoIds[recipeId] ?? null;
      },
    },
  });

  return {
    photoAskedFor,
    read: ({ placedRecipeId, versionNumber }: Asked) =>
      readOwnRecipeUseCase.execute({
        authSubjectId: AUTH_SUBJECT_ID,
        placedRecipeId,
        versionNumber,
      }),
  };
}

function recipeOf(reading: OwnRecipeReading) {
  if (reading.status !== "recipe") throw new Error("expected a recipe");

  return reading;
}

describe("ReadOwnRecipeUseCase", () => {
  it("reads a recipe her published version places, as that version holds it, with the library's current photo", async () => {
    // arrange
    const { read, photoAskedFor } = arrangeUseCase();

    // act
    const reading = await read({
      placedRecipeId: "item-porridge",
      versionNumber: 2,
    });

    // assert
    expect(reading).toEqual({
      status: "recipe",
      recipe: {
        placedRecipeId: "item-porridge",
        libraryRecipeId: "porridge",
        name: "Porridge",
        icon: "pot",
        weekday: "wed",
        mealName: "Lunch",
        servings: 1,
        minutes: 15,
        macros: { kcal: 228, protein: 8, carb: 41, fat: 4 },
        ingredients: [{ name: "Oats", grams: 60, method: "boiled" }],
        steps: ["Simmer the oats.", "Serve warm."],
      },
      photoId: PORRIDGE_PHOTO_ID,
    });
    expect(photoAskedFor).toEqual(["porridge"]);
  });

  it("reads no photo when the library gives none for the recipe", async () => {
    // arrange
    const { read } = arrangeUseCase({ photoIds: {} });

    // act
    const reading = await read({
      placedRecipeId: "item-porridge",
      versionNumber: 2,
    });

    // assert
    expect(recipeOf(reading).photoId).toBeNull();
  });

  it.each([
    ["the superseded version asked for", 1, 40],
    ["the published version asked for", 2, 60],
    ["the newest version that is no draft when none is asked for", null, 60],
  ])("reads the grams of %s", async (_case, versionNumber, grams) => {
    // arrange
    const { read } = arrangeUseCase();

    // act
    const reading = await read({
      placedRecipeId: "item-porridge",
      versionNumber,
    });

    // assert
    expect(
      recipeOf(reading).recipe.ingredients.map((each) => each.grams),
    ).toEqual([grams]);
  });

  it.each<[string, Asked]>([
    [
      "a recipe in the draft asked for by its number",
      { placedRecipeId: "item-porridge", versionNumber: 3 },
    ],
    [
      "a version number her program does not have",
      { placedRecipeId: "item-porridge", versionNumber: 9 },
    ],
    [
      "a recipe only her draft places",
      { placedRecipeId: "item-salad", versionNumber: null },
    ],
    [
      "an alternative of a recipe her published version places",
      { placedRecipeId: "alternative-curry", versionNumber: 2 },
    ],
    [
      "a recipe only another client's program places",
      { placedRecipeId: "item-soup", versionNumber: null },
    ],
    [
      "an id no version places",
      { placedRecipeId: "not-a-recipe", versionNumber: null },
    ],
  ])(
    "answers not-found for %s, without asking for a photo",
    async (_case, asked) => {
      // arrange
      const { read, photoAskedFor } = arrangeUseCase();

      // act
      const reading = await read(asked);

      // assert
      expect(reading).toEqual({ status: "not-found" });
      expect(photoAskedFor).toEqual([]);
    },
  );

  it("answers not-found for a client with no program", async () => {
    // arrange
    const { read, photoAskedFor } = arrangeUseCase({
      programs: [OTHER_CLIENT_PROGRAM],
    });

    // act
    const reading = await read({
      placedRecipeId: "item-porridge",
      versionNumber: null,
    });

    // assert
    expect(reading).toEqual({ status: "not-found" });
    expect(photoAskedFor).toEqual([]);
  });

  it("answers not-found for an account that is no client", async () => {
    // arrange
    const { read, photoAskedFor } = arrangeUseCase({ clientId: null });

    // act
    const reading = await read({
      placedRecipeId: "item-porridge",
      versionNumber: null,
    });

    // assert
    expect(reading).toEqual({ status: "not-found" });
    expect(photoAskedFor).toEqual([]);
  });
});
