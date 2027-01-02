import { describe, expect, it, vi } from "vitest";

import type {
  DismissWhatChangedResult,
  DismissWhatChangedUseCase,
  ExerciseVideoOpening,
  LibraryExercise,
  OpenOwnExerciseVideoUseCase,
  OpenOwnRecipePhotoUseCase,
  OwnExerciseReading,
  OwnProgramDocumentReading,
  OwnProgramReading,
  OwnRecipeReading,
  ProgramContent,
  PublishedPlan,
  ReadOwnExerciseUseCase,
  ReadOwnProgramDocumentUseCase,
  ReadOwnProgramUseCase,
  ReadOwnRecipeUseCase,
  RecipePhotoOpening,
  RecipeReading,
  SwapRecipeResult,
  SwapRecipeUseCase,
  UndoRecipeSwapResult,
  UndoRecipeSwapUseCase,
  VersionNutrition,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { OwnProgramController } from "./own-program-controller.server";

const EXERCISE_ID = "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22";
const VIDEO_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";
const PLACED_RECIPE_ID = "3e1f0a9b-8c7d-4e6f-a5b4-c3d2e1f0a9b8";
const ALTERNATIVE_ID = "8f0e4a52-6c1d-4b7e-9a35-2d7c1e5b9f04";
const RECIPE_ID = "5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d";
const PHOTO_ID = "9f8e7d6c-5b4a-4c3d-9e2f-1a0b9c8d7e6f";

const ANA: SessionAccount = {
  authSubjectId: "user_ana",
  id: "acct_ana",
  role: "CLIENT",
};

const CLIENT_SESSION: ResolvedSession = {
  account: ANA,
  kind: "authenticated",
};

const COACH_SESSION: ResolvedSession = {
  account: { ...ANA, role: "COACH" },
  kind: "authenticated",
};

const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

const CONTENT: ProgramContent = {
  header: { title: "Strong spring", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");

const PLAN = {
  versionNumber: 2,
  publishedAt: PUBLISHED_AT,
  dayOne: PUBLISHED_AT,
  blocks: [
    {
      id: "block-1",
      type: "foundation",
      weeks: 4,
      written: true,
      filled: true,
    },
  ],
} as const satisfies PublishedPlan;

const NOW = new Date("2026-12-05T08:00:00.000Z");

const SQUAT: LibraryExercise = {
  id: EXERCISE_ID,
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  pattern: "squat",
  role: "main-compound",
  primaryMuscles: ["Quadriceps"],
  secondaryMuscles: [],
  equipment: ["Barbell"],
  tags: [],
  cues: "Brace.",
  videoPath: `/api/client/program/exercises/${EXERCISE_ID}/video/${VIDEO_ID}`,
  archived: false,
};

const SECOND_PUBLISHED_AT = new Date("2026-12-18T12:00:00.000Z");

const NUTRITION: VersionNutrition = {
  targets: {
    dailyCalories: 1567,
    macroShares: { protein: 30, carbs: 40, fat: 30 },
  },
  phaseCalorieChanges: {
    menstrual: 0,
    follicular: 0,
    ovulatory: 0,
    luteal: 180,
  },
  cycle: null,
  mealWeek: {
    mon: [],
    tue: [],
    wed: [],
    thu: [],
    fri: [],
    sat: [],
    sun: [],
  },
  phaseExtras: { menstrual: [], follicular: [], ovulatory: [], luteal: [] },
  notes: "Eat protein.",
};

const PUBLISHED: OwnProgramReading = {
  status: "published",
  plan: PLAN,
  content: CONTENT,
  guideTexts: { warmUp: "Mine" },
  level: "beginner",
  language: "ro",
  libraryExercises: [SQUAT],
  now: NOW,
  versions: [
    { number: 1, publishedAt: PUBLISHED_AT, changeNote: "" },
    {
      number: 2,
      publishedAt: SECOND_PUBLISHED_AT,
      changeNote: "Squats moved to Friday.",
    },
  ],
  whatChanged: { versionNumber: 2, changeNote: "Squats moved to Friday." },
  nutrition: [{ versionNumber: 2, nutrition: NUTRITION, swaps: [] }],
};

const OPENED: ExerciseVideoOpening = {
  status: "opened",
  mediaType: "video/mp4",
  bytes: (async function* () {
    yield new Uint8Array([1, 2, 3, 4]);
  })(),
  sizeBytes: 400,
  served: { start: 100, end: 103 },
};

const PORRIDGE: RecipeReading = {
  placedRecipeId: PLACED_RECIPE_ID,
  libraryRecipeId: RECIPE_ID,
  name: "Porridge",
  icon: "pot",
  weekday: "wed",
  mealName: "Lunch",
  servings: 1.5,
  minutes: 15,
  macros: { kcal: 228, protein: 8, carb: 41, fat: 4 },
  ingredients: [{ name: "Oats", grams: 60, method: "boiled" }],
  steps: ["Simmer the oats.", "Serve warm."],
};

const PHOTO_OPENED: RecipePhotoOpening = {
  status: "opened",
  mediaType: "image/webp",
  bytes: (async function* () {
    yield new Uint8Array([5, 6, 7]);
  })(),
  sizeBytes: 3,
};

describe("OwnProgramController.loadOwnProgram", () => {
  it("shows her published version with its plan and reading in her own language and level", async () => {
    // arrange
    const { ownProgramController } = createController({ reading: PUBLISHED });

    // act
    const view = await ownProgramController.loadOwnProgram(
      pageArgs(CLIENT_SESSION),
    );

    // assert
    expect(view).toEqual({
      state: "published",
      plan: {
        versionNumber: 2,
        publishedAt: "2026-12-04T12:00:00.000Z",
        dayOne: "2026-12-04T12:00:00.000Z",
        blocks: [
          {
            id: "block-1",
            type: "foundation",
            weeks: 4,
            written: true,
            filled: true,
          },
        ],
        now: NOW.toISOString(),
      },
      reading: {
        content: CONTENT,
        guideTexts: { warmUp: "Mine" },
        level: "beginner",
        language: "ro",
        libraryExercises: [SQUAT],
      },
      versions: [
        { number: 1, publishedAt: "2026-12-04T12:00:00.000Z", changeNote: "" },
        {
          number: 2,
          publishedAt: "2026-12-18T12:00:00.000Z",
          changeNote: "Squats moved to Friday.",
        },
      ],
      whatChanged: { versionNumber: 2, changeNote: "Squats moved to Friday." },
      nutrition: [{ versionNumber: 2, nutrition: NUTRITION, swaps: [] }],
    });
  });

  it("answers no what-changed notice when the read has none", async () => {
    // arrange
    const { ownProgramController } = createController({
      reading: { ...PUBLISHED, whatChanged: null },
    });

    // act
    const view = await ownProgramController.loadOwnProgram(
      pageArgs(CLIENT_SESSION),
    );

    // assert
    expect(view).toMatchObject({ state: "published", whatChanged: null });
  });

  it("lists her one version when only version 1 was published", async () => {
    // arrange
    const { ownProgramController } = createController({
      reading: {
        ...PUBLISHED,
        versions: [{ number: 1, publishedAt: PUBLISHED_AT, changeNote: "" }],
      },
    });

    // act
    const view = await ownProgramController.loadOwnProgram(
      pageArgs(CLIENT_SESSION),
    );

    // assert
    expect(view).toMatchObject({
      state: "published",
      versions: [
        { number: 1, publishedAt: "2026-12-04T12:00:00.000Z", changeNote: "" },
      ],
    });
  });

  it("asks the read for the signed-in client's own subject, and for nobody else's", async () => {
    // arrange
    const { ownProgramController, readOwnProgram } = createController({
      reading: PUBLISHED,
    });

    // act
    await ownProgramController.loadOwnProgram(pageArgs(CLIENT_SESSION));

    // assert
    expect(readOwnProgram).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
    });
  });

  it("answers that nothing is published while her program awaits", async () => {
    // arrange
    const { ownProgramController } = createController({
      reading: { status: "awaiting" },
    });

    // act
    const view = await ownProgramController.loadOwnProgram(
      pageArgs(CLIENT_SESSION),
    );

    // assert
    expect(view).toEqual({ state: "awaiting" });
  });

  it.each([
    ["a coach account", COACH_SESSION],
    ["a signed-out visitor", ANONYMOUS_SESSION],
  ])("refuses %s and reads nothing", async (_who, session) => {
    // arrange
    const { ownProgramController, readOwnProgram } = createController({
      reading: PUBLISHED,
    });

    // act
    const loading = ownProgramController.loadOwnProgram(pageArgs(session));

    // assert
    await expect(loading).rejects.toBeDefined();
    expect(readOwnProgram).not.toHaveBeenCalled();
  });
});

describe("OwnProgramController.loadOwnProgramState", () => {
  it.each([
    ["published", PUBLISHED],
    ["awaiting", { status: "awaiting" } as const],
  ])("answers only the state, %s", async (state, reading) => {
    // arrange
    const { ownProgramController } = createController({ reading });

    // act
    const answer = await ownProgramController.loadOwnProgramState(
      pageArgs(CLIENT_SESSION),
    );

    // assert
    expect(answer).toBe(state);
  });

  it("refuses a coach account", async () => {
    // arrange
    const { ownProgramController } = createController({ reading: PUBLISHED });

    // act
    const loading = ownProgramController.loadOwnProgramState(
      pageArgs(COACH_SESSION),
    );

    // assert
    await expect(loading).rejects.toBeDefined();
  });
});

describe("OwnProgramController.loadOwnDocument", () => {
  it.each([
    { version: undefined, requested: { kind: "published" } },
    { version: "2", requested: { kind: "numbered", versionNumber: 2 } },
    { version: "01", requested: { kind: "malformed" } },
    { version: "1e1", requested: { kind: "malformed" } },
  ])(
    "asks for the version the address $version names",
    async ({ version, requested }) => {
      // arrange
      const { ownProgramController, readOwnDocument } = createController({});

      // act
      await ownProgramController.loadOwnDocument(
        pageArgs(CLIENT_SESSION),
        version,
      );

      // assert
      expect(readOwnDocument).toHaveBeenCalledExactlyOnceWith({
        authSubjectId: "user_ana",
        requested,
      });
    },
  );

  it("answers 404 for a version she cannot read", async () => {
    // arrange
    const { ownProgramController } = createController({
      document: { status: "unavailable" },
    });

    // act
    const answer = await ownProgramController.loadOwnDocument(
      pageArgs(CLIENT_SESSION),
      "9",
    );

    // assert
    expect(answer).toMatchObject({
      data: { state: "unavailable" },
      init: { status: 404 },
    });
  });

  it("answers her document with the version's plan and no now", async () => {
    // arrange
    const { ownProgramController } = createController({
      document: {
        status: "document",
        client: {
          clientId: "client-ana",
          firstName: "Ana",
          lastName: "Pop",
          gender: "female",
        },
        document: {
          plan: PLAN,
          content: CONTENT,
          guideTexts: {},
          changeNote: "",
          level: "beginner",
          language: "ro",
          libraryExercises: [SQUAT],
        },
      },
    });

    // act
    const answer = await ownProgramController.loadOwnDocument(
      pageArgs(CLIENT_SESSION),
      "2",
    );

    // assert
    expect(answer).toMatchObject({
      state: "document",
      document: {
        plan: {
          versionNumber: 2,
          publishedAt: "2026-12-04T12:00:00.000Z",
          dayOne: "2026-12-04T12:00:00.000Z",
        },
        clientName: "Ana Pop",
      },
    });
    expect(answer).not.toHaveProperty("document.plan.now");
  });

  it("answers awaiting while nothing is published", async () => {
    // arrange
    const { ownProgramController } = createController({
      document: { status: "awaiting" },
    });

    // act
    const answer = await ownProgramController.loadOwnDocument(
      pageArgs(CLIENT_SESSION),
      undefined,
    );

    // assert
    expect(answer).toEqual({ state: "awaiting" });
  });
});

describe("OwnProgramController.loadOwnExercise", () => {
  it("shows the exercise her versions use, with its cues and swaps, read for her own subject", async () => {
    // arrange
    const swap: LibraryExercise = {
      ...SQUAT,
      id: VIDEO_ID,
      name: "Goblet squat",
    };
    const { ownProgramController, readOwnExercise } = createController({
      exercise: {
        status: "exercise",
        exercise: SQUAT,
        cues: ["Brace."],
        swaps: [swap],
      },
    });

    // act
    const answer = await ownProgramController.loadOwnExercise(
      pageArgs(CLIENT_SESSION),
      EXERCISE_ID,
    );

    // assert
    expect(answer).toEqual({
      state: "exercise",
      exercise: SQUAT,
      cues: ["Brace."],
      swaps: [swap],
    });
    expect(readOwnExercise).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      exerciseId: EXERCISE_ID,
    });
  });

  it("answers 404 for an exercise none of her versions uses", async () => {
    // arrange
    const { ownProgramController } = createController({
      exercise: { status: "not-found" },
    });

    // act
    const answer = await ownProgramController.loadOwnExercise(
      pageArgs(CLIENT_SESSION),
      EXERCISE_ID,
    );

    // assert
    expect(answer).toMatchObject({
      data: { state: "not-found" },
      init: { status: 404 },
    });
  });

  it.each([["abc"], ["1"], [undefined]])(
    "answers 404 for the exercise id %s without asking the use case",
    async (exerciseId) => {
      // arrange
      const { ownProgramController, readOwnExercise } = createController({});

      // act
      const answer = await ownProgramController.loadOwnExercise(
        pageArgs(CLIENT_SESSION),
        exerciseId,
      );

      // assert
      expect(answer).toMatchObject({
        data: { state: "not-found" },
        init: { status: 404 },
      });
      expect(readOwnExercise).not.toHaveBeenCalled();
    },
  );
});

