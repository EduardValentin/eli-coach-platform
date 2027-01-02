import {
  OwnFormula,
  type AnnounceProgramPublicationUseCase,
  type Block,
  type DiscardProgramDraftResult,
  type DiscardProgramDraftUseCase,
  type DraftCycle,
  type DraftSummary,
  type LibraryExercise,
  type ProgramCardReading,
  type ProgramContent,
  type ProgramDraftReading,
  type ProgramPageReading,
  type ProgramSetupReading,
  type PublishedPlan,
  type PublishProgramResult,
  type PublishProgramUseCase,
  type ReadProgramCardUseCase,
  type ReadProgramDocumentUseCase,
  type ReadProgramDraftUseCase,
  type ReadProgramPageUseCase,
  type ReadProgramSetupUseCase,
  type ReportProgramPublicationUseCase,
  type SaveProgramDraftResult,
  type SaveProgramDraftUseCase,
  type SettlePaidCoachingUseCase,
  type StartProgramResult,
  type StartNextVersionUseCase,
  type StartProgramUseCase,
  type VersionListing,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { VersionNutritionView } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { describe, expect, it, vi } from "vitest";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { CoachProgramController } from "./coach-program-controller.server";

const CLIENT_ID = "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22";
const CLIENT_PAGE = `/coach/clients/${CLIENT_ID}`;
const BUILDER_PAGE = `${CLIENT_PAGE}/program/draft`;
const PROGRAM_PAGE = `${CLIENT_PAGE}/program`;

const COACH: SessionAccount = {
  authSubjectId: "user_eli",
  id: "acct_eli",
  role: "COACH",
};

const CLIENT_SESSION: ResolvedSession = {
  account: { ...COACH, role: "CLIENT" },
  kind: "authenticated",
};

const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

const ANA = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
} as const;

const DRAFT: DraftSummary = {
  versionNumber: 1,
  blocks: [
    { type: "foundation", weeks: 4, filledSessions: 0, sessions: 3 },
    { type: "deload", weeks: 1, filledSessions: 1, sessions: 1 },
  ],
  stillMissing: [{ kind: "sessions-without-exercises", count: 3 }],
};

const DRAFT_BLOCKS = [
  {
    type: "foundation",
    typeLabel: "Foundation",
    weeks: 4,
    filledSessions: 0,
    sessions: 3,
  },
  {
    type: "deload",
    typeLabel: "Deload",
    weeks: 1,
    filledSessions: 1,
    sessions: 1,
  },
];

const SETUP = {
  goal: "Build muscle",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Dumbbells"],
} as const;

const READY_SETUP: ProgramSetupReading = {
  status: "ready",
  client: ANA,
  startingValues: SETUP,
  goalOptions: ["Build muscle", "A goal without a coach label"],
  equipmentOptions: [
    { value: "Dumbbells", exclusive: false },
    { value: "Bodyweight only", exclusive: true },
  ],
  splitShapeByTrainingDays: {
    2: "full-body",
    3: "full-body",
    4: "upper-lower",
    5: "upper-lower",
  },
};

