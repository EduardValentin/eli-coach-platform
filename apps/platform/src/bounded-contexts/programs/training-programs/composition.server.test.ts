import type { DatabaseClient } from "~/shared/database";
import { describe, expect, it, vi } from "vitest";
import type { SessionAccount } from "~/bounded-contexts/access/public/session";
import type { ClientCoachingDto } from "~/bounded-contexts/clients/public/client-coaching-facade";

import { mapCalendar } from "~/bounded-contexts/programs/training-programs/domain/program/program-content";
import {
  programsTable,
  programVersionsTable,
} from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/schema.server";
import { createRequestArgs } from "~/composition-root/test-support/request-args";

import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  snapshotOf,
} from "~test-support/version-documents";

import {
  composeTrainingProgramsFacades,
  composeTrainingProgramsFeature,
} from "./composition.server";

const COACH: SessionAccount = {
  authSubjectId: "user_coach",
  id: "acct_coach",
  role: "COACH",
};

const ANA_ACCOUNT: SessionAccount = {
  authSubjectId: "user_ana",
  id: "acct_ana",
  role: "CLIENT",
};

const PROGRAM_ID = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";

const EXERCISE_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const RECIPE_ID = "5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d";

const CLIENT_ID = "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22";

const ANA_IDENTITY = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  email: "ana@example.com",
  dateOfBirth: "1992-05-14",
  gender: "female",
};

const ANA: ClientCoachingDto = {
  clientId: CLIENT_ID,
  answersApproved: true,
  coachingFacts: {
    primaryGoal: "Build muscle",
    level: "beginner",
    trainingDays: 3,
    sessionMinutes: 60,
    equipment: ["Dumbbells"],
    trainingPlace: "Gym",
    limitations: "",
  },
  equipmentOptions: [
    { equipment: "Dumbbells", exclusive: false },
    { equipment: "Bodyweight only", exclusive: true },
  ],
  primaryGoalOptions: ["Build muscle"],
};

const SETUP = {
  goal: "Build muscle",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Bodyweight only"],
};

const OWN_FORMULA = {
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
};