describe("OwnProgramController.loadOwnRecipe", () => {
  it("shows the recipe her version places, with the address of its photo and neither of its ids, read for her own subject", async () => {
    // arrange
    const { ownProgramController, readOwnRecipe } = createController({
      recipe: { status: "recipe", recipe: PORRIDGE, photoId: PHOTO_ID },
    });

    // act
    const answer = await ownProgramController.loadOwnRecipe(
      recipeArgs(CLIENT_SESSION, "?version=2&week=3"),
      PLACED_RECIPE_ID,
    );

    // assert
    expect(answer).toEqual({
      state: "recipe",
      recipe: {
        name: "Porridge",
        icon: "pot",
        weekday: "wed",
        mealName: "Lunch",
        servings: 1.5,
        minutes: 15,
        macros: { kcal: 228, protein: 8, carb: 41, fat: 4 },
        ingredients: [{ name: "Oats", grams: 60, method: "boiled" }],
        steps: ["Simmer the oats.", "Serve warm."],
        photoPath: `/api/client/program/recipes/${RECIPE_ID}/photo/${PHOTO_ID}`,
      },
    });
    expect(readOwnRecipe).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      placedRecipeId: PLACED_RECIPE_ID,
      versionNumber: 2,
    });
  });

  it("shows no photo address for a recipe without a photo", async () => {
    // arrange
    const { ownProgramController } = createController({
      recipe: { status: "recipe", recipe: PORRIDGE, photoId: null },
    });

    // act
    const answer = await ownProgramController.loadOwnRecipe(
      recipeArgs(CLIENT_SESSION, "?version=2"),
      PLACED_RECIPE_ID,
    );

    // assert
    expect(answer).toMatchObject({
      state: "recipe",
      recipe: { photoPath: null },
    });
  });

  it("asks for no version in particular when the address names none", async () => {
    // arrange
    const { ownProgramController, readOwnRecipe } = createController({});

    // act
    await ownProgramController.loadOwnRecipe(
      recipeArgs(CLIENT_SESSION, "?week=3"),
      PLACED_RECIPE_ID,
    );

    // assert
    expect(readOwnRecipe).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      placedRecipeId: PLACED_RECIPE_ID,
      versionNumber: null,
    });
  });

  it("answers 404 for a recipe none of her versions places", async () => {
    // arrange
    const { ownProgramController } = createController({
      recipe: { status: "not-found" },
    });

    // act
    const answer = await ownProgramController.loadOwnRecipe(
      recipeArgs(CLIENT_SESSION, "?version=2"),
      PLACED_RECIPE_ID,
    );

    // assert
    expect(answer).toMatchObject({
      data: { state: "not-found" },
      init: { status: 404 },
    });
  });

  it.each([["abc"], ["0"], ["1.5"], ["01"], ["-1"], [""]])(
    "answers 404 for the version %j without asking the use case",
    async (version) => {
      // arrange
      const { ownProgramController, readOwnRecipe } = createController({
        recipe: { status: "recipe", recipe: PORRIDGE, photoId: PHOTO_ID },
      });

      // act
      const answer = await ownProgramController.loadOwnRecipe(
        recipeArgs(CLIENT_SESSION, `?version=${version}`),
        PLACED_RECIPE_ID,
      );

      // assert
      expect(answer).toMatchObject({
        data: { state: "not-found" },
        init: { status: 404 },
      });
      expect(readOwnRecipe).not.toHaveBeenCalled();
    },
  );

  it.each([["abc"], ["1"], [undefined]])(
    "answers 404 for the placed recipe id %s without asking the use case",
    async (placedRecipeId) => {
      // arrange
      const { ownProgramController, readOwnRecipe } = createController({
        recipe: { status: "recipe", recipe: PORRIDGE, photoId: PHOTO_ID },
      });

      // act
      const answer = await ownProgramController.loadOwnRecipe(
        recipeArgs(CLIENT_SESSION, "?version=2"),
        placedRecipeId,
      );

      // assert
      expect(answer).toMatchObject({
        data: { state: "not-found" },
        init: { status: 404 },
      });
      expect(readOwnRecipe).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a coach account", COACH_SESSION],
    ["a signed-out visitor", ANONYMOUS_SESSION],
  ])("refuses %s and reads nothing", async (_who, session) => {
    // arrange
    const { ownProgramController, readOwnRecipe } = createController({
      recipe: { status: "recipe", recipe: PORRIDGE, photoId: PHOTO_ID },
    });

    // act
    const loading = ownProgramController.loadOwnRecipe(
      recipeArgs(session, "?version=2"),
      PLACED_RECIPE_ID,
    );

    // assert
    await expect(loading).rejects.toBeDefined();
    expect(readOwnRecipe).not.toHaveBeenCalled();
  });
});

