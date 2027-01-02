import { describe, expect, it, vi } from "vitest";

import { CalendarDay } from "./calendar-day";
import type { ClientAllergens } from "./client-allergens-port";
import type { ClientCoaching } from "./client-coaching-port";
import type { ClientCycleFacts } from "./client-cycle-port";
import type { ClientIdentity } from "./client-identity-port";
import type { ClientNutritionFacts } from "./client-nutrition-port";
import { EQUIPMENT, type LibraryExercise } from "./library-exercise";
import type { MealPlan } from "./meal-filling";
import { OwnFormula } from "./own-formula";
import type { FoodAllergensPort } from "./food-allergens-port";
import type { FoodAllergens } from "./nutrition-warnings";
import type {
  PlaceableNutrition,
  PlaceableRecipe,
} from "./placeable-nutrition-port";
import { Program } from "./program";
import type { Block, ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";
import { ReadProgramDraftUseCase } from "./read-program-draft-use-case";

const CREATED = new Date("2026-11-20T09:00:00.000Z");
const SAVED = new Date("2026-11-21T10:30:00.000Z");
const NOW = new Date("2026-11-22T08:00:00.000Z");
const WORK_START = new Date("2026-12-04T08:00:00.000Z");
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const CLIENT_ID = "client-1";
const COACH_ACCOUNT_ID = "coach-1";

const APPROVED: ClientCoaching = {
  answers: {
    status: "approved",
    coachingFacts: {
      goal: "Build muscle",
      level: "intermediate",
      trainingDays: 4,
      sessionMinutes: 45,
      equipment: ["Full gym"],
      trainingPlace: "Gym",
      limitations: "Lower back, no heavy hinges",
    },
  },
  equipmentOptions: [],
  goalOptions: [],
};

const NOT_APPROVED: ClientCoaching = {
  answers: { status: "not-approved" },
  equipmentOptions: [],
  goalOptions: [],
};

function libraryExercise(
  id: string,
  name: string,
  overrides: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name,
    type: "cardio",
    unit: "time",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: "",
    videoPath: null,
    archived: false,
    ...overrides,
  };
}

const WALKING = libraryExercise("exercise-walk", "Walking");
const ARCHIVED_SQUAT = libraryExercise("exercise-squat", "Back squat", {
  type: "resistance",
  unit: "reps",
  archived: true,
});

const HER_NUTRITION: PlaceableNutrition = {
  foods: [
    {
      foodId: "banana",
      name: "Banana",
      category: "carb",
      icon: "fruit",
      kcal: 89,
      protein: 1.1,
      carb: 22.8,
      fat: 0.3,
      defaultPortionGrams: 120,
    },
  ],
  recipes: [],
  mealTimeTags: [{ id: "mt-breakfast", label: "Breakfast" }],
};

const FOOD_ALLERGENS: FoodAllergens = { banana: null };

const NO_NUTRITION: PlaceableNutrition = {
  foods: [],
  recipes: [],
  mealTimeTags: [],
};

const STRENGTH_CLIENTS = OwnFormula.reconstitute({
  id: "formula-1",
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
  createdAt: CREATED,
  updatedAt: SAVED,
});

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
};

const HEALTH_FLAGS = {
  chronicCondition: false,
  chronicMedication: true,
  pregnant: false,
  postpartum: false,
  breastfeeding: true,
};

const NUTRITION_FACTS: ClientNutritionFacts = {
  dateOfBirth: "1992-05-14",
  weightKg: 64.2,
  weightRecordedAt: "2026-11-20T08:00:00.000Z",
  heightCm: 168,
  activityLevel: "Lightly active",
  healthFlags: HEALTH_FLAGS,
  mealHabits: {
    mainMeals: 3,
    snacks: 1,
    firstMeal: "7-to-9",
    lastMeal: "18-to-20",
  },
};

const CYCLE_FACTS: ClientCycleFacts = {
  cycleMode: "adapted",
  lastPeriodStart: "2026-11-02",
  cycleLengthDays: 29,
};