describe("composeTrainingProgramsFeature", () => {
  it("reads the card from the client's identity, her coaching standing, her coaching and the programs table, asking each owner", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const card = await feature.coachProgramController.loadCard(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(card).toEqual({ state: "ready-to-build", gender: "female" });
    expect(handles.clientLookupFacade.identityOf).toHaveBeenCalledWith(
      CLIENT_ID,
    );
    expect(handles.coachingEndedFacade.coachingEndedOf).toHaveBeenCalledWith(
      CLIENT_ID,
    );
    expect(handles.clientCoachingFacade.coachingOf).toHaveBeenCalledWith(
      CLIENT_ID,
    );
  });

  it("reads her coaching as ended from the sales facade", async () => {
    // arrange
    const handles = createHandles();
    handles.coachingEndedFacade.coachingEndedOf.mockResolvedValue({
      clientId: CLIENT_ID,
      coachingEnded: true,
    });
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const card = await feature.coachProgramController.loadCard(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(card).toEqual({ state: "coaching-ended", gender: "female" });
  });

  it("reads the setup with the choices the client's coaching offers", async () => {
    // arrange
    const feature = composeTrainingProgramsFeature(createHandles());

    // act
    const setup = await feature.coachProgramController.loadSetup(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(setup).toMatchObject({
      state: "ready",
      choices: {
        goals: [{ value: "Build muscle", label: "Muscle gain" }],
        equipment: [
          { value: "Dumbbells", exclusive: false },
          { value: "Bodyweight only", exclusive: true },
        ],
      },
    });
  });

  it("reads the draft with her allergens from her coaching", async () => {
    // arrange
    const handles = createHandles();
    handles.clientCoachingFacade.allergensOf.mockResolvedValue({
      clientId: CLIENT_ID,
      status: "recorded",
      known: ["sesame"],
      inOwnWords: ["kiwi"],
    });
    const feature = composeTrainingProgramsFeature({
      ...handles,
      database: databaseHoldingProgram("draft"),
    });

    // act
    const view = await feature.coachProgramController.loadDraft(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(view).toMatchObject({
      state: "draft",
      clientAllergens: { status: "recorded", known: ["sesame"] },
    });
    expect(handles.clientCoachingFacade.allergensOf).toHaveBeenCalledWith(
      CLIENT_ID,
    );
  });

  it("shows her nothing published when her programs table holds no program, asking the clients facade who she is", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const view = await feature.ownProgramController.loadOwnProgram(
      clientArgs(new Request("https://evoa.fit/client/program")),
    );

    // assert
    expect(view).toEqual({ state: "awaiting" });
    expect(handles.clientLookupFacade.reachOfSubject).toHaveBeenCalledWith(
      "user_ana",
    );
  });

  it("refuses a video to her without asking the library when she has no published program", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const response = await feature.ownProgramController.openExerciseVideo(
      clientArgs(
        new Request(
          `https://evoa.fit/api/client/program/exercises/${EXERCISE_ID}/video/${EXERCISE_ID}`,
        ),
      ),
      { exerciseId: EXERCISE_ID, videoId: EXERCISE_ID },
    );

    // assert
    expect(response.status).toBe(404);
    expect(handles.exerciseVideosFacade.openVideo).not.toHaveBeenCalled();
  });

  it("refuses a recipe photo to her without asking the library when she has no published program", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const response = await feature.ownProgramController.openRecipePhoto(
      clientArgs(
        new Request(
          `https://evoa.fit/api/client/program/recipes/${RECIPE_ID}/photo/${RECIPE_ID}`,
        ),
      ),
      { recipeId: RECIPE_ID, photoId: RECIPE_ID },
    );

    // assert
    expect(response.status).toBe(404);
    expect(handles.recipePhotosFacade.openPhoto).not.toHaveBeenCalled();
  });

  it("reports a start that could not reach the programs table to the logger it is handed, and saves no equipment", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const outcome = await feature.coachProgramController.create(
      coachArgs(
        new Request(`https://evoa.fit/coach/clients/${CLIENT_ID}/program/new`, {
          body: JSON.stringify(SETUP),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        }),
      ),
      CLIENT_ID,
    );

    // assert
    expect(outcome).toEqual({ status: "failed" });
    expect(
      handles.libraryExercisesFacade.listLibraryExercises,
    ).toHaveBeenCalledWith(COACH.id);
    expect(
      handles.exerciseUsageFacade.recordVersionUsage,
    ).not.toHaveBeenCalled();
    expect(handles.loggerPort.error).toHaveBeenCalledOnce();
    expect(handles.loggerPort.error).toHaveBeenCalledWith(
      "Program could not be started; nothing was saved.",
      {
        clientId: CLIENT_ID,
        errorCategory: "program_start_failure",
        errorClass: "Error",
      },
    );
    expect(handles.clientCoachingFacade.saveEquipment).not.toHaveBeenCalled();
  });

  it("logs a publication's warning counts from her allergens, the coach's foods and her exercises", async () => {
    // arrange
    const handles = {
      ...createHandles(),
      database: databaseHoldingPublishableDraft(),
    };
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const response = await feature.coachProgramController.publish(
      coachArgs(
        new Request(
          `https://evoa.fit/api/coach/clients/${CLIENT_ID}/program/publication`,
          {
            body: JSON.stringify({
              updatedAt: CREATED_AT.toISOString(),
              timeZone: "Europe/London",
            }),
            headers: { "Content-Type": "application/json" },
            method: "POST",
          },
        ),
      ),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(handles.clientCoachingFacade.allergensOf).toHaveBeenCalledWith(
      CLIENT_ID,
    );
    expect(
      handles.placeableNutritionFacade.allergensOfFoods,
    ).toHaveBeenCalledWith({ coachAccountId: COACH.id, foodIds: [] });
    expect(
      handles.libraryExercisesFacade.listLibraryExercises,
    ).toHaveBeenCalledWith(COACH.id);
    expect(handles.loggerPort.info).toHaveBeenCalledWith("Program published.", {
      clientId: CLIENT_ID,
      versionNumber: 1,
      eventCategory: "program_published",
      warningCounts: { "strength-for-beginner": 1 },
    });
  });

  it("reports an own formula that could not reach the own formulas table to the logger it is handed", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeTrainingProgramsFeature(handles);

    // act
    const response = await feature.ownFormulasController.create(
      coachArgs(
        new Request("https://evoa.fit/api/coach/resting-rate-formulas", {
          body: JSON.stringify(OWN_FORMULA),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        }),
      ),
    );

    // assert
    expect(response.status).toBe(500);
    expect(handles.loggerPort.error).toHaveBeenCalledWith(
      "Own formula could not be created.",
      { errorCategory: "own_formula_creation_failure", errorClass: "Error" },
    );
  });
});