describe("OwnProgramController.dismissWhatChanged", () => {
  it("answers a dismissal with its status, asking for her subject and the version", async () => {
    // arrange
    const { ownProgramController, dismissWhatChanged } = createController({
      dismissal: "dismissed",
    });

    // act
    const response = await ownProgramController.dismissWhatChanged(
      dismissalArgs(CLIENT_SESSION),
      "2",
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "dismissed" });
    expect(dismissWhatChanged).toHaveBeenCalledWith({
      authSubjectId: "user_ana",
      versionNumber: 2,
    });
  });

  it("answers 404 for an unknown version", async () => {
    // arrange
    const { ownProgramController } = createController({
      dismissal: "unknown-version",
    });

    // act
    const response = await ownProgramController.dismissWhatChanged(
      dismissalArgs(CLIENT_SESSION),
      "3",
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "unknown_version" });
  });

  it("answers 404 without asking for a version that is not a number", async () => {
    // arrange
    const { ownProgramController, dismissWhatChanged } = createController({
      dismissal: "dismissed",
    });

    // act
    const response = await ownProgramController.dismissWhatChanged(
      dismissalArgs(CLIENT_SESSION),
      "abc",
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "unknown_version" });
    expect(dismissWhatChanged).not.toHaveBeenCalled();
  });

  it("refuses a coach account", async () => {
    // arrange
    const { ownProgramController, dismissWhatChanged } = createController({
      dismissal: "dismissed",
    });

    // act
    const refusal = await ownProgramController
      .dismissWhatChanged(dismissalArgs(COACH_SESSION), "2")
      .catch((thrown: unknown) => thrown);

    // assert
    expect((refusal as Response).status).toBe(403);
    expect(dismissWhatChanged).not.toHaveBeenCalled();
  });
});

