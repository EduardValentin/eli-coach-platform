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
import { OpenOwnRecipePhotoUseCase } from "./open-own-recipe-photo-use-case";
import { Program } from "./program";
import type { ProgramContent } from "./program-content";
import type {
  RecipePhotoOpening,
  RecipePhotoRequest,
} from "./recipe-photos-port";
import type { StoredRecipeSwap } from "./recipe-swaps-port";

const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";

const OPENED: RecipePhotoOpening = {
  status: "opened",
  mediaType: "image/webp",
  bytes: (async function* () {})(),
  sizeBytes: 100,
};

function placedRecipeOf(recipeId: string): PlacedRecipe {
  return {
    id: `item-${recipeId}`,
    kind: "recipe",
    recipeId,
    name: "Porridge",
    icon: "pot",
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "",
    ingredients: [],
  };
}

function alternativeOf(recipeId: string): PlacedAlternative {
  return { ...placedRecipeOf(recipeId), id: `alternative-${recipeId}` };
}

function contentPlacing(...items: PlacedRecipe[]): ProgramContent {
  return {
    ...contentOf("Plan", []),
    nutrition: {
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        filledMeals: [{ day: "mon", mealId: "lunch", items }],
      },
    },
  };
}

function programWith(...versions: ReturnType<typeof snapshotOf>[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: FIRST_PUBLISHED_AT,
    versions,
  });
}

const PORRIDGE_PUBLISHED = programWith(
  snapshotOf(1, "published", contentPlacing(placedRecipeOf("porridge"))),
);

const SWAPPABLE_PUBLISHED = programWith(
  snapshotOf(1, "published", withSwappableLunches(contentOf("Plan", []))),
);

const FISH_ALLERGY: ClientAllergens = {
  status: "recorded",
  known: ["fish"],
  inOwnWords: [],
};

const TUNA_BOWL_SWAP: StoredRecipeSwap = {
  programId: "program-1",
  versionNumber: 1,
  day: "2026-12-14",
  placedRecipeId: "pilaf",
  alternativeId: "tuna-bowl",
  swappedAt: FIRST_PUBLISHED_AT,
};

type Arrangement = {
  clientId?: string | null;
  coachingEnded?: boolean;
  program?: Program | null;
  answer?: RecipePhotoOpening;
  swaps?: StoredRecipeSwap[];
  clientAllergens?: ClientAllergens;
};

function openPhoto(
  {
    clientId = CLIENT_ID,
    coachingEnded = false,
    program = null,
    answer = OPENED,
    swaps = [],
    clientAllergens = { status: "none" },
  }: Arrangement,
  recipeId: string,
) {
  const opened: RecipePhotoRequest[] = [];
  const openOwnRecipePhotoUseCase = new OpenOwnRecipePhotoUseCase({
    ownClientPort: { clientIdOf: async () => clientId },
    coachingEndedPort: { hasEnded: async () => coachingEnded },
    programStorePort: { findByClientId: async () => program },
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
      open: async (request) => {
        opened.push(request);

        return answer;
      },
    },
  });

  return {
    opened,
    opening: openOwnRecipePhotoUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      recipeId,
      photoId: "photo-1",
    }),
  };
}

describe("OpenOwnRecipePhotoUseCase", () => {
  it("opens the photo of a recipe her published version places, asking for the recipe and photo as given", async () => {
    // arrange
    const { opening, opened } = openPhoto(
      { program: PORRIDGE_PUBLISHED },
      "porridge",
    );

    // act
    const result = await opening;

    // assert
    expect(result).toBe(OPENED);
    expect(opened).toEqual([{ recipeId: "porridge", photoId: "photo-1" }]);
  });

  it("opens the photo of a recipe only a superseded version places", async () => {
    // arrange
    const program = programWith(
      snapshotOf(1, "superseded", contentPlacing(placedRecipeOf("soup"))),
      snapshotOf(2, "published", contentPlacing(placedRecipeOf("porridge"))),
    );
    const { opening } = openPhoto({ program }, "soup");

    // act
    const result = await opening;

    // assert
    expect(result).toBe(OPENED);
  });

  it.each([
    ["the alternative her swap chose", "library-tuna-bowl"],
    ["the planned recipe while it is swapped", "library-pilaf"],
  ])("opens the photo of %s", async (_case, recipeId) => {
    // arrange
    const { opening } = openPhoto(
      { program: SWAPPABLE_PUBLISHED, swaps: [TUNA_BOWL_SWAP] },
      recipeId,
    );

    // act
    const result = await opening;

    // assert
    expect(result).toBe(OPENED);
  });

  it.each<[string, Arrangement, string]>([
    [
      "her swap chose another alternative",
      { program: SWAPPABLE_PUBLISHED, swaps: [TUNA_BOWL_SWAP] },
      "library-turkey-wrap",
    ],
    [
      "the alternative her swap chose is no longer offered to her",
      {
        program: SWAPPABLE_PUBLISHED,
        swaps: [TUNA_BOWL_SWAP],
        clientAllergens: FISH_ALLERGY,
      },
      "library-tuna-bowl",
    ],
    [
      "her coaching has ended after her swap chose the alternative",
      {
        coachingEnded: true,
        program: SWAPPABLE_PUBLISHED,
        swaps: [TUNA_BOWL_SWAP],
      },
      "library-tuna-bowl",
    ],
    ["the subject has no client", { clientId: null }, "porridge"],
    ["she has no program", { program: null }, "porridge"],
    [
      "her coaching has ended",
      { coachingEnded: true, program: PORRIDGE_PUBLISHED },
      "porridge",
    ],
    [
      "only her draft places the recipe",
      {
        program: programWith(
          snapshotOf(
            1,
            "published",
            contentPlacing(placedRecipeOf("porridge")),
          ),
          snapshotOf(2, "draft", contentPlacing(placedRecipeOf("salad"))),
        ),
      },
      "salad",
    ],
    [
      "her published version holds the recipe only as an alternative",
      {
        program: programWith(
          snapshotOf(
            1,
            "published",
            contentPlacing({
              ...placedRecipeOf("porridge"),
              alternatives: [alternativeOf("curry")],
            }),
          ),
        ),
      },
      "curry",
    ],
    [
      "no version of hers places the recipe",
      { program: PORRIDGE_PUBLISHED },
      "other",
    ],
  ])(
    "is not found, without asking the photo port, when %s",
    async (_case, arrangement, recipeId) => {
      // arrange
      const { opening, opened } = openPhoto(arrangement, recipeId);

      // act
      const result = await opening;

      // assert
      expect(result).toEqual({ status: "not-found" });
      expect(opened).toEqual([]);
    },
  );

  it("answers the library's not-found as it is, for a photo that is not the recipe's current one", async () => {
    // arrange
    const notFound: RecipePhotoOpening = { status: "not-found" };
    const { opening, opened } = openPhoto(
      { program: PORRIDGE_PUBLISHED, answer: notFound },
      "porridge",
    );

    // act
    const result = await opening;

    // assert
    expect(result).toBe(notFound);
    expect(opened).toEqual([{ recipeId: "porridge", photoId: "photo-1" }]);
  });
});