describe("composeTrainingProgramsFacades", () => {
  it("answers a client's published program from the programs table through the facade it composes", async () => {
    // arrange
    const { handles } = composeTrainingProgramsFacades({
      database: databaseHoldingProgram("published"),
    });

    // act
    const published =
      await handles.publishedProgramFacade.publishedProgramOf(CLIENT_ID);

    // assert
    expect(published).toEqual({
      programId: PROGRAM_ID,
      dayOne: FIRST_PUBLISHED_AT.toISOString(),
    });
  });
});

function clientArgs(request: Request) {
  return createRequestArgs({
    session: { account: ANA_ACCOUNT, kind: "authenticated" },
    request,
  });
}

function createHandles() {
  return {
    libraryExercisesFacade: {
      listLibraryExercises: vi.fn().mockResolvedValue([]),
      listExercisesByIds: vi.fn().mockResolvedValue([]),
    },
    exerciseUsageFacade: {
      recordVersionUsage: vi.fn().mockResolvedValue({ status: "recorded" }),
    },
    placeableNutritionFacade: {
      listPlaceable: vi
        .fn()
        .mockResolvedValue({ foods: [], recipes: [], mealTimeTags: [] }),
      allergensOfFoods: vi.fn().mockResolvedValue([]),
      allergensOfFoodsByIds: vi.fn().mockResolvedValue([]),
      ownsAll: vi.fn().mockResolvedValue(true),
    },
    nutritionUsageFacade: {
      recordVersionUsage: vi.fn().mockResolvedValue({ status: "recorded" }),
    },
    exerciseVideosFacade: {
      openVideo: vi.fn().mockResolvedValue({ status: "not-found" }),
    },
    recipePhotosFacade: {
      currentPhotoIdOf: vi.fn().mockResolvedValue(null),
      openPhoto: vi.fn().mockResolvedValue({ status: "not-found" }),
    },
    clientCoachingFacade: {
      allergensOf: vi
        .fn()
        .mockResolvedValue({ clientId: CLIENT_ID, status: "not-asked" }),
      coachingOf: vi.fn().mockResolvedValue(ANA),
      cycleFactsOf: vi.fn().mockResolvedValue({
        clientId: CLIENT_ID,
        cycleMode: null,
        lastPeriodStart: null,
        cycleLengthDays: null,
      }),
      nutritionFactsOf: vi.fn().mockResolvedValue({
        clientId: CLIENT_ID,
        weightKg: null,
        heightCm: null,
        activityLevel: null,
        healthFlags: {
          chronicCondition: false,
          chronicMedication: false,
          pregnant: false,
          postpartum: false,
          breastfeeding: false,
        },
        mealHabits: null,
      }),
      saveEquipment: vi.fn().mockResolvedValue({ status: "saved" }),
    },
    clientLookupFacade: {
      identityOf: vi.fn().mockResolvedValue(ANA_IDENTITY),
      reachOf: vi
        .fn()
        .mockResolvedValue({ clientId: CLIENT_ID, timeZone: "Europe/London" }),
      reachOfSubject: vi
        .fn()
        .mockResolvedValue({ clientId: CLIENT_ID, timeZone: "Europe/London" }),
    },
    coachingEndedFacade: {
      coachingEndedOf: vi
        .fn()
        .mockResolvedValue({ clientId: CLIENT_ID, coachingEnded: false }),
    },
    programWorkStartFacade: {
      programWorkStartOf: vi
        .fn()
        .mockResolvedValue({ clientId: CLIENT_ID, workStartsAt: null }),
    },
    paidPeriodFacade: {
      startPaidPeriod: vi.fn().mockResolvedValue(undefined),
      settleRenewal: vi.fn().mockResolvedValue(undefined),
    },
    clockPort: { now: () => new Date("2026-11-20T09:00:00.000Z") },
    database: createDatabaseWithoutProgramsThatRefusesWrites(),
    loggerPort: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
    clientBellFacade: { record: vi.fn().mockResolvedValue(undefined) },
    productEmailPort: {
      provider: "resend" as const,
      send: vi.fn().mockResolvedValue({ kind: "sent" }),
    },
    publicAppUrl: "https://evoa.fit",
    appBasePath: "",
    contactEmail: "hello@evoa.fit",
  };
}