describe("OwnProgramController.swapRecipe", () => {
  const SWAP = {
    day: "2026-12-14",
    placedRecipeId: PLACED_RECIPE_ID,
    alternativeId: ALTERNATIVE_ID,
  };

  it("answers a swap as swapped, asking for her subject, the version in the address and the swap she sent", async () => {
    // arrange
    const { ownProgramController, swapRecipe } = createController({
      swap: "swapped",
    });

    // act
    const response = await ownProgramController.swapRecipe(
      recipeSwapArgs(CLIENT_SESSION, { method: "POST", body: SWAP }),
      "2",
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: "swapped" });
    expect(swapRecipe).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      versionNumber: 2,
      ...SWAP,
    });
  });

  it.each<Exclude<SwapRecipeResult, "swapped">>([
    "day-passed",
    "plan-changed",
    "not-offered",
  ])("answers a swap refused as %s with 409 and the reason", async (reason) => {
    // arrange
    const { ownProgramController } = createController({ swap: reason });

    // act
    const response = await ownProgramController.swapRecipe(
      recipeSwapArgs(CLIENT_SESSION, { method: "POST", body: SWAP }),
      "2",
    );

    // assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ outcome: "refused", reason });
  });

  it.each<[string, unknown]>([
    ["no body", undefined],
    ["a body that is not JSON", "day=2026-12-14"],
    ["a day that is no calendar day", { ...SWAP, day: "2026-02-30" }],
    ["a day with a time", { ...SWAP, day: "2026-12-14T08:00:00.000Z" }],
    ["no day", { ...SWAP, day: undefined }],
    ["an empty recipe id", { ...SWAP, placedRecipeId: "" }],
    ["a recipe id that is no UUID", { ...SWAP, placedRecipeId: "pilaf" }],
    ["no alternative", { ...SWAP, alternativeId: undefined }],
    ["an alternative id that is no UUID", { ...SWAP, alternativeId: "tuna" }],
    ["an alternative id that is no text", { ...SWAP, alternativeId: 7 }],
    ["a body over 1 KiB", { ...SWAP, padding: "a".repeat(1024) }],
  ])("answers 400 without asking for %s", async (_case, body) => {
    // arrange
    const { ownProgramController, swapRecipe } = createController({
      swap: "swapped",
    });

    // act
    const response = await ownProgramController.swapRecipe(
      recipeSwapArgs(CLIENT_SESSION, { method: "POST", body }),
      "2",
    );

    // assert
    expect(response.status).toBe(400);
    expect(swapRecipe).not.toHaveBeenCalled();
  });

  it.each(["abc", "0", "02", "1.5", undefined])(
    "answers 404 without asking for the version %s",
    async (version) => {
      // arrange
      const { ownProgramController, swapRecipe } = createController({
        swap: "swapped",
      });

      // act
      const response = await ownProgramController.swapRecipe(
        recipeSwapArgs(CLIENT_SESSION, { method: "POST", body: SWAP }),
        version,
      );

      // assert
      expect(response.status).toBe(404);
      expect(swapRecipe).not.toHaveBeenCalled();
    },
  );

  it("refuses a coach account", async () => {
    // arrange
    const { ownProgramController, swapRecipe } = createController({
      swap: "swapped",
    });

    // act
    const refusal = await ownProgramController
      .swapRecipe(
        recipeSwapArgs(COACH_SESSION, { method: "POST", body: SWAP }),
        "2",
      )
      .catch((thrown: unknown) => thrown);

    // assert
    expect((refusal as Response).status).toBe(403);
    expect(swapRecipe).not.toHaveBeenCalled();
  });
});

