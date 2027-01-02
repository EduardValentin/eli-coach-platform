import { describe, expect, it } from "vitest";

import { withSwappableLunches } from "~test-support/placed-nutrition";
import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  snapshotOf,
} from "~test-support/version-documents";

import { AllergenFactsReading } from "./allergen-facts-reading";
import type { ClientAllergens } from "./client-allergens-port";
import type { PlacedAlternative, PlacedRecipe } from "./meal-filling";
import { Program } from "./program";
import type { ProgramContent } from "./program-content";
import {
  ReadOwnRecipeUseCase,
  type OwnRecipeReading,
} from "./read-own-recipe-use-case";
import type { StoredRecipeSwap } from "./recipe-swaps-port";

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

const SWAPPABLE_PROGRAM = programOf(CLIENT_ID, [
  snapshotOf(1, "published", withSwappableLunches(contentOf("Plan", []))),
]);

const FISH_ALLERGY: ClientAllergens = {
  status: "recorded",
  known: ["fish"],
  inOwnWords: [],
};

const TUNA_BOWL_SWAP: StoredRecipeSwap = {
  programId: "program-client-1",
  versionNumber: 1,
  day: "2026-12-14",
  placedRecipeId: "pilaf",
  alternativeId: "tuna-bowl",
  swappedAt: FIRST_PUBLISHED_AT,
};

type Arrangement = {
  clientId?: string | null;
  programs?: Program[];
  photoIds?: Record<string, string>;
  swaps?: StoredRecipeSwap[];
  clientAllergens?: ClientAllergens;
};

type Asked = { placedRecipeId: string; versionNumber: number | null };

function arrangeUseCase({
  clientId = CLIENT_ID,
  programs = [PROGRAM, OTHER_CLIENT_PROGRAM],
  photoIds = { porridge: PORRIDGE_PHOTO_ID },
  swaps = [],
  clientAllergens = { status: "none" },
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
    recipeSwapsPort: {
      listOf: async (programId) =>
        swaps.filter((swap) => swap.programId === programId),
    },
    allergenFactsReading: new AllergenFactsReading({
      clientAllergensPort: { allergensOf: async () => clientAllergens },
      foodAllergensPort: {
        allergensOfPlaced: async () => ({
          rice: [],
          tuna: ["fish"],
          wrap: [],
          turkey: [],
          stock: [],
        }),
      },
    }),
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

  describe("an alternative of a recipe her version places", () => {
    it("reads the one her swap chose, with the library's current photo", async () => {
      // arrange
      const { read } = arrangeUseCase({
        programs: [SWAPPABLE_PROGRAM],
        photoIds: { "library-tuna-bowl": "photo-tuna-bowl" },
        swaps: [TUNA_BOWL_SWAP],
      });

      // act
      const reading = await read({
        placedRecipeId: "tuna-bowl",
        versionNumber: 1,
      });

      // assert
      expect(reading).toMatchObject({
        status: "recipe",
        recipe: {
          placedRecipeId: "tuna-bowl",
          libraryRecipeId: "library-tuna-bowl",
          servings: 1,
          weekday: "mon",
          mealName: "Lunch",
        },
        photoId: "photo-tuna-bowl",
      });
    });

    it.each<[string, string, Arrangement]>([
      ["no swap of hers chose", "turkey-wrap", { swaps: [TUNA_BOWL_SWAP] }],
      [
        "her swap chose and that is no longer offered to her",
        "tuna-bowl",
        { swaps: [TUNA_BOWL_SWAP], clientAllergens: FISH_ALLERGY },
      ],
    ])(
      "answers not-found for one %s, without asking for a photo",
      async (_case, placedRecipeId, arrangement) => {
        // arrange
        const { read, photoAskedFor } = arrangeUseCase({
          programs: [SWAPPABLE_PROGRAM],
          ...arrangement,
        });

        // act
        const reading = await read({ placedRecipeId, versionNumber: 1 });

        // assert
        expect(reading).toEqual({ status: "not-found" });
        expect(photoAskedFor).toEqual([]);
      },
    );

    it("still reads the planned recipe while it is swapped", async () => {
      // arrange
      const { read } = arrangeUseCase({
        programs: [SWAPPABLE_PROGRAM],
        swaps: [TUNA_BOWL_SWAP],
      });

      // act
      const reading = await read({ placedRecipeId: "pilaf", versionNumber: 1 });

      // assert
      expect(recipeOf(reading).recipe.placedRecipeId).toBe("pilaf");
    });
  });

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
