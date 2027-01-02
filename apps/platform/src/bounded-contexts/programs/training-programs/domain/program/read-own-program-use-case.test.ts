import { describe, expect, it } from "vitest";

import { withSwappableLunches } from "~test-support/placed-nutrition";

import { AllergenFactsReading } from "./allergen-facts-reading";
import type { ClientAllergens } from "./client-allergens-port";
import { DailyTargetsCalculation } from "./daily-targets";
import type { LibraryExercise } from "./library-exercise";
import type { FoodAllergens } from "./nutrition-warnings";
import { Program } from "./program";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";
import { ReadOwnProgramUseCase } from "./read-own-program-use-case";
import type { StoredRecipeSwap } from "./recipe-swaps-port";
import type { VersionOfProgram } from "./what-changed-dismissals-port";

const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const NOW = new Date("2026-12-11T08:00:00.000Z");
const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";

const DAILY_TARGETS = new DailyTargetsCalculation({
  weightKg: 70.6,
  heightCm: 180,
  ageYears: 34,
  gender: "female",
  activityLevel: "Active",
}).shown(undefined);

function rowOf(exerciseId: string): ExerciseRow {
  return {
    id: `row-${exerciseId}`,
    exerciseId,
    slot: "A",
    startSets: [],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function contentUsing(...exerciseIds: string[]): ProgramContent {
  const block = {
    id: "block-1",
    originId: "block-1",
    calendar: {
      mon: { kind: "rest" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
    type: "foundation",
    weeks: 4,
    sessions: [
      {
        id: "session-1",
        originId: "session-1",
        name: "Full body",
        warmUp: { items: [] },
        coolDown: { enabled: false, items: [] },
        rows: exerciseIds.map(rowOf),
      },
    ],
    cardioSessions: [],
  } as unknown as Block;

  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks: [block] },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

function contentWithNotes(nutritionNotes: string): ProgramContent {
  return { ...contentUsing("squat"), nutritionNotes };
}

function versionOf(
  number: number,
  status: ProgramVersionSnapshot["status"],
  content: ProgramContent,
): ProgramVersionSnapshot {
  return {
    number,
    status,
    content,
    guideTexts: {},
    changeNote: "",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    publishedAt: status === "draft" ? null : PUBLISHED_AT,
  };
}

function programWith(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "ro",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: versions.some((version) => version.status !== "draft")
      ? PUBLISHED_AT
      : null,
    versions,
  });
}

function exerciseOf(id: string, archived = false): LibraryExercise {
  return { id, archived } as LibraryExercise;
}

type Arrangement = {
  clientId?: string | null;
  program?: Program | null;
  library?: LibraryExercise[];
  dismissed?: number[];
  clientAllergens?: ClientAllergens;
  foodAllergens?: FoodAllergens;
  swaps?: StoredRecipeSwap[];
};

function readOwnProgram({
  clientId = CLIENT_ID,
  program = null,
  library = [],
  dismissed = [],
  clientAllergens = { status: "not-asked" },
  foodAllergens = {},
  swaps = [],
}: Arrangement = {}) {
  const libraryAskedFor: (readonly string[])[] = [];
  const dismissalsAskedFor: VersionOfProgram[] = [];
  const foodsAskedFor: (readonly string[])[] = [];
  const swapsAskedFor: string[] = [];
  const readOwnProgramUseCase = new ReadOwnProgramUseCase({
    ownClientPort: { clientIdOf: async () => clientId },
    programStorePort: { findByClientId: async () => program },
    libraryExercisesPort: {
      listUsedByProgram: async (exerciseIds) => {
        libraryAskedFor.push(exerciseIds);

        return library;
      },
    },
    whatChangedDismissalsPort: {
      isDismissed: async (version) => {
        dismissalsAskedFor.push(version);

        return dismissed.includes(version.versionNumber);
      },
    },
    allergenFactsReading: new AllergenFactsReading({
      clientAllergensPort: { allergensOf: async () => clientAllergens },
      foodAllergensPort: {
        allergensOfPlaced: async (foodIds) => {
          foodsAskedFor.push(foodIds);

          return foodAllergens;
        },
      },
    }),
    recipeSwapsPort: {
      listOf: async (programId) => {
        swapsAskedFor.push(programId);

        return swaps;
      },
    },
    clockPort: { now: () => NOW },
  });

  return {
    libraryAskedFor,
    dismissalsAskedFor,
    foodsAskedFor,
    swapsAskedFor,
    reading: readOwnProgramUseCase.execute({ authSubjectId: AUTH_SUBJECT_ID }),
  };
}

describe("ReadOwnProgramUseCase", () => {
  it.each<[string, Arrangement]>([
    ["has no client", { clientId: null }],
    ["has no program", { program: null }],
    [
      "has only a draft",
      { program: programWith([versionOf(1, "draft", contentUsing("squat"))]) },
    ],
  ])(
    "is awaiting, and never asks the library, when the subject %s",
    async (_case, arrangement) => {
      // arrange
      const { reading, libraryAskedFor } = readOwnProgram(arrangement);

      // act
      const result = await reading;

      // assert
      expect(result).toEqual({ status: "awaiting" });
      expect(libraryAskedFor).toEqual([]);
    },
  );

  it("asks the library for exactly the exercises the published version uses", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "superseded", contentUsing("old")),
      versionOf(2, "published", contentUsing("squat", "lunge")),
      versionOf(3, "draft", contentUsing("drafted")),
    ]);
    const { reading, libraryAskedFor } = readOwnProgram({ program });

    // act
    const result = await reading;

    // assert
    expect(result.status).toBe("published");
    expect(libraryAskedFor).toEqual([["squat", "lunge"]]);
  });

  it("returns every exercise as not archived, including one the library holds archived", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "published", contentUsing("squat", "lunge")),
    ]);
    const { reading } = readOwnProgram({
      program,
      library: [exerciseOf("squat"), exerciseOf("lunge", true)],
    });

    // act
    const result = await reading;

    // assert
    expect(result).toMatchObject({
      status: "published",
      libraryExercises: [
        { id: "squat", archived: false },
        { id: "lunge", archived: false },
      ],
    });
  });

  it("carries the published plan and the clock's now, and no check-in weekday", async () => {
    // arrange
    const content = contentUsing("squat");
    const program = programWith([versionOf(1, "published", content)]);
    const { reading } = readOwnProgram({ program });

    // act
    const result = await reading;

    // assert
    expect(result).toMatchObject({
      status: "published",
      plan: program.publishedPlan(),
      content,
      level: "beginner",
      language: "ro",
      now: NOW,
    });
    expect(result).not.toHaveProperty("checkInWeekday");
  });

  it("leaves the coach's daily targets out of the content she is given", async () => {
    // arrange
    const content = contentUsing("squat");
    const program = programWith([
      versionOf(1, "published", {
        ...content,
        nutrition: { dailyTargets: DAILY_TARGETS },
      }),
    ]);
    const { reading } = readOwnProgram({ program });

    // act
    const result = await reading;

    // assert
    if (result.status !== "published") {
      throw new Error("expected a published program");
    }
    expect(result.content).toStrictEqual(content);
    expect(result.content).not.toHaveProperty("nutrition");
  });

  it("carries the nutrition of each version she was given that has any, and never the draft's", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "superseded", contentWithNotes("Eat protein.")),
      versionOf(2, "superseded", contentUsing("old")),
      versionOf(3, "published", {
        ...contentUsing("squat"),
        nutrition: {
          dailyTargets: { ...DAILY_TARGETS, dailyCalories: 2340 },
        },
      }),
      versionOf(4, "draft", contentWithNotes("Drafted notes.")),
    ]);
    const { reading } = readOwnProgram({ program });

    // act
    const result = await reading;

    // assert
    expect(result).toMatchObject({
      status: "published",
      nutrition: [
        {
          versionNumber: 1,
          nutrition: { targets: null, notes: "Eat protein." },
          swaps: [],
        },
        {
          versionNumber: 3,
          nutrition: {
            targets: {
              dailyCalories: 2340,
              macroShares: DAILY_TARGETS.macroShares,
            },
            notes: "",
          },
          swaps: [],
        },
      ],
    });
  });

  describe("the alternatives and swaps of her versions", () => {
    const SWAPPABLE = withSwappableLunches(contentUsing("squat"));
    const FISH_ALLERGY: ClientAllergens = {
      status: "recorded",
      known: ["fish"],
      inOwnWords: [],
    };
    const CHECKED_FOODS: FoodAllergens = {
      rice: [],
      tuna: ["fish"],
      wrap: ["gluten"],
      turkey: [],
      stock: [],
    };

    function swapOf(
      versionNumber: number,
      day: string,
      alternativeId: string,
    ): StoredRecipeSwap {
      return {
        programId: "program-1",
        versionNumber,
        day,
        placedRecipeId: "pilaf",
        alternativeId,
        swappedAt: NOW,
      };
    }

    function mondayAlternativesOf(
      reading: Awaited<ReturnType<ReadOwnProgramUseCase["execute"]>>,
    ) {
      if (reading.status !== "published") {
        throw new Error("expected a published program");
      }

      return reading.nutrition.map(({ versionNumber, nutrition }) => [
        versionNumber,
        nutrition.mealWeek.mon
          .flatMap((meal) => meal.items)
          .flatMap((item) => (item.kind === "recipe" ? item.alternatives : []))
          .map(({ id }) => id),
      ]);
    }

    it("lists every alternative of each version she was given for a client who was never asked about allergies", async () => {
      // arrange
      const program = programWith([
        versionOf(1, "superseded", SWAPPABLE),
        versionOf(2, "published", SWAPPABLE),
        versionOf(3, "draft", SWAPPABLE),
      ]);
      const { reading } = readOwnProgram({ program });

      // act
      const result = await reading;

      // assert
      expect(mondayAlternativesOf(result)).toEqual([
        [1, ["tuna-bowl", "turkey-wrap"]],
        [2, ["tuna-bowl", "turkey-wrap"]],
      ]);
    });

    it("gives each version its own swaps as day, recipe and alternative only", async () => {
      // arrange
      const program = programWith([
        versionOf(1, "superseded", SWAPPABLE),
        versionOf(2, "published", SWAPPABLE),
      ]);
      const { reading, swapsAskedFor } = readOwnProgram({
        program,
        swaps: [
          swapOf(2, "2026-12-14", "turkey-wrap"),
          swapOf(1, "2026-12-07", "tuna-bowl"),
          swapOf(2, "2026-12-21", "tuna-bowl"),
        ],
      });

      // act
      const result = await reading;

      // assert
      expect(result).toMatchObject({
        nutrition: [
          {
            versionNumber: 1,
            swaps: [
              {
                day: "2026-12-07",
                placedRecipeId: "pilaf",
                alternativeId: "tuna-bowl",
              },
            ],
          },
          {
            versionNumber: 2,
            swaps: [
              {
                day: "2026-12-14",
                placedRecipeId: "pilaf",
                alternativeId: "turkey-wrap",
              },
              {
                day: "2026-12-21",
                placedRecipeId: "pilaf",
                alternativeId: "tuna-bowl",
              },
            ],
          },
        ],
      });
      expect(swapsAskedFor).toEqual(["program-1"]);
      expect(JSON.stringify(result)).not.toContain("swappedAt");
      expect(JSON.stringify(result)).not.toContain("programId");
    });

    it("leaves out an alternative that holds one of her recorded allergens", async () => {
      // arrange
      const program = programWith([versionOf(1, "published", SWAPPABLE)]);
      const { reading, foodsAskedFor } = readOwnProgram({
        program,
        clientAllergens: FISH_ALLERGY,
        foodAllergens: CHECKED_FOODS,
      });

      // act
      const result = await reading;

      // assert
      expect(mondayAlternativesOf(result)).toEqual([[1, ["turkey-wrap"]]]);
      expect(foodsAskedFor).toEqual([
        ["rice", "tuna", "wrap", "turkey", "stock"],
      ]);
    });

    it.each<ClientAllergens>([{ status: "not-asked" }, { status: "none" }])(
      "never asks what the foods hold when her allergens are $status",
      async (clientAllergens) => {
        // arrange
        const program = programWith([versionOf(1, "published", SWAPPABLE)]);
        const { reading, foodsAskedFor } = readOwnProgram({
          program,
          clientAllergens,
        });

        // act
        const result = await reading;

        // assert
        expect(mondayAlternativesOf(result)).toEqual([
          [1, ["tuna-bowl", "turkey-wrap"]],
        ]);
        expect(foodsAskedFor).toEqual([]);
      },
    );
  });

  it("lists the versions she was given in ascending order and never the draft", async () => {
    // arrange
    const program = programWith([
      {
        ...versionOf(3, "draft", contentUsing("drafted")),
        changeNote: "Deload moved a week earlier.",
      },
      {
        ...versionOf(2, "published", contentUsing("squat")),
        changeNote: "Squats moved to Friday.",
      },
      versionOf(1, "superseded", contentUsing("old")),
    ]);
    const { reading } = readOwnProgram({ program });

    // act
    const result = await reading;

    // assert
    expect(result).toMatchObject({
      status: "published",
      versions: [
        { number: 1, publishedAt: PUBLISHED_AT, changeNote: "" },
        {
          number: 2,
          publishedAt: PUBLISHED_AT,
          changeNote: "Squats moved to Friday.",
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain(
      "Deload moved a week earlier.",
    );
  });

  describe("what changed", () => {
    function versionTwoPublished(): Program {
      return programWith([
        versionOf(1, "superseded", contentUsing("old")),
        {
          ...versionOf(2, "published", contentUsing("squat")),
          changeNote: "Squats moved to Friday.",
        },
      ]);
    }

    it("shows her what changed in her published version until she dismisses it", async () => {
      // arrange
      const { reading, dismissalsAskedFor } = readOwnProgram({
        program: versionTwoPublished(),
      });

      // act
      const result = await reading;

      // assert
      expect(result).toMatchObject({
        whatChanged: {
          versionNumber: 2,
          changeNote: "Squats moved to Friday.",
        },
      });
      expect(dismissalsAskedFor).toEqual([
        { programId: "program-1", versionNumber: 2 },
      ]);
    });

    it("shows her nothing once she dismissed that version", async () => {
      // arrange
      const { reading } = readOwnProgram({
        program: versionTwoPublished(),
        dismissed: [2],
      });

      // act
      const result = await reading;

      // assert
      expect(result).toMatchObject({ whatChanged: null });
    });

    it("does not ask about a dismissal when there is nothing to show", async () => {
      // arrange
      const { reading, dismissalsAskedFor } = readOwnProgram({
        program: programWith([
          versionOf(1, "published", contentUsing("squat")),
        ]),
      });

      // act
      const result = await reading;

      // assert
      expect(result).toMatchObject({ whatChanged: null });
      expect(dismissalsAskedFor).toEqual([]);
    });

    it("shows a newer version's note after she dismissed an older one", async () => {
      // arrange
      const program = programWith([
        versionOf(1, "superseded", contentUsing("old")),
        versionOf(2, "superseded", contentUsing("old")),
        {
          ...versionOf(3, "published", contentUsing("squat")),
          changeNote: "Deload moved a week earlier.",
        },
      ]);
      const { reading } = readOwnProgram({ program, dismissed: [2] });

      // act
      const result = await reading;

      // assert
      expect(result).toMatchObject({
        whatChanged: {
          versionNumber: 3,
          changeNote: "Deload moved a week earlier.",
        },
      });
    });
  });
});