describe("OwnProgramController.undoRecipeSwap", () => {
  const UNDO = { day: "2026-12-14", placedRecipeId: PLACED_RECIPE_ID };

  it("answers an undo as undone, asking for her subject, the version in the address and the swap she named", async () => {
    // arrange
    const { ownProgramController, undoRecipeSwap } = createController({
      undo: "undone",
    });

    // act
    const response = await ownProgramController.undoRecipeSwap(
      recipeSwapArgs(CLIENT_SESSION, {
        method: "DELETE",
        body: { ...UNDO, alternativeId: ALTERNATIVE_ID },
      }),
      "2",
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: "undone" });
    expect(undoRecipeSwap).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      versionNumber: 2,
      ...UNDO,
    });
  });

  it.each<Exclude<UndoRecipeSwapResult, "undone">>([
    "day-passed",
    "plan-changed",
  ])(
    "answers an undo refused as %s with 409 and the reason",
    async (reason) => {
      // arrange
      const { ownProgramController } = createController({ undo: reason });

      // act
      const response = await ownProgramController.undoRecipeSwap(
        recipeSwapArgs(CLIENT_SESSION, { method: "DELETE", body: UNDO }),
        "2",
      );

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ outcome: "refused", reason });
    },
  );

  it.each<[string, unknown]>([
    ["no body", undefined],
    ["a day that is no calendar day", { ...UNDO, day: "14/12/2026" }],
    ["no recipe", { day: UNDO.day }],
    ["a recipe id that is no UUID", { ...UNDO, placedRecipeId: "pilaf" }],
    [
      "a recipe id with a NUL character",
      { ...UNDO, placedRecipeId: `${PLACED_RECIPE_ID}\u0000` },
    ],
  ])("answers 400 without asking for %s", async (_case, body) => {
    // arrange
    const { ownProgramController, undoRecipeSwap } = createController({
      undo: "undone",
    });

    // act
    const response = await ownProgramController.undoRecipeSwap(
      recipeSwapArgs(CLIENT_SESSION, { method: "DELETE", body }),
      "2",
    );

    // assert
    expect(response.status).toBe(400);
    expect(undoRecipeSwap).not.toHaveBeenCalled();
  });

  it("answers 404 without asking for a version that is not a number", async () => {
    // arrange
    const { ownProgramController, undoRecipeSwap } = createController({
      undo: "undone",
    });

    // act
    const response = await ownProgramController.undoRecipeSwap(
      recipeSwapArgs(CLIENT_SESSION, { method: "DELETE", body: UNDO }),
      "abc",
    );

    // assert
    expect(response.status).toBe(404);
    expect(undoRecipeSwap).not.toHaveBeenCalled();
  });

  it("refuses a coach account", async () => {
    // arrange
    const { ownProgramController, undoRecipeSwap } = createController({
      undo: "undone",
    });

    // act
    const refusal = await ownProgramController
      .undoRecipeSwap(
        recipeSwapArgs(COACH_SESSION, { method: "DELETE", body: UNDO }),
        "2",
      )
      .catch((thrown: unknown) => thrown);

    // assert
    expect((refusal as Response).status).toBe(403);
    expect(undoRecipeSwap).not.toHaveBeenCalled();
  });
});