function databaseHoldingProgram(status: "draft" | "published"): DatabaseClient {
  const [version] = [
    snapshotOf(1, status, {
      header: { title: "Plan", focus: "", personalNote: "" },
      plan: { blocks: [] },
      nutritionNotes: "",
      lifestyleNotes: "",
    }),
  ];
  const programRow = {
    id: PROGRAM_ID,
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: FIRST_PUBLISHED_AT,
  };
  const executor = {
    select: () => ({
      from: (table: unknown) => ({
        where: () =>
          table === programsTable
            ? { limit: async () => [programRow] }
            : {
                orderBy: async () =>
                  table === programVersionsTable
                    ? [{ programId: PROGRAM_ID, ...version }]
                    : [],
              },
      }),
    }),
  };

  return {
    ...executor,
    transaction: (work: (transaction: unknown) => Promise<unknown>) =>
      work(executor),
  } as unknown as DatabaseClient;
}

/** Version 1 in draft: one Strength block of rest days, for a beginner. */
function databaseHoldingPublishableDraft(): DatabaseClient {
  const version = {
    programId: PROGRAM_ID,
    ...snapshotOf(1, "draft", {
      header: { title: "Plan", focus: "", personalNote: "" },
      plan: {
        blocks: [
          {
            id: "block-1",
            originId: "block-1",
            type: "strength",
            weeks: 4,
            trainingDays: 3,
            calibrationWeek: false,
            introText: "",
            clientNote: "",
            split: { shape: "full-body", name: "", text: "" },
            targetMinutes: 60,
            calendar: mapCalendar(() => ({ kind: "rest" })),
            sessions: [],
            cardioSessions: [],
            dailySteps: 6000,
            missedDayNote: "",
          },
        ],
      },
      nutritionNotes: "",
      lifestyleNotes: "",
    }),
    updatedAt: CREATED_AT,
  };
  const programRow = {
    id: PROGRAM_ID,
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: null,
  };
  const executor = {
    select: () => ({
      from: (table: unknown) => ({
        where: () =>
          table === programsTable
            ? { limit: async () => [programRow] }
            : { orderBy: async () => [version] },
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({ returning: async () => [{ number: 1 }] }),
      }),
    }),
    transaction: (work: (transaction: unknown) => Promise<unknown>) =>
      work(executor),
  };

  return executor as unknown as DatabaseClient;
}

function createDatabaseWithoutProgramsThatRefusesWrites(): DatabaseClient {
  const noRows = {
    from: () => ({
      where: () => ({ limit: async () => [], orderBy: async () => [] }),
    }),
  };
  const insert = () => {
    throw new Error("database down");
  };
  const transaction = {
    select: () => noRows,
    insert,
    transaction: (work: (executor: unknown) => Promise<unknown>) =>
      work(transaction),
  };

  return {
    select: () => noRows,
    insert,
    transaction: transaction.transaction,
  } as unknown as DatabaseClient;
}

function coachArgs(
  request = new Request(`https://evoa.fit/coach/clients/${CLIENT_ID}`),
) {
  return createRequestArgs({
    portal: {
      appBasePath: "/",
      publicAppUrl: "https://evoa.fit",
      signInUrl: "https://accounts.evoa.fit/sign-in",
    },
    session: { account: COACH, kind: "authenticated" },
    request,
  });
}