const CONTENT: ProgramContent = {
  header: { title: "Strong spring", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

const SAVED_AT = new Date("2026-11-21T10:30:00.000Z");

const NEWER_SAVED_AT = new Date("2026-11-21T10:31:00.000Z");

const NOW = new Date("2026-11-22T08:00:00.000Z");

const WORK_START = new Date("2026-12-04T08:00:00.000Z");

const REFUSED_AT = new Date("2027-01-04T12:00:00.000Z");

const WALKING: LibraryExercise = {
  id: "exercise-walk",
  name: "Walking",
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
  videoPath: "/coach/exercises/exercise-walk/videos/video-1",
  archived: true,
};

const CYCLE: DraftCycle = {
  cycleMode: "adapted",
  lastPeriodStart: "2026-11-02",
  cycleLengthDays: 29,
  today: "2026-11-22",
};

const NUTRITION_FACTS = {
  ageYears: 34,
  weightKg: 64.2,
  heightCm: null,
  activityLevel: "Lightly active",
  healthFlags: {
    chronicCondition: false,
    chronicMedication: true,
    pregnant: false,
    postpartum: false,
    breastfeeding: false,
  },
  mealHabits: {
    mainMeals: 3,
    snacks: 1,
    firstMeal: "7-to-9",
    lastMeal: "18-to-20",
  },
} as const;

const STRENGTH_CLIENTS = {
  id: "5d6e7f80-9a0b-4c1d-8e2f-3a4b5c6d7e8f",
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6.25,
  ageMultiplier: -4,
  constant: -150,
};

const NUTRITION_LIBRARY = {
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

const DRAFT_READING: ProgramDraftReading = {
  status: "draft",
  client: ANA,
  coachingEnded: true,
  level: "intermediate",
  language: "ro",
  draft: {
    versionNumber: 1,
    content: CONTENT,
    guideTexts: {},
    changeNote: "",
    updatedAt: SAVED_AT,
  },
  startingBlockSetup: {
    splitShape: "upper-lower",
    trainingDays: 4,
    sessionMinutes: 45,
    dailySteps: 6000,
    language: "ro",
  },
  libraryExercises: [WALKING],
  nutritionLibrary: NUTRITION_LIBRARY,
  clientAllergens: {
    status: "recorded",
    known: ["sesame"],
    inOwnWords: ["kiwi"],
  },
  foodAllergens: { "food-1": ["sesame"], "food-2": null },
  coachingFacts: {
    goal: "Build muscle",
    level: "intermediate",
    trainingDays: 4,
    sessionMinutes: 45,
    equipment: ["Dumbbells"],
    trainingPlace: "Home",
    limitations: "Left knee, no deep lunges",
  },
  nutritionFacts: NUTRITION_FACTS,
  ownFormulas: [
    OwnFormula.reconstitute({
      ...STRENGTH_CLIENTS,
      ownerAccountId: COACH.id,
      createdAt: SAVED_AT,
      updatedAt: SAVED_AT,
    }),
  ],
  cycle: CYCLE,
  libraryEquipment: ["Dumbbells", "Bench"],
  publishOpensAt: WORK_START,
  now: NOW,
  dayOne: null,
  publishedPlan: null,
};

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");

const PUBLISHED_PLAN = {
  versionNumber: 1,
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
    {
      id: "block-2",
      type: "hypertrophy",
      weeks: 6,
      written: false,
      filled: false,
    },
  ],
} as const satisfies PublishedPlan;

const PUBLISHED_PLAN_VIEW = {
  versionNumber: 1,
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
    {
      id: "block-2",
      type: "hypertrophy",
      weeks: 6,
      written: false,
      filled: false,
    },
  ],
  now: NOW.toISOString(),
};

const SECOND_PUBLISHED_AT = new Date("2026-12-18T12:00:00.000Z");

const PUBLISHED_BLOCK: Block = {
  id: "block-1",
  originId: "block-1",
  type: "foundation",
  weeks: 4,
  trainingDays: 3,
  calibrationWeek: true,
  introText: "Start easy.",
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

const VERSIONS: VersionListing[] = [
  {
    number: 1,
    status: "superseded",
    publishedAt: PUBLISHED_AT,
    changeNote: "",
  },
  {
    number: 2,
    status: "published",
    publishedAt: SECOND_PUBLISHED_AT,
    changeNote: "",
  },
  { number: 3, status: "draft", publishedAt: null, changeNote: "" },
];

const NUTRITION_BY_VERSION: VersionNutritionView[] = [
  {
    versionNumber: 1,
    nutrition: {
      targets: null,
      phaseCalorieChanges: {
        menstrual: 0,
        follicular: 0,
        ovulatory: 0,
        luteal: 0,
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
    },
    swaps: [],
  },
];

const PUBLISHED_PAGE_READING = {
  status: "published",
  client: ANA,
  coachingEnded: true,
  plan: PUBLISHED_PLAN,
  content: CONTENT,
  guideTexts: { warmUp: "Mine" },
  level: "intermediate",
  language: "ro",
  libraryExercises: [WALKING],
  now: NOW,
  versions: VERSIONS,
  draftVersionNumber: 3,
  nutrition: NUTRITION_BY_VERSION,
} as const satisfies ProgramPageReading;

const PUBLISHED_CARD_READING = {
  status: "published",
  gender: "female",
  plan: PUBLISHED_PLAN,
  now: NOW,
  coachingEnded: false,
  draftVersionNumber: null,
} as const satisfies ProgramCardReading;

const SAVE_REQUEST = {
  content: CONTENT,
  guideTexts: { warmUp: "Mine" },
  changeNote: "Why",
  level: "advanced",
  language: "en",
  updatedAt: SAVED_AT.toISOString(),
} as const;

const PUBLISH_REQUEST = {
  updatedAt: SAVED_AT.toISOString(),
  timeZone: "Europe/Bucharest",
} as const;

describe("CoachProgramController loadCard", () => {
  it.each([
    ["waiting", "waiting"],
    ["ready-to-build", "ready-to-build"],
    ["coaching-ended", "coaching-ended"],
  ] as const)(
    "answers the %s card with her gender",
    async (status, expectedState) => {
      // arrange
      const { coachProgramController } = createController({
        card: { status, gender: "male" },
      });

      // act
      const card = await coachProgramController.loadCard(
        coachArgs(),
        CLIENT_ID,
      );

      // assert
      expect(card).toEqual({ state: expectedState, gender: "male" });
    },
  );

  it("summarises her draft with its labelled blocks and what is still missing", async () => {
    // arrange
    const { coachProgramController, readProgramCard } = createController({
      card: {
        status: "program",
        gender: "female",
        coachingEnded: false,
        draft: DRAFT,
      },
    });

    // act
    const card = await coachProgramController.loadCard(coachArgs(), CLIENT_ID);

    // assert
    expect(card).toEqual({
      state: "draft",
      gender: "female",
      draft: { versionNumber: 1, blocks: DRAFT_BLOCKS },
      stillMissing: ["3 sessions without exercises"],
    });
    expect(readProgramCard).toHaveBeenCalledWith({ clientId: CLIENT_ID });
  });

  it("names a single session without exercises in the singular", async () => {
    // arrange
    const { coachProgramController } = createController({
      card: {
        status: "program",
        gender: "female",
        coachingEnded: false,
        draft: {
          ...DRAFT,
          stillMissing: [{ kind: "sessions-without-exercises", count: 1 }],
        },
      },
    });

    // act
    const card = await coachProgramController.loadCard(coachArgs(), CLIENT_ID);

    // assert
    expect(card).toMatchObject({
      stillMissing: ["1 session without exercises"],
    });
  });

  it("summarises her draft without what is still missing once her coaching has ended", async () => {
    // arrange
    const { coachProgramController } = createController({
      card: {
        status: "program",
        gender: "female",
        coachingEnded: true,
        draft: DRAFT,
      },
    });

    // act
    const card = await coachProgramController.loadCard(coachArgs(), CLIENT_ID);

    // assert
    expect(card).toEqual({
      state: "draft-coaching-ended",
      gender: "female",
      draft: { versionNumber: 1, blocks: DRAFT_BLOCKS },
    });
  });

  it("summarises her published plan with its publish time, day 1, blocks and the server's now", async () => {
    // arrange
    const { coachProgramController } = createController({
      card: PUBLISHED_CARD_READING,
    });

    // act
    const card = await coachProgramController.loadCard(coachArgs(), CLIENT_ID);

    // assert
    expect(card).toEqual({
      state: "published",
      gender: "female",
      plan: PUBLISHED_PLAN_VIEW,
      nextVersion: "new-version",
      coachingEnded: false,
    });
  });

  it.each([
    [3, false, "continue-draft"],
    [3, true, "continue-draft"],
    [null, true, "none"],
  ] as const)(
    "offers her published card's next step from a draft numbered %s and coaching ended %s: %s",
    async (draftVersionNumber, coachingEnded, nextVersion) => {
      // arrange
      const { coachProgramController } = createController({
        card: { ...PUBLISHED_CARD_READING, draftVersionNumber, coachingEnded },
      });

      // act
      const card = await coachProgramController.loadCard(
        coachArgs(),
        CLIENT_ID,
      );

      // assert
      expect(card).toMatchObject({
        state: "published",
        nextVersion,
        coachingEnded,
      });
    },
  );

  it("answers not found for a client it does not know", async () => {
    // arrange
    const { coachProgramController } = createController({
      card: { status: "unknown-client" },
    });

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.loadCard(coachArgs(), CLIENT_ID),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
  });

  it("answers not found for an address that holds no client id, without reading", async () => {
    // arrange
    const { coachProgramController, readProgramCard } = createController();

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.loadCard(coachArgs(), "not-a-client"),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
    expect(readProgramCard).not.toHaveBeenCalled();
  });

  it("refuses a client and sends an anonymous visitor to sign in, without reading", async () => {
    // arrange
    const { coachProgramController, readProgramCard } = createController();

    // act
    const refused = await captureThrown(() =>
      coachProgramController.loadCard(
        coachArgs({ session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );
    const sentToSignIn = await captureThrown(() =>
      coachProgramController.loadCard(
        coachArgs({ session: ANONYMOUS_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((refused as Response).status).toBe(403);
    expect((sentToSignIn as Response).status).toBe(302);
    expect(readProgramCard).not.toHaveBeenCalled();
  });
});

describe("CoachProgramController loadProgramPage", () => {
  it("answers who she is and her draft's number before the first publication", async () => {
    // arrange
    const { coachProgramController, readProgramPage } = createController({
      page: {
        status: "draft",
        client: ANA,
        coachingEnded: true,
        versionNumber: 1,
      },
    });

    // act
    const view = await coachProgramController.loadProgramPage(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(view).toEqual({
      state: "draft",
      client: ANA,
      coachingEnded: true,
      versionNumber: 1,
    });
    expect(readProgramPage).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      coachAccountId: COACH.id,
    });
  });

  it("answers her published plan, its content, level, language and the library, with instants as ISO strings", async () => {
    // arrange
    const { coachProgramController, readProgramPage } = createController({
      page: PUBLISHED_PAGE_READING,
    });

    // act
    const view = await coachProgramController.loadProgramPage(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(view).toEqual({
      state: "published",
      client: ANA,
      coachingEnded: true,
      plan: PUBLISHED_PLAN_VIEW,
      reading: {
        content: CONTENT,
        guideTexts: { warmUp: "Mine" },
        level: "intermediate",
        language: "ro",
        libraryExercises: [WALKING],
      },
      versions: [
        {
          number: 1,
          status: "superseded",
          publishedAt: "2026-12-04T12:00:00.000Z",
          changeNote: "",
        },
        {
          number: 2,
          status: "published",
          publishedAt: "2026-12-18T12:00:00.000Z",
          changeNote: "",
        },
        { number: 3, status: "draft", publishedAt: null, changeNote: "" },
      ],
      nextVersion: "continue-draft",
      nutrition: NUTRITION_BY_VERSION,
    });
    expect(readProgramPage).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      coachAccountId: COACH.id,
    });
  });

  it.each([
    [false, "new-version"],
    [true, "none"],
  ] as const)(
    "offers the next step without a draft when her coaching ended is %s: %s",
    async (coachingEnded, nextVersion) => {
      // arrange
      const { coachProgramController } = createController({
        page: {
          ...PUBLISHED_PAGE_READING,
          coachingEnded,
          versions: VERSIONS.slice(0, 2),
          draftVersionNumber: null,
        },
      });

      // act
      const view = await coachProgramController.loadProgramPage(
        coachArgs(),
        CLIENT_ID,
      );

      // assert
      expect(view).toMatchObject({ state: "published", nextVersion });
    },
  );

  it("answers not found for an unknown client", async () => {
    // arrange
    const { coachProgramController } = createController({
      page: { status: "unknown-client" },
    });

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.loadProgramPage(coachArgs(), CLIENT_ID),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
  });

  it("answers who she is and why she has no program for a client without one", async () => {
    // arrange
    const { coachProgramController } = createController({
      page: { status: "no-program", client: ANA, standing: "waiting" },
    });

    // act
    const view = await coachProgramController.loadProgramPage(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(view).toEqual({
      state: "no-program",
      client: ANA,
      standing: "waiting",
    });
  });

  it("answers not found for an address that holds no client id, without reading", async () => {
    // arrange
    const { coachProgramController, readProgramPage } = createController();

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.loadProgramPage(coachArgs(), "not-a-client"),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
    expect(readProgramPage).not.toHaveBeenCalled();
  });

  it("refuses a client and sends an anonymous visitor to sign in, without reading", async () => {
    // arrange
    const { coachProgramController, readProgramPage } = createController();

    // act
    const refused = await captureThrown(() =>
      coachProgramController.loadProgramPage(
        coachArgs({ session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );
    const sentToSignIn = await captureThrown(() =>
      coachProgramController.loadProgramPage(
        coachArgs({ session: ANONYMOUS_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((refused as Response).status).toBe(403);
    expect((sentToSignIn as Response).status).toBe(302);
    expect(readProgramPage).not.toHaveBeenCalled();
  });
});

describe("CoachProgramController loadSetup", () => {
  it("answers the setup with her starting values and every choice the form offers", async () => {
    // arrange
    const { coachProgramController, readProgramSetup } = createController({
      setup: READY_SETUP,
    });

    // act
    const setup = await coachProgramController.loadSetup(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(setup).toEqual({
      state: "ready",
      client: ANA,
      startingValues: SETUP,
      choices: {
        goals: [
          { value: "Build muscle", label: "Muscle gain" },
          {
            value: "A goal without a coach label",
            label: "A goal without a coach label",
          },
        ],
        equipment: [
          { value: "Dumbbells", exclusive: false },
          { value: "Bodyweight only", exclusive: true },
        ],
        levels: [
          { value: "beginner", label: "Beginner" },
          { value: "intermediate", label: "Intermediate" },
          { value: "advanced", label: "Advanced" },
        ],
        trainingDays: [
          { value: 2, label: "2 days", splitShape: "full-body" },
          { value: 3, label: "3 days", splitShape: "full-body" },
          { value: 4, label: "4 days", splitShape: "upper-lower" },
          { value: 5, label: "5+ days", splitShape: "upper-lower" },
        ],
        splitShapes: [
          { value: "full-body", label: "Full Body" },
          { value: "upper-lower", label: "Upper / Lower" },
        ],
        sessionMinutes: [
          { value: 30, label: "30 min" },
          { value: 45, label: "45 min" },
          { value: 60, label: "60 min" },
        ],
        dailySteps: expect.arrayContaining([
          { value: 4000, label: "4,000" },
          { value: 12000, label: "12,000" },
        ]),
        languages: [
          { value: "en", label: "English" },
          { value: "ro", label: "Romanian" },
        ],
      },
    });
    expect(readProgramSetup).toHaveBeenCalledWith({ clientId: CLIENT_ID });
  });

  it("answers the not-ready setup, naming her, before her answers are approved", async () => {
    // arrange
    const { coachProgramController } = createController({
      setup: { status: "not-approved", client: ANA },
    });

    // act
    const setup = await coachProgramController.loadSetup(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(setup).toEqual({ state: "not-ready", client: ANA });
  });

  it.each([
    ["has-program", BUILDER_PAGE],
    ["coaching-ended", CLIENT_PAGE],
  ] as const)(
    "sends the coach on when the setup reads %s",
    async (status, location) => {
      // arrange
      const { coachProgramController } = createController({
        setup: { status },
      });

      // act
      const thrown = await captureThrown(() =>
        coachProgramController.loadSetup(coachArgs(), CLIENT_ID),
      );

      // assert
      expect((thrown as Response).status).toBe(302);
      expect((thrown as Response).headers.get("Location")).toBe(location);
    },
  );

  it("answers not found for a client it does not know", async () => {
    // arrange
    const { coachProgramController } = createController({
      setup: { status: "unknown-client" },
    });

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.loadSetup(coachArgs(), CLIENT_ID),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
  });

  it("refuses a client without reading the setup", async () => {
    // arrange
    const { coachProgramController, readProgramSetup } = createController();

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.loadSetup(
        coachArgs({ session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(403);
    expect(readProgramSetup).not.toHaveBeenCalled();
  });
});

describe("CoachProgramController create", () => {
  it("starts her program for the coach inside one unit of work and sends the coach to its builder", async () => {
    // arrange
    const { coachProgramController, startProgram, unitOfWork } =
      createController({ start: { status: "started" } });

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.create(createArgs(SETUP), CLIENT_ID),
    );

    // assert
    expect((thrown as Response).status).toBe(302);
    expect((thrown as Response).headers.get("Location")).toBe(BUILDER_PAGE);
    expect(unitOfWork).toHaveBeenCalledOnce();
    expect(startProgram).toHaveBeenCalledWith({
      coachAccountId: COACH.id,
      clientId: CLIENT_ID,
      setup: SETUP,
    });
  });

  it("answers the problems at goal and equipment as data", async () => {
    // arrange
    const problems = { goal: "missing", equipment: "exclusive" } as const;
    const { coachProgramController } = createController({
      start: { status: "invalid", problems },
    });

    // act
    const outcome = await coachProgramController.create(
      createArgs(SETUP),
      CLIENT_ID,
    );

    // assert
    expect(outcome).toEqual({ status: "invalid", problems });
  });

  it.each([
    ["has-program", BUILDER_PAGE],
    ["coaching-ended", CLIENT_PAGE],
    ["not-approved", `${CLIENT_PAGE}/program/new`],
  ] as const)(
    "sends the coach on when the start is refused as %s, since trying again cannot work",
    async (status, location) => {
      // arrange
      const { coachProgramController, programStartFailed } = createController({
        start: { status },
      });

      // act
      const thrown = await captureThrown(() =>
        coachProgramController.create(createArgs(SETUP), CLIENT_ID),
      );

      // assert
      expect((thrown as Response).status).toBe(302);
      expect((thrown as Response).headers.get("Location")).toBe(location);
      expect(programStartFailed).not.toHaveBeenCalled();
    },
  );

  it("answers a failed save as data and records one incident when the start throws", async () => {
    // arrange
    const failure = new Error(
      "The client's equipment was not saved: changed-meanwhile.",
    );
    const { coachProgramController, startProgram, programStartFailed } =
      createController();
    startProgram.mockRejectedValue(failure);

    // act
    const outcome = await coachProgramController.create(
      createArgs(SETUP),
      CLIENT_ID,
    );

    // assert
    expect(outcome).toEqual({ status: "failed" });
    expect(programStartFailed).toHaveBeenCalledOnce();
    expect(programStartFailed).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      error: failure,
    });
  });

  it("answers a failed save as data and records one incident when the unit of work cannot commit the start", async () => {
    // arrange
    const failure = new Error("commit failed");
    const { coachProgramController, unitOfWork, programStartFailed } =
      createController();
    unitOfWork.mockImplementation(async (work) => {
      await work();
      throw failure;
    });

    // act
    const outcome = await coachProgramController.create(
      createArgs(SETUP),
      CLIENT_ID,
    );

    // assert
    expect(outcome).toEqual({ status: "failed" });
    expect(programStartFailed).toHaveBeenCalledOnce();
    expect(programStartFailed).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      error: failure,
    });
  });

  it("answers a failed save as data and records one incident when the unit of work cannot begin", async () => {
    // arrange
    const failure = new Error("database unreachable");
    const { coachProgramController, unitOfWork, programStartFailed } =
      createController();
    unitOfWork.mockRejectedValue(failure);

    // act
    const outcome = await coachProgramController.create(
      createArgs(SETUP),
      CLIENT_ID,
    );

    // assert
    expect(outcome).toEqual({ status: "failed" });
    expect(programStartFailed).toHaveBeenCalledOnce();
    expect(programStartFailed).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      error: failure,
    });
  });

  it("answers not found for a client it does not know", async () => {
    // arrange
    const { coachProgramController } = createController({
      start: { status: "unknown-client" },
    });

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.create(createArgs(SETUP), CLIENT_ID),
    );

    // assert
    expect((thrown as Response).status).toBe(404);
  });

  it("answers a bad request for a setup it cannot read, without starting", async () => {
    // arrange
    const { coachProgramController, startProgram } = createController();

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.create(
        createArgs({ ...SETUP, dailySteps: 6500 }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(400);
    expect(startProgram).not.toHaveBeenCalled();
  });

  it("refuses a client without starting", async () => {
    // arrange
    const { coachProgramController, startProgram } = createController();

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.create(
        createArgs(SETUP, { session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(403);
    expect(startProgram).not.toHaveBeenCalled();
  });
});

describe("CoachProgramController loadDraft", () => {
  it("answers her draft with the program's level and language and the marker of the copy read", async () => {
    // arrange
    const { coachProgramController, readProgramDraft } = createController({
      draft: DRAFT_READING,
    });

    // act
    const view = await coachProgramController.loadDraft(coachArgs(), CLIENT_ID);

    // assert
    expect(view).toEqual({
      state: "draft",
      client: ANA,
      coachingEnded: true,
      level: "intermediate",
      language: "ro",
      versionNumber: 1,
      content: CONTENT,
      guideTexts: {},
      changeNote: "",
      updatedAt: "2026-11-21T10:30:00.000Z",
      startingBlockSetup: {
        splitShape: "upper-lower",
        trainingDays: 4,
        sessionMinutes: 45,
        dailySteps: 6000,
        language: "ro",
      },
      libraryExercises: [WALKING],
      nutritionLibrary: NUTRITION_LIBRARY,
      clientAllergens: {
        status: "recorded",
        known: ["sesame"],
        inOwnWords: ["kiwi"],
      },
      foodAllergens: { "food-1": ["sesame"], "food-2": null },
      clientProfile: {
        goal: "Build muscle",
        equipment: ["Dumbbells"],
        trainingPlace: "Home",
        trainingDays: 4,
        sessionMinutes: 45,
        limitations: "Left knee, no deep lunges",
      },
      nutritionFacts: NUTRITION_FACTS,
      ownFormulas: [STRENGTH_CLIENTS],
      cycle: CYCLE,
      libraryEquipment: ["Dumbbells", "Bench"],
      now: "2026-11-22T08:00:00.000Z",
      publishOpensAt: "2026-12-04T08:00:00.000Z",
      dayOne: null,
      publishedPlan: null,
    });
    expect(readProgramDraft).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      coachAccountId: COACH.id,
    });
  });

  it("hands the builder the program's day 1", async () => {
    // arrange
    const firstDraft = createController({ draft: DRAFT_READING });
    const laterDraft = createController({
      draft: { ...DRAFT_READING, dayOne: WORK_START },
    });

    // act
    const firstView = await firstDraft.coachProgramController.loadDraft(
      coachArgs(),
      CLIENT_ID,
    );
    const laterView = await laterDraft.coachProgramController.loadDraft(
      coachArgs(),
      CLIENT_ID,
    );

    // assert
    expect(firstView).toMatchObject({ state: "draft", dayOne: null });
    expect(laterView).toMatchObject({
      state: "draft",
      dayOne: "2026-12-04T08:00:00.000Z",
    });
  });

  it("answers the published plan with instants as ISO strings and its blocks as stored for a draft of version 2", async () => {
    // arrange
    const { coachProgramController } = createController({
      draft: {
        ...DRAFT_READING,
        draft: {
          versionNumber: 2,
          content: CONTENT,
          guideTexts: {},
          changeNote: "",
          updatedAt: SAVED_AT,
        },
        publishedPlan: {
          plan: PUBLISHED_PLAN,
          blocks: [PUBLISHED_BLOCK],
        },
      },
    });

    // act
    const view = await coachProgramController.loadDraft(coachArgs(), CLIENT_ID);

    // assert
    expect(view).toMatchObject({
      state: "draft",
      versionNumber: 2,
      publishedPlan: {
        versionNumber: 1,
        publishedAt: "2026-12-04T12:00:00.000Z",
        dayOne: "2026-12-04T12:00:00.000Z",
        blocks: [PUBLISHED_BLOCK],
      },
    });
  });

  it("answers no client profile while her answers are not approved", async () => {
    // arrange
    const { coachProgramController } = createController({
      draft: { ...DRAFT_READING, coachingFacts: null, libraryEquipment: [] },
    });

    // act
    const view = await coachProgramController.loadDraft(coachArgs(), CLIENT_ID);

    // assert
    expect(view).toMatchObject({
      state: "draft",
      clientProfile: null,
      libraryEquipment: [],
    });
  });

  it("says she has no program yet", async () => {
    // arrange
    const { coachProgramController } = createController({
      draft: { status: "no-program", client: ANA },
    });

    // act
    const view = await coachProgramController.loadDraft(coachArgs(), CLIENT_ID);

    // assert
    expect(view).toEqual({ state: "no-program", client: ANA });
  });

  it("sends the coach to the program page when her program holds no draft, because version 1 is published", async () => {
    // arrange
    const { coachProgramController } = createController({
      draft: { status: "no-draft" },
    });

    // act
    const thrown = await captureThrown(() =>
      coachProgramController.loadDraft(coachArgs(), CLIENT_ID),
    );

    // assert
    expect((thrown as Response).status).toBe(302);
    expect((thrown as Response).headers.get("Location")).toBe(PROGRAM_PAGE);
  });

  it("answers not found for a client it does not know and for an id that is not one", async () => {
    // arrange
    const { coachProgramController } = createController({
      draft: { status: "unknown-client" },
    });

    // act
    const unknown = await captureThrown(() =>
      coachProgramController.loadDraft(coachArgs(), CLIENT_ID),
    );
    const malformed = await captureThrown(() =>
      coachProgramController.loadDraft(coachArgs(), "not-a-client-id"),
    );

    // assert
    expect((unknown as Response).status).toBe(404);
    expect((malformed as Response).status).toBe(404);
  });

  it("refuses a signed-in client and sends a signed-out visitor to sign in, reading nothing", async () => {
    // arrange
    const { coachProgramController, readProgramDraft } = createController();

    // act
    const client = await captureThrown(() =>
      coachProgramController.loadDraft(
        coachArgs({ session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );
    const visitor = await captureThrown(() =>
      coachProgramController.loadDraft(
        coachArgs({ session: ANONYMOUS_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((client as Response).status).toBe(403);
    expect((visitor as Response).status).toBe(302);
    expect((visitor as Response).headers.get("Location")).toContain(
      "accounts.evoa.fit/sign-in",
    );
    expect(readProgramDraft).not.toHaveBeenCalled();
  });
});

describe("CoachProgramController saveDraft", () => {
  it("saves the whole draft with its level and language for the signed-in coach inside one unit of work and answers the new marker", async () => {
    // arrange
    const { coachProgramController, saveProgramDraft, unitOfWork } =
      createController({
        save: { status: "saved", updatedAt: NEWER_SAVED_AT, versionNumber: 2 },
      });

    // act
    const response = await coachProgramController.saveDraft(
      saveArgs(SAVE_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "saved",
      updatedAt: "2026-11-21T10:31:00.000Z",
    });
    expect(unitOfWork).toHaveBeenCalledOnce();
    expect(saveProgramDraft).toHaveBeenCalledWith({
      coachAccountId: COACH.id,
      clientId: CLIENT_ID,
      content: CONTENT,
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
      level: "advanced",
      language: "en",
      expectedUpdatedAt: SAVED_AT,
    });
  });

  it.each([
    ["changed-elsewhere", 409],
    ["not-a-draft", 409],
    ["level-and-language-fixed", 409],
    ["no-program", 404],
  ] as const)(
    "answers a save refused as %s so the builder can tell it apart",
    async (status, httpStatus) => {
      // arrange
      const { coachProgramController } = createController({
        save: { status },
      });

      // act
      const response = await coachProgramController.saveDraft(
        saveArgs(SAVE_REQUEST),
        CLIENT_ID,
      );

      // assert
      expect(response.status).toBe(httpStatus);
      expect(await response.json()).toEqual({ error: status });
    },
  );

  it("answers a bad request for a draft that is not well formed", async () => {
    // arrange
    const { coachProgramController } = createController({
      save: { status: "not-well-formed" },
    });

    // act
    const response = await coachProgramController.saveDraft(
      saveArgs(SAVE_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(400);
  });

  it("answers a bad request for a draft it cannot read, without saving", async () => {
    // arrange
    const { coachProgramController, saveProgramDraft } = createController();

    // act
    const response = await coachProgramController.saveDraft(
      saveArgs({ ...SAVE_REQUEST, level: "expert" }),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(400);
    expect(saveProgramDraft).not.toHaveBeenCalled();
  });

  it("answers not found for a client it does not know and for an id that is not one", async () => {
    // arrange
    const { coachProgramController, saveProgramDraft } = createController({
      save: { status: "unknown-client" },
    });

    // act
    const unknown = await coachProgramController.saveDraft(
      saveArgs(SAVE_REQUEST),
      CLIENT_ID,
    );
    const malformed = await captureThrown(() =>
      coachProgramController.saveDraft(
        saveArgs(SAVE_REQUEST),
        "not-a-client-id",
      ),
    );

    // assert
    expect(unknown.status).toBe(404);
    expect((malformed as Response).status).toBe(404);
    expect(saveProgramDraft).toHaveBeenCalledOnce();
  });

  it("refuses a signed-in client and sends a signed-out visitor to sign in, saving nothing", async () => {
    // arrange
    const { coachProgramController, saveProgramDraft } = createController();

    // act
    const client = await captureThrown(() =>
      coachProgramController.saveDraft(
        saveArgs(SAVE_REQUEST, { session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );
    const visitor = await captureThrown(() =>
      coachProgramController.saveDraft(
        saveArgs(SAVE_REQUEST, { session: ANONYMOUS_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((client as Response).status).toBe(403);
    expect((visitor as Response).status).toBe(302);
    expect(saveProgramDraft).not.toHaveBeenCalled();
  });
});

describe("CoachProgramController saveDraft's record", () => {
  it("records one save by her id and the version saved, once the unit of work has resolved", async () => {
    // arrange
    const { coachProgramController, unitOfWork, draftSaved, draftSaveRefused } =
      createController();
    const recordedBeforeCommit: number[] = [];
    unitOfWork.mockImplementation(async (work) => {
      const result = await work();
      recordedBeforeCommit.push(draftSaved.mock.calls.length);

      return result;
    });

    // act
    await coachProgramController.saveDraft(saveArgs(SAVE_REQUEST), CLIENT_ID);

    // assert
    expect(recordedBeforeCommit).toEqual([0]);
    expect(draftSaved.mock.calls).toEqual([
      [{ clientId: CLIENT_ID, versionNumber: 2 }],
    ]);
    expect(draftSaveRefused).not.toHaveBeenCalled();
  });

  it.each([
    "changed-elsewhere",
    "not-a-draft",
    "level-and-language-fixed",
    "not-well-formed",
    "no-program",
    "unknown-client",
  ] as const)(
    "records one refusal for a save refused as %s",
    async (status) => {
      // arrange
      const { coachProgramController, draftSaved, draftSaveRefused } =
        createController({ save: { status } });

      // act
      await coachProgramController.saveDraft(saveArgs(SAVE_REQUEST), CLIENT_ID);

      // assert
      expect(draftSaveRefused.mock.calls).toEqual([
        [{ clientId: CLIENT_ID, reason: status }],
      ]);
      expect(draftSaved).not.toHaveBeenCalled();
    },
  );

  it("records one refusal for a draft it cannot read", async () => {
    // arrange
    const { coachProgramController, draftSaved, draftSaveRefused } =
      createController();

    // act
    await coachProgramController.saveDraft(
      saveArgs({ ...SAVE_REQUEST, level: "expert" }),
      CLIENT_ID,
    );

    // assert
    expect(draftSaveRefused.mock.calls).toEqual([
      [{ clientId: CLIENT_ID, reason: "unreadable" }],
    ]);
    expect(draftSaved).not.toHaveBeenCalled();
  });

  it("records nothing when the unit of work rejects", async () => {
    // arrange
    const { coachProgramController, unitOfWork, draftSaved, draftSaveRefused } =
      createController();
    const failure = new Error("commit refused");
    unitOfWork.mockRejectedValue(failure);

    // act
    const saving = coachProgramController.saveDraft(
      saveArgs(SAVE_REQUEST),
      CLIENT_ID,
    );

    // assert
    await expect(saving).rejects.toBe(failure);
    expect(draftSaved).not.toHaveBeenCalled();
    expect(draftSaveRefused).not.toHaveBeenCalled();
  });

  it("records nothing for an address that holds no client id", async () => {
    // arrange
    const { coachProgramController, draftSaved, draftSaveRefused } =
      createController();

    // act
    await captureThrown(() =>
      coachProgramController.saveDraft(
        saveArgs(SAVE_REQUEST),
        "not-a-client-id",
      ),
    );

    // assert
    expect(draftSaved).not.toHaveBeenCalled();
    expect(draftSaveRefused).not.toHaveBeenCalled();
  });
});

const PUBLISHED: PublishProgramResult = {
  status: "published",
  publication: {
    programId: "program-1",
    versionNumber: 2,
    publishedAt: new Date("2026-12-04T12:00:00.000Z"),
  },
  draft: { level: "intermediate", content: CONTENT },
};

const VERSION_ONE_PUBLISHED: PublishProgramResult = {
  ...PUBLISHED,
  publication: { ...PUBLISHED.publication, versionNumber: 1 },
};

describe("CoachProgramController publish", () => {
  it("publishes her draft for the signed-in coach inside one unit of work and answers the program page to open", async () => {
    // arrange
    const {
      coachProgramController,
      publishProgram,
      unitOfWork,
      announceProgramPublication,
    } = createController();

    // act
    const response = await coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "published",
      redirectTo: `${CLIENT_PAGE}/program`,
    });
    expect(unitOfWork).toHaveBeenCalledOnce();
    expect(publishProgram).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      coachAccountId: COACH.id,
      expectedUpdatedAt: SAVED_AT,
      timeZone: "Europe/Bucharest",
    });
    expect(announceProgramPublication).toHaveBeenCalledOnce();
    expect(announceProgramPublication).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      programId: "program-1",
      versionNumber: 2,
      publishedAt: new Date("2026-12-04T12:00:00.000Z"),
    });
  });

  it("reports the publication once, with the draft it published, only after the unit of work has resolved", async () => {
    // arrange
    const { coachProgramController, unitOfWork, reportProgramPublication } =
      createController();
    unitOfWork.mockImplementation(async (work) => {
      const result = await work();

      expect(reportProgramPublication).not.toHaveBeenCalled();

      return result;
    });

    // act
    await coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(reportProgramPublication).toHaveBeenCalledOnce();
    expect(reportProgramPublication).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      coachAccountId: COACH.id,
      versionNumber: 2,
      level: "intermediate",
      content: CONTENT,
    });
  });

  it("reports nothing when the publication could not be committed", async () => {
    // arrange
    const failure = new Error("commit failed");
    const { coachProgramController, unitOfWork, reportProgramPublication } =
      createController();
    unitOfWork.mockImplementation(async (work) => {
      await work();

      throw failure;
    });

    // act
    const publishing = coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );

    // assert
    await expect(publishing).rejects.toBe(failure);
    expect(reportProgramPublication).not.toHaveBeenCalled();
  });

  it("announces only once the unit of work has resolved with the publication", async () => {
    // arrange
    const { coachProgramController, unitOfWork, announceProgramPublication } =
      createController();
    unitOfWork.mockImplementation(async (work) => {
      const result = await work();

      expect(announceProgramPublication).not.toHaveBeenCalled();

      return result;
    });

    // act
    await coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(announceProgramPublication).toHaveBeenCalledOnce();
  });

  it.each<PublishProgramResult>([
    {
      status: "refused",
      refusals: [{ code: "coaching-ended" }],
      now: REFUSED_AT,
    },
    { status: "not-a-draft" },
    { status: "no-program" },
    { status: "changed-elsewhere" },
    { status: "unknown-client" },
    { status: "invalid-time-zone" },
  ])(
    "reports and announces nothing for a publish answered $status",
    async (publish) => {
      // arrange
      const {
        coachProgramController,
        reportProgramPublication,
        announceProgramPublication,
      } = createController({ publish });

      // act
      await coachProgramController.publish(
        publishArgs(PUBLISH_REQUEST),
        CLIENT_ID,
      );

      // assert
      expect(reportProgramPublication).not.toHaveBeenCalled();
      expect(announceProgramPublication).not.toHaveBeenCalled();
    },
  );

  it("settles her renewal once, after the unit of work has resolved with version 1 published and before the announcement, and answers as before", async () => {
    // arrange
    const order: string[] = [];
    const {
      coachProgramController,
      unitOfWork,
      settlePaidCoaching,
      announceProgramPublication,
    } = createController({ publish: VERSION_ONE_PUBLISHED });
    unitOfWork.mockImplementation(async (work) => {
      const result = await work();
      order.push("committed");

      return result;
    });
    settlePaidCoaching.mockImplementation(async () => {
      order.push("settled");
    });
    announceProgramPublication.mockImplementation(async () => {
      order.push("announced");
    });

    // act
    const response = await coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(settlePaidCoaching).toHaveBeenCalledOnce();
    expect(settlePaidCoaching).toHaveBeenCalledWith(CLIENT_ID);
    expect(order).toEqual(["committed", "settled", "announced"]);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "published",
      redirectTo: `${CLIENT_PAGE}/program`,
    });
  });

  it("settles nothing for a later version published, which did not start her paid period", async () => {
    // arrange
    const { coachProgramController, settlePaidCoaching } = createController({
      publish: PUBLISHED,
    });

    // act
    const response = await coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(settlePaidCoaching).not.toHaveBeenCalled();
  });

  it.each([
    {
      status: "refused",
      refusals: [{ code: "coaching-ended" }],
      now: REFUSED_AT,
    },
    { status: "not-a-draft" },
    { status: "no-program" },
    { status: "changed-elsewhere" },
    { status: "unknown-client" },
    { status: "invalid-time-zone" },
  ] as const)(
    "settles nothing for a publish answered $status",
    async (publish) => {
      // arrange
      const { coachProgramController, settlePaidCoaching } = createController({
        publish: publish as PublishProgramResult,
      });

      // act
      await coachProgramController.publish(
        publishArgs(PUBLISH_REQUEST),
        CLIENT_ID,
      );

      // assert
      expect(settlePaidCoaching).not.toHaveBeenCalled();
    },
  );

  it("answers a refused publish with every refusal, naming the block, its place or when publishing opens, and the server's now", async () => {
    // arrange
    const { coachProgramController } = createController({
      publish: {
        status: "refused",
        refusals: [
          {
            code: "started-block-missing",
            originId: "block-2",
            place: 2,
            type: "hypertrophy",
          },
          { code: "starts-with-deload", blockId: "block-1" },
          { code: "start-date-not-reached", opensAt: WORK_START },
          { code: "coaching-ended" },
        ],
        now: REFUSED_AT,
      },
    });

    // act
    const response = await coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "refused",
      refusals: [
        {
          code: "started-block-missing",
          originId: "block-2",
          place: 2,
          type: "hypertrophy",
        },
        { code: "starts-with-deload", blockId: "block-1" },
        { code: "start-date-not-reached", opensAt: "2026-12-04T08:00:00.000Z" },
        { code: "coaching-ended" },
      ],
      now: "2027-01-04T12:00:00.000Z",
    });
  });

  it.each([
    ["changed-elsewhere", 409],
    ["not-a-draft", 409],
    ["no-program", 404],
  ] as const)(
    "answers a publish refused as %s so the builder can tell it apart",
    async (status, httpStatus) => {
      // arrange
      const { coachProgramController } = createController({
        publish: { status },
      });

      // act
      const response = await coachProgramController.publish(
        publishArgs(PUBLISH_REQUEST),
        CLIENT_ID,
      );

      // assert
      expect(response.status).toBe(httpStatus);
      expect(await response.json()).toEqual({ error: status });
    },
  );

  it("answers a bad request for a time zone the runtime does not know", async () => {
    // arrange
    const { coachProgramController } = createController({
      publish: { status: "invalid-time-zone" },
    });

    // act
    const response = await coachProgramController.publish(
      publishArgs({ ...PUBLISH_REQUEST, timeZone: "Nowhere/Zone" }),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(400);
  });

  it("answers a bad request for a request it cannot read, without publishing", async () => {
    // arrange
    const { coachProgramController, publishProgram } = createController();

    // act
    const response = await coachProgramController.publish(
      publishArgs({ updatedAt: SAVED_AT.toISOString() }),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(400);
    expect(publishProgram).not.toHaveBeenCalled();
  });

  it("answers not found for a client it does not know and for an id that is not one", async () => {
    // arrange
    const { coachProgramController, publishProgram } = createController({
      publish: { status: "unknown-client" },
    });

    // act
    const unknown = await coachProgramController.publish(
      publishArgs(PUBLISH_REQUEST),
      CLIENT_ID,
    );
    const malformed = await captureThrown(() =>
      coachProgramController.publish(
        publishArgs(PUBLISH_REQUEST),
        "not-a-client-id",
      ),
    );

    // assert
    expect(unknown.status).toBe(404);
    expect((malformed as Response).status).toBe(404);
    expect(publishProgram).toHaveBeenCalledOnce();
  });

  it("refuses a signed-in client and sends a signed-out visitor to sign in, publishing nothing", async () => {
    // arrange
    const { coachProgramController, publishProgram } = createController();

    // act
    const client = await captureThrown(() =>
      coachProgramController.publish(
        publishArgs(PUBLISH_REQUEST, { session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );
    const visitor = await captureThrown(() =>
      coachProgramController.publish(
        publishArgs(PUBLISH_REQUEST, { session: ANONYMOUS_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((client as Response).status).toBe(403);
    expect((visitor as Response).status).toBe(302);
    expect(publishProgram).not.toHaveBeenCalled();
  });
});

describe("CoachProgramController discard", () => {
  it("discards her draft for the signed-in coach inside one unit of work and answers her page to open", async () => {
    // arrange
    const { coachProgramController, discardProgramDraft, unitOfWork } =
      createController({
        discard: { status: "discarded", left: "nothing" },
      });

    // act
    const response = await coachProgramController.discard(
      discardArgs(),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "discarded",
      redirectTo: CLIENT_PAGE,
    });
    expect(unitOfWork).toHaveBeenCalledOnce();
    expect(discardProgramDraft).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      coachAccountId: COACH.id,
    });
  });

  it("answers her program page to open when her published program is left", async () => {
    // arrange
    const { coachProgramController } = createController({
      discard: { status: "discarded", left: "published-program" },
    });

    // act
    const response = await coachProgramController.discard(
      discardArgs(),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "discarded",
      redirectTo: PROGRAM_PAGE,
    });
  });

  it.each([
    ["not-a-draft", 409],
    ["no-program", 404],
  ] as const)("answers a discard refused as %s", async (status, httpStatus) => {
    // arrange
    const { coachProgramController } = createController({
      discard: { status },
    });

    // act
    const response = await coachProgramController.discard(
      discardArgs(),
      CLIENT_ID,
    );

    // assert
    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: status });
  });

  it("answers not found for a client it does not know and for an id that is not one", async () => {
    // arrange
    const { coachProgramController, discardProgramDraft } = createController({
      discard: { status: "unknown-client" },
    });

    // act
    const unknown = await coachProgramController.discard(
      discardArgs(),
      CLIENT_ID,
    );
    const malformed = await captureThrown(() =>
      coachProgramController.discard(discardArgs(), "not-a-client-id"),
    );

    // assert
    expect(unknown.status).toBe(404);
    expect((malformed as Response).status).toBe(404);
    expect(discardProgramDraft).toHaveBeenCalledOnce();
  });

  it("refuses a signed-in client and sends a signed-out visitor to sign in, discarding nothing", async () => {
    // arrange
    const { coachProgramController, discardProgramDraft } = createController();

    // act
    const client = await captureThrown(() =>
      coachProgramController.discard(
        discardArgs({ session: CLIENT_SESSION }),
        CLIENT_ID,
      ),
    );
    const visitor = await captureThrown(() =>
      coachProgramController.discard(
        discardArgs({ session: ANONYMOUS_SESSION }),
        CLIENT_ID,
      ),
    );

    // assert
    expect((client as Response).status).toBe(403);
    expect((visitor as Response).status).toBe(302);
    expect(discardProgramDraft).not.toHaveBeenCalled();
  });
});

function createController(
  options: {
    card?: ProgramCardReading;
    page?: ProgramPageReading;
    setup?: ProgramSetupReading;
    start?: StartProgramResult;
    draft?: ProgramDraftReading;
    save?: SaveProgramDraftResult;
    publish?: PublishProgramResult;
    discard?: DiscardProgramDraftResult;
  } = {},
) {
  const readProgramCard = vi
    .fn()
    .mockResolvedValue(options.card ?? { status: "unknown-client" });
  const readProgramPage = vi
    .fn()
    .mockResolvedValue(options.page ?? { status: "unknown-client" });
  const readProgramSetup = vi
    .fn()
    .mockResolvedValue(options.setup ?? { status: "unknown-client" });
  const startProgram = vi
    .fn()
    .mockResolvedValue(options.start ?? { status: "started" });
  const readProgramDraft = vi
    .fn()
    .mockResolvedValue(options.draft ?? { status: "unknown-client" });
  const saveProgramDraft = vi.fn().mockResolvedValue(
    options.save ?? {
      status: "saved",
      updatedAt: NEWER_SAVED_AT,
      versionNumber: 2,
    },
  );
  const publishProgram = vi
    .fn()
    .mockResolvedValue(options.publish ?? PUBLISHED);
  const discardProgramDraft = vi
    .fn()
    .mockResolvedValue(
      options.discard ?? { status: "discarded", left: "nothing" },
    );
  const unitOfWork = vi.fn((work: () => Promise<unknown>) => work());
  const programStartFailed = vi.fn();
  const draftSaved = vi.fn();
  const draftSaveRefused = vi.fn();
  const reportProgramPublication = vi.fn().mockResolvedValue(undefined);
  const settlePaidCoaching = vi.fn().mockResolvedValue(undefined);
  const announceProgramPublication = vi.fn().mockResolvedValue(undefined);
  const coachProgramController = new CoachProgramController({
    readProgramCardUseCase: {
      execute: readProgramCard,
    } as unknown as ReadProgramCardUseCase,
    readProgramPageUseCase: {
      execute: readProgramPage,
    } as unknown as ReadProgramPageUseCase,
    readProgramDocumentUseCase: {
      execute: vi.fn(),
    } as unknown as ReadProgramDocumentUseCase,
    readProgramSetupUseCase: {
      execute: readProgramSetup,
    } as unknown as ReadProgramSetupUseCase,
    startProgramUseCase: {
      execute: startProgram,
    } as unknown as StartProgramUseCase,
    readProgramDraftUseCase: {
      execute: readProgramDraft,
    } as unknown as ReadProgramDraftUseCase,
    saveProgramDraftUseCase: {
      execute: saveProgramDraft,
    } as unknown as SaveProgramDraftUseCase,
    publishProgramUseCase: {
      execute: publishProgram,
    } as unknown as PublishProgramUseCase,
    reportProgramPublicationUseCase: {
      execute: reportProgramPublication,
    } as unknown as ReportProgramPublicationUseCase,
    discardProgramDraftUseCase: {
      execute: discardProgramDraft,
    } as unknown as DiscardProgramDraftUseCase,
    startNextVersionUseCase: {
      execute: vi.fn(),
    } as unknown as StartNextVersionUseCase,
    settlePaidCoachingUseCase: {
      execute: settlePaidCoaching,
    } as unknown as SettlePaidCoachingUseCase,
    announceProgramPublicationUseCase: {
      execute: announceProgramPublication,
    } as unknown as AnnounceProgramPublicationUseCase,
    unitOfWork: unitOfWork as UnitOfWork,
    programIncidentsPort: {
      programStartFailed,
      paidCoachingNotSettled: vi.fn(),
      programPublicationEmailFailed: vi.fn(),
      programPublicationBellFailed: vi.fn(),
      programPublished: vi.fn(),
      publicationWarningsNotCounted: vi.fn(),
      draftSaved,
      draftSaveRefused,
      recipeSwapped: vi.fn(),
      recipeSwapUndone: vi.fn(),
      ownFormulaSaved: vi.fn(),
      ownFormulaDeleted: vi.fn(),
      ownFormulaCreationFailed: vi.fn(),
      ownFormulaEditFailed: vi.fn(),
      ownFormulaDeletionFailed: vi.fn(),
    },
    publicAppUrl: "https://evoa.example",
    appBasePath: "/",
  });

  return {
    coachProgramController,
    readProgramCard,
    readProgramPage,
    readProgramSetup,
    startProgram,
    readProgramDraft,
    saveProgramDraft,
    publishProgram,
    discardProgramDraft,
    reportProgramPublication,
    settlePaidCoaching,
    unitOfWork,
    programStartFailed,
    draftSaved,
    draftSaveRefused,
    announceProgramPublication,
  };
}

function coachArgs(options: { session?: ResolvedSession } = {}) {
  return createRequestArgs({
    ...sessionAccess(options.session),
    request: new Request(`https://evoa.fit${CLIENT_PAGE}`),
  });
}

function createArgs(
  body: unknown,
  options: { session?: ResolvedSession } = {},
) {
  return createRequestArgs({
    ...sessionAccess(options.session),
    request: new Request(`https://evoa.fit${CLIENT_PAGE}/program/new`, {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    }),
  });
}

function saveArgs(body: unknown, options: { session?: ResolvedSession } = {}) {
  return createRequestArgs({
    ...sessionAccess(options.session),
    request: new Request(
      `https://evoa.fit/api/coach/clients/${CLIENT_ID}/program/draft`,
      {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
        method: "PUT",
      },
    ),
  });
}

function publishArgs(
  body: unknown,
  options: { session?: ResolvedSession } = {},
) {
  return createRequestArgs({
    ...sessionAccess(options.session),
    request: new Request(
      `https://evoa.fit/api/coach/clients/${CLIENT_ID}/program/publication`,
      {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      },
    ),
  });
}

function discardArgs(options: { session?: ResolvedSession } = {}) {
  return createRequestArgs({
    ...sessionAccess(options.session),
    request: new Request(
      `https://evoa.fit/api/coach/clients/${CLIENT_ID}/program/draft/discard`,
      { method: "POST" },
    ),
  });
}

function sessionAccess(session?: ResolvedSession) {
  return {
    portal: {
      appBasePath: "/",
      publicAppUrl: "https://evoa.fit",
      signInUrl: "https://accounts.evoa.fit/sign-in",
    },
    session: session ?? { account: COACH, kind: "authenticated" },
  };
}

async function captureThrown(thunk: () => unknown): Promise<unknown> {
  try {
    await thunk();
    return undefined;
  } catch (thrown) {
    return thrown;
  }
}