describe("OwnProgramController.openExerciseVideo", () => {
  it("plays the video the use case opened for her subject, with the bytes asked for", async () => {
    // arrange
    const { ownProgramController, openOwnExerciseVideo } = createController({
      opening: OPENED,
    });

    // act
    const response = await ownProgramController.openExerciseVideo(
      videoArgs(CLIENT_SESSION, "bytes=100-103"),
      { exerciseId: EXERCISE_ID, videoId: VIDEO_ID },
    );

    // assert
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Type")).toBe("video/mp4");
    expect(response.headers.get("Content-Range")).toBe("bytes 100-103/400");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3, 4]),
    );
    expect(openOwnExerciseVideo).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: { kind: "from", start: 100, end: 103 },
    });
  });

  it("asks for the whole video when no range comes", async () => {
    // arrange
    const { ownProgramController, openOwnExerciseVideo } = createController({
      opening: { ...OPENED, served: "whole" },
    });

    // act
    const response = await ownProgramController.openExerciseVideo(
      videoArgs(CLIENT_SESSION),
      { exerciseId: EXERCISE_ID, videoId: VIDEO_ID },
    );

    // assert
    expect(response.status).toBe(200);
    expect(openOwnExerciseVideo).toHaveBeenCalledWith(
      expect.objectContaining({ requested: null }),
    );
  });

  it("answers 416 with the size when the range is past the end", async () => {
    // arrange
    const { ownProgramController } = createController({
      opening: { status: "unsatisfiable", sizeBytes: 400 },
    });

    // act
    const response = await ownProgramController.openExerciseVideo(
      videoArgs(CLIENT_SESSION, "bytes=500-"),
      { exerciseId: EXERCISE_ID, videoId: VIDEO_ID },
    );

    // assert
    expect(response.status).toBe(416);
    expect(response.headers.get("Content-Range")).toBe("bytes */400");
  });

  it("answers not found when the use case refuses, the same as for an unknown video", async () => {
    // arrange
    const { ownProgramController } = createController({
      opening: { status: "not-found" },
    });

    // act
    const response = await ownProgramController.openExerciseVideo(
      videoArgs(CLIENT_SESSION),
      { exerciseId: EXERCISE_ID, videoId: VIDEO_ID },
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
  });

  it.each([
    ["a signed-out visitor", ANONYMOUS_SESSION],
    ["a coach account", COACH_SESSION],
  ])(
    "answers not found to %s without asking the use case",
    async (_who, session) => {
      // arrange
      const { ownProgramController, openOwnExerciseVideo } = createController({
        opening: OPENED,
      });

      // act
      const response = await ownProgramController.openExerciseVideo(
        videoArgs(session),
        { exerciseId: EXERCISE_ID, videoId: VIDEO_ID },
      );

      // assert
      expect(response.status).toBe(404);
      expect(openOwnExerciseVideo).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "an exercise id that is not an id",
      { exerciseId: "abc", videoId: VIDEO_ID },
    ],
    ["a video id that is not an id", { exerciseId: EXERCISE_ID, videoId: "1" }],
    ["no exercise id", { videoId: VIDEO_ID }],
    ["no video id", { exerciseId: EXERCISE_ID }],
  ])(
    "answers not found for %s without asking the use case",
    async (_case, address) => {
      // arrange
      const { ownProgramController, openOwnExerciseVideo } = createController({
        opening: OPENED,
      });

      // act
      const response = await ownProgramController.openExerciseVideo(
        videoArgs(CLIENT_SESSION),
        address,
      );

      // assert
      expect(response.status).toBe(404);
      expect(openOwnExerciseVideo).not.toHaveBeenCalled();
    },
  );
});