const CLIENT_ALLERGENS: ClientAllergens = {
  status: "recorded",
  known: ["sesame"],
  inOwnWords: ["kiwi"],
};

const HOURS_EAST_OF_UTC: Record<string, number> = {
  "Europe/Bucharest": 2,
  "America/Los_Angeles": -8,
};

function dayAtFixedOffset(instant: Date, timeZone: string): CalendarDay | null {
  const hours = HOURS_EAST_OF_UTC[timeZone];

  if (hours === undefined) {
    return null;
  }

  const shifted = new Date(instant.getTime() + hours * 3_600_000);

  return CalendarDay.of(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

const CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

function anasProgram(
  versions: ProgramVersionSnapshot[],
  dayOne: Date | null = null,
): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "intermediate",
    language: "ro",
    createdAt: CREATED,
    updatedAt: SAVED,
    dayOne,
    versions,
  });
}

const DRAFT_VERSION: ProgramVersionSnapshot = {
  number: 1,
  status: "draft",
  content: CONTENT,
  guideTexts: {},
  changeNote: "",
  createdAt: CREATED,
  updatedAt: SAVED,
  publishedAt: null,
};

const PER_100G = { kcal: 89, protein: 1.1, carb: 22.8, fat: 0.3 };

function planPlacing(...foodIds: string[]): MealPlan {
  return {
    meals: [{ id: "breakfast", name: "Breakfast", time: "08:00" }],
    filledMeals: [
      {
        day: "mon",
        mealId: "breakfast",
        items: foodIds.map((foodId) => ({
          id: `placed-${foodId}`,
          kind: "food",
          foodId,
          name: foodId,
          icon: "other",
          grams: 100,
          per100g: PER_100G,
        })),
      },
    ],
  };
}

function porridgeMadeOf(...foodIds: string[]): PlaceableRecipe {
  return {
    recipeId: "porridge",
    name: "Porridge",
    icon: null,
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "",
    tagIds: [],
    ingredients: foodIds.map((foodId) => ({
      foodId,
      name: foodId,
      grams: 40,
      method: "boiled",
      ...PER_100G,
      allergens: null,
    })),
  };
}

function foundationOf(weeks: number): Block {
  return {
    id: "block-1",
    originId: "block-1",
    type: "foundation",
    weeks,
    trainingDays: 3,
    calibrationWeek: false,
    introText: "",
    clientNote: "",
    split: { shape: "full-body", name: "", text: "" },
    targetMinutes: 60,
    calendar: {
      mon: { kind: "rest" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
    sessions: [],
    cardioSessions: [],
    dailySteps: 8000,
    missedDayNote: "",
  };
}

const PUBLISHED_BLOCK = foundationOf(4);

const SECOND_DRAFT_PROGRAM = Program.reconstitute({
  ...anasProgram([]).toSnapshot(),
  dayOne: PUBLISHED_AT,
  versions: [
    {
      number: 1,
      status: "published",
      content: { ...CONTENT, plan: { blocks: [PUBLISHED_BLOCK] } },
      guideTexts: {},
      changeNote: "",
      createdAt: CREATED,
      updatedAt: PUBLISHED_AT,
      publishedAt: PUBLISHED_AT,
    },
    {
      ...DRAFT_VERSION,
      number: 2,
      content: { ...CONTENT, plan: { blocks: [foundationOf(5)] } },
    },
  ],
});

type Arrangement = {
  clients?: ClientIdentity[];
  coachingEnded?: boolean;
  clientCoaching?: ClientCoaching;
  programs?: Program[];
  workStart?: Date | null;
  factsOf?: (clientId: string) => Promise<ClientNutritionFacts>;
  allergensOf?: (clientId: string) => Promise<ClientAllergens>;
  timeZone?: string | null;
  now?: Date;
  nutritionLibrary?: PlaceableNutrition;
  allergensOfFoods?: FoodAllergensPort["allergensOf"];
};

function readDraft({
  clients = [ANA],
  coachingEnded = false,
  clientCoaching = APPROVED,
  programs = [],
  workStart = null,
  factsOf = async () => NUTRITION_FACTS,
  allergensOf = async () => CLIENT_ALLERGENS,
  timeZone = "Europe/Bucharest",
  now = NOW,
  nutritionLibrary = HER_NUTRITION,
  allergensOfFoods = async () => FOOD_ALLERGENS,
}: Arrangement = {}) {
  return new ReadProgramDraftUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    coachingEndedPort: { hasEnded: async () => coachingEnded },
    clientCoachingPort: { find: async () => clientCoaching },
    clientNutritionPort: { factsOf },
    clientAllergensPort: { allergensOf },
    foodAllergensPort: { allergensOf: allergensOfFoods },
    clientCyclePort: { factsOf: async () => CYCLE_FACTS },
    clientTimeZonePort: { timeZoneOf: async () => timeZone },
    zonedDaysPort: { dayOf: dayAtFixedOffset },
    libraryExercisesPort: {
      listFor: async (coachAccountId) =>
        coachAccountId === COACH_ACCOUNT_ID ? [WALKING, ARCHIVED_SQUAT] : [],
      listUsedByProgram: async () => [],
    },
    placeableNutritionPort: {
      listFor: async (coachAccountId) =>
        coachAccountId === COACH_ACCOUNT_ID ? nutritionLibrary : NO_NUTRITION,
    },
    ownFormulasPort: {
      list: async (ownerAccountId) =>
        ownerAccountId === COACH_ACCOUNT_ID ? [STRENGTH_CLIENTS] : [],
    },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
    },
    programWorkStartPort: {
      workStartOf: async (clientId) =>
        clientId === CLIENT_ID ? workStart : null,
    },
    clockPort: { now: () => now },
  });
}