describe("OwnProgramController.openRecipePhoto", () => {
  it("serves the whole photo the use case opened for her subject, privately", async () => {
    // arrange
    const { ownProgramController, openOwnRecipePhoto } = createController({
      photo: PHOTO_OPENED,
    });

    // act
    const response = await ownProgramController.openRecipePhoto(
      photoArgs(CLIENT_SESSION),
      { recipeId: RECIPE_ID, photoId: PHOTO_ID },
    );

    // assert
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Content-Length")).toBe("3");
    expect(response.headers.get("Cache-Control")).toBe(
      "private, max-age=31536000, immutable",
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([5, 6, 7]),
    );
    expect(openOwnRecipePhoto).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
      recipeId: RECIPE_ID,
      photoId: PHOTO_ID,
    });
  });

  it("answers not found when the use case refuses, the same as for an unknown photo", async () => {
    // arrange
    const { ownProgramController } = createController({
      photo: { status: "not-found" },
    });

    // act
    const response = await ownProgramController.openRecipePhoto(
      photoArgs(CLIENT_SESSION),
      { recipeId: RECIPE_ID, photoId: PHOTO_ID },
    );

    // assert
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
  });

  it.each([
    ["a signed-out visitor", ANONYMOUS_SESSION],
    ["a coach account", COACH_SESSION],
  ])(
    "answers not found to %s without asking the use case",
    async (_who, session) => {
      // arrange
      const { ownProgramController, openOwnRecipePhoto } = createController({
        photo: PHOTO_OPENED,
      });

      // act
      const response = await ownProgramController.openRecipePhoto(
        photoArgs(session),
        { recipeId: RECIPE_ID, photoId: PHOTO_ID },
      );

      // assert
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("Not Found");
      expect(openOwnRecipePhoto).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a recipe id that is not an id", { recipeId: "abc", photoId: PHOTO_ID }],
    ["a photo id that is not an id", { recipeId: RECIPE_ID, photoId: "1" }],
    ["no recipe id", { photoId: PHOTO_ID }],
    ["no photo id", { recipeId: RECIPE_ID }],
  ])(
    "answers not found for %s without asking the use case",
    async (_case, address) => {
      // arrange
      const { ownProgramController, openOwnRecipePhoto } = createController({
        photo: PHOTO_OPENED,
      });

      // act
      const response = await ownProgramController.openRecipePhoto(
        photoArgs(CLIENT_SESSION),
        address,
      );

      // assert
      expect(response.status).toBe(404);
      expect(openOwnRecipePhoto).not.toHaveBeenCalled();
    },
  );
});