describe("ReadProgramDraftUseCase", () => {
  it("reads her draft with the program's level and language, when the draft was last saved, and what a new block starts from", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      programs: [anasProgram([DRAFT_VERSION])],
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "draft",
      client: ANA,
      coachingEnded: false,
      level: "intermediate",
      language: "ro",
      draft: {
        versionNumber: 1,
        content: CONTENT,
        guideTexts: {},
        changeNote: "",
        updatedAt: SAVED,
      },
      startingBlockSetup: {
        splitShape: "upper-lower",
        trainingDays: 4,
        sessionMinutes: 45,
        dailySteps: 6000,
        language: "ro",
      },
      libraryExercises: [WALKING, ARCHIVED_SQUAT],
      nutritionLibrary: HER_NUTRITION,
      clientAllergens: CLIENT_ALLERGENS,
      foodAllergens: FOOD_ALLERGENS,
      coachingFacts: {
        goal: "Build muscle",
        level: "intermediate",
        trainingDays: 4,
        sessionMinutes: 45,
        equipment: ["Full gym"],
        trainingPlace: "Gym",
        limitations: "Lower back, no heavy hinges",
      },
      nutritionFacts: {
        ageYears: 34,
        weightKg: 64.2,
        weightRecordedAt: "2026-11-20T08:00:00.000Z",
        heightCm: 168,
        activityLevel: "Lightly active",
        healthFlags: HEALTH_FLAGS,
        mealHabits: NUTRITION_FACTS.mealHabits,
      },
      ownFormulas: [STRENGTH_CLIENTS],
      cycle: { ...CYCLE_FACTS, today: "2026-11-22" },
      libraryEquipment: [...EQUIPMENT],
      publishOpensAt: null,
      now: NOW,
      dayOne: null,
      publishedPlan: null,
    });
  });

  it("asks once what the placed foods and the library's foods and recipe ingredients hold, each food once", async () => {
    // arrange
    const allergensOfFoods = vi.fn<FoodAllergensPort["allergensOf"]>(
      async () => FOOD_ALLERGENS,
    );
    const readProgramDraftUseCase = readDraft({
      programs: [
        anasProgram([
          {
            ...DRAFT_VERSION,
            content: {
              ...CONTENT,
              nutrition: { mealPlan: planPlacing("banana", "archived-tahini") },
            },
          },
        ]),
      ],
      nutritionLibrary: {
        ...HER_NUTRITION,
        recipes: [porridgeMadeOf("banana", "archived-oats")],
      },
      allergensOfFoods,
    });

    // act
    await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(allergensOfFoods).toHaveBeenCalledExactlyOnceWith({
      coachAccountId: COACH_ACCOUNT_ID,
      foodIds: ["banana", "archived-tahini", "archived-oats"],
    });
  });

  it("carries the published plan and its blocks for a draft of version 2, and no check-in weekday", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      programs: [SECOND_DRAFT_PROGRAM],
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "draft",
      draft: { versionNumber: 2 },
      publishedPlan: {
        plan: SECOND_DRAFT_PROGRAM.publishedPlan(),
        blocks: [PUBLISHED_BLOCK],
      },
    });
    expect(reading).not.toHaveProperty("checkInWeekday");
    expect(reading).not.toHaveProperty("publishedPlan.checkInWeekday");
  });

  it("carries the program's day 1, which a first draft does not have", async () => {
    // arrange
    const firstDraft = readDraft({ programs: [anasProgram([DRAFT_VERSION])] });
    const laterDraft = readDraft({
      programs: [anasProgram([DRAFT_VERSION], WORK_START)],
    });
    const command = { clientId: CLIENT_ID, coachAccountId: COACH_ACCOUNT_ID };

    // act
    const firstReading = await firstDraft.execute(command);
    const laterReading = await laterDraft.execute(command);

    // assert
    expect(firstReading).toMatchObject({ status: "draft", dayOne: null });
    expect(laterReading).toMatchObject({ status: "draft", dayOne: WORK_START });
  });

  it("reads when publishing opens for a client who waits for her start date, with the clock's now", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      programs: [anasProgram([DRAFT_VERSION])],
      workStart: WORK_START,
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "draft",
      publishOpensAt: WORK_START,
      now: NOW,
    });
  });

  it("maps her equipment to the library's equipment", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      clientCoaching: {
        ...APPROVED,
        answers: {
          status: "approved",
          coachingFacts: {
            goal: "Build muscle",
            level: "intermediate",
            trainingDays: 4,
            sessionMinutes: 45,
            equipment: ["Dumbbells", "Resistance bands"],
            trainingPlace: "Home",
            limitations: "",
          },
        },
      },
      programs: [anasProgram([DRAFT_VERSION])],
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "draft",
      libraryEquipment: ["Dumbbells", "Bench", "Bands"],
    });
  });

  it("shows no client profile and none of her equipment while her answers are not approved", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      clientCoaching: NOT_APPROVED,
      programs: [anasProgram([DRAFT_VERSION])],
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "draft",
      coachingFacts: null,
      libraryEquipment: [],
    });
  });

  it("starts a new block from three days of an hour while her answers are not approved", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      clientCoaching: NOT_APPROVED,
      programs: [anasProgram([DRAFT_VERSION])],
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "draft",
      startingBlockSetup: {
        splitShape: "full-body",
        trainingDays: 3,
        sessionMinutes: 60,
        dailySteps: 6000,
        language: "ro",
      },
    });
  });

  it.each([
    ["the last minute before her birthday", "2026-05-13T23:59:00.000Z", 33],
    ["the first minute of her birthday", "2026-05-14T00:00:00.000Z", 34],
  ])(
    "counts her completed years on the clock's UTC day at %s",
    async (_case, now, ageYears) => {
      // arrange
      const readProgramDraftUseCase = readDraft({
        programs: [anasProgram([DRAFT_VERSION])],
        now: new Date(now),
      });

      // act
      const reading = await readProgramDraftUseCase.execute({
        clientId: CLIENT_ID,
        coachAccountId: COACH_ACCOUNT_ID,
      });

      // assert
      expect(reading).toMatchObject({
        status: "draft",
        nutritionFacts: { ageYears },
      });
    },
  );

  it.each([
    ["the next day east of UTC", "Europe/Bucharest", "2026-12-29"],
    ["the same day west of UTC", "America/Los_Angeles", "2026-12-28"],
    ["the UTC day in an unknown time zone", "Nowhere/Zone", "2026-12-28"],
    ["the UTC day without a time zone", null, "2026-12-28"],
  ])(
    "carries her cycle facts with her own day, %s",
    async (_case, timeZone, today) => {
      // arrange
      const readProgramDraftUseCase = readDraft({
        programs: [anasProgram([DRAFT_VERSION])],
        timeZone,
        now: new Date("2026-12-28T23:30:00.000Z"),
      });

      // act
      const reading = await readProgramDraftUseCase.execute({
        clientId: CLIENT_ID,
        coachAccountId: COACH_ACCOUNT_ID,
      });

      // assert
      expect(reading).toMatchObject({
        status: "draft",
        cycle: { ...CYCLE_FACTS, today },
      });
    },
  );

  it("keeps the facts she has not given empty", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      programs: [anasProgram([DRAFT_VERSION])],
      factsOf: async () => ({
        ...NUTRITION_FACTS,
        weightKg: null,
        weightRecordedAt: null,
        heightCm: null,
        activityLevel: null,
      }),
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "draft",
      nutritionFacts: {
        weightKg: null,
        weightRecordedAt: null,
        heightCm: null,
        activityLevel: null,
      },
    });
  });

  it.each([
    ["no program", []],
    [
      "a program without a draft",
      [anasProgram([{ ...DRAFT_VERSION, status: "published" }])],
    ],
  ])("does not read her nutrition facts for %s", async (_case, programs) => {
    // arrange
    const factsOf = vi.fn(async () => NUTRITION_FACTS);
    const readProgramDraftUseCase = readDraft({ programs, factsOf });

    // act
    await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(factsOf).not.toHaveBeenCalled();
  });

  it("carries the allergens of the client it was asked for", async () => {
    // arrange
    const allergensOf = vi.fn(async () => CLIENT_ALLERGENS);
    const readProgramDraftUseCase = readDraft({
      programs: [anasProgram([DRAFT_VERSION])],
      allergensOf,
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "draft",
      clientAllergens: CLIENT_ALLERGENS,
    });
    expect(allergensOf).toHaveBeenCalledExactlyOnceWith(CLIENT_ID);
  });

  it.each([
    { status: "unknown-client", clients: [], programs: [] },
    { status: "no-program", clients: [ANA], programs: [] },
    {
      status: "no-draft",
      clients: [ANA],
      programs: [anasProgram([{ ...DRAFT_VERSION, status: "published" }])],
    },
  ])(
    "does not read her allergens when it answers $status",
    async ({ status, clients, programs }) => {
      // arrange
      const allergensOf = vi.fn(async () => CLIENT_ALLERGENS);
      const readProgramDraftUseCase = readDraft({
        clients,
        programs,
        allergensOf,
      });

      // act
      const reading = await readProgramDraftUseCase.execute({
        clientId: CLIENT_ID,
        coachAccountId: COACH_ACCOUNT_ID,
      });

      // assert
      expect(reading).toMatchObject({ status });
      expect(allergensOf).not.toHaveBeenCalled();
    },
  );

  it("still reads her draft once her coaching has ended", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      coachingEnded: true,
      programs: [anasProgram([DRAFT_VERSION])],
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toMatchObject({ status: "draft", coachingEnded: true });
  });

  it("says she has no program yet", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft();

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "no-program", client: ANA });
  });

  it("says her program holds no draft", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({
      programs: [anasProgram([{ ...DRAFT_VERSION, status: "published" }])],
    });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "no-draft" });
  });

  it("does not know a client no one paid for", async () => {
    // arrange
    const readProgramDraftUseCase = readDraft({ clients: [] });

    // act
    const reading = await readProgramDraftUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ACCOUNT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
  });
});