function createController(options: {
  reading?: OwnProgramReading;
  opening?: ExerciseVideoOpening;
  document?: OwnProgramDocumentReading;
  exercise?: OwnExerciseReading;
  recipe?: OwnRecipeReading;
  photo?: RecipePhotoOpening;
  dismissal?: DismissWhatChangedResult;
  swap?: SwapRecipeResult;
  undo?: UndoRecipeSwapResult;
}) {
  const readOwnExercise = vi
    .fn()
    .mockResolvedValue(options.exercise ?? { status: "not-found" });
  const readOwnRecipe = vi
    .fn()
    .mockResolvedValue(options.recipe ?? { status: "not-found" });
  const openOwnRecipePhoto = vi
    .fn()
    .mockResolvedValue(options.photo ?? { status: "not-found" });
  const readOwnDocument = vi
    .fn()
    .mockResolvedValue(options.document ?? { status: "awaiting" });
  const readOwnProgram = vi
    .fn()
    .mockResolvedValue(options.reading ?? { status: "awaiting" });
  const openOwnExerciseVideo = vi
    .fn()
    .mockResolvedValue(options.opening ?? { status: "not-found" });
  const dismissWhatChanged = vi
    .fn()
    .mockResolvedValue(options.dismissal ?? "unknown-version");
  const swapRecipe = vi.fn().mockResolvedValue(options.swap ?? "plan-changed");
  const undoRecipeSwap = vi
    .fn()
    .mockResolvedValue(options.undo ?? "plan-changed");
  const ownProgramController = new OwnProgramController({
    readOwnProgramUseCase: {
      execute: readOwnProgram,
    } as unknown as ReadOwnProgramUseCase,
    openOwnExerciseVideoUseCase: {
      execute: openOwnExerciseVideo,
    } as unknown as OpenOwnExerciseVideoUseCase,
    dismissWhatChangedUseCase: {
      execute: dismissWhatChanged,
    } as unknown as DismissWhatChangedUseCase,
    readOwnProgramDocumentUseCase: {
      execute: readOwnDocument,
    } as unknown as ReadOwnProgramDocumentUseCase,
    readOwnExerciseUseCase: {
      execute: readOwnExercise,
    } as unknown as ReadOwnExerciseUseCase,
    readOwnRecipeUseCase: {
      execute: readOwnRecipe,
    } as unknown as ReadOwnRecipeUseCase,
    openOwnRecipePhotoUseCase: {
      execute: openOwnRecipePhoto,
    } as unknown as OpenOwnRecipePhotoUseCase,
    swapRecipeUseCase: {
      execute: swapRecipe,
    } as unknown as SwapRecipeUseCase,
    undoRecipeSwapUseCase: {
      execute: undoRecipeSwap,
    } as unknown as UndoRecipeSwapUseCase,
    publicAppUrl: "https://evoa.example",
    appBasePath: "/",
  });

  return {
    ownProgramController,
    readOwnProgram,
    readOwnDocument,
    readOwnExercise,
    readOwnRecipe,
    openOwnExerciseVideo,
    openOwnRecipePhoto,
    dismissWhatChanged,
    swapRecipe,
    undoRecipeSwap,
  };
}

function pageArgs(session: ResolvedSession) {
  return createRequestArgs({
    session,
    request: new Request("https://evoa.fit/client/program"),
  });
}

function recipeArgs(session: ResolvedSession, search: string) {
  return createRequestArgs({
    session,
    request: new Request(
      `https://evoa.fit/client/recipes/${PLACED_RECIPE_ID}${search}`,
    ),
  });
}

function photoArgs(session: ResolvedSession) {
  return createRequestArgs({
    session,
    request: new Request(
      `https://evoa.fit/api/client/program/recipes/${RECIPE_ID}/photo/${PHOTO_ID}`,
    ),
  });
}

function videoArgs(session: ResolvedSession, range?: string) {
  return createRequestArgs({
    session,
    request: new Request(
      `https://evoa.fit/api/client/program/exercises/${EXERCISE_ID}/video/${VIDEO_ID}`,
      { headers: range ? { Range: range } : {} },
    ),
  });
}

function dismissalArgs(session: ResolvedSession) {
  return createRequestArgs({
    session,
    request: new Request(
      "https://evoa.fit/api/client/program/versions/2/what-changed-dismissal",
      { method: "POST" },
    ),
  });
}

function recipeSwapArgs(
  session: ResolvedSession,
  { method, body }: { method: string; body: unknown },
) {
  return createRequestArgs({
    session,
    request: new Request(
      "https://evoa.fit/api/client/program/versions/2/recipe-swaps",
      {
        method,
        ...(body !== undefined && {
          body: typeof body === "string" ? body : JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
        }),
      },
    ),
  });
}
