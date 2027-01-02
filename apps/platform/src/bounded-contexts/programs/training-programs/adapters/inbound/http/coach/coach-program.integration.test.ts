import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { randomUUID } from "node:crypto";

import {
  MealFilling,
  type MealPlan,
} from "~/bounded-contexts/programs/training-programs/domain/program/meal-filling";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  ClientOnboardingJourney,
  REGULAR_LAST_PERIOD_START,
  regularSubmission,
  submissionReportingAllergies,
  type OnboardingSubmission,
} from "~integration-test-config/client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "~integration-test-config/exercise-library-journey";
import { FoodLibraryJourney } from "~integration-test-config/food-library-journey";
import { MeasurementsJourney } from "~integration-test-config/measurements-journey";
import { pageDataIn } from "~integration-test-config/page-data";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  OTHER_COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
import { RecipeLibraryJourney } from "~integration-test-config/recipe-library-journey";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import { SubscriptionsJourney } from "~integration-test-config/subscriptions-journey";
import {
  BANANA,
  BUILDER_PAGE_ROUTE,
  coachClientPage,
  DAILY_TARGETS,
  exerciseRow,
  lutealExtraOf,
  MEAL_PLAN,
  mealPlanFilledWith,
  NO_TEXTS,
  OATS,
  ownFormulaTargets,
  placedFoodOf,
  placedRecipeOf,
  planWithSession,
  porridgeOf,
  programBuilderPage,
  programSetupPage,
  SIGNED_OUT,
  TrainingProgramsJourney,
  type DraftRow,
  type ProgramSetupRequest,
  type StoredBlock,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const foods = new FoodLibraryJourney(rig);
const recipes = new RecipeLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const measurements = new MeasurementsJourney(rig);

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_programs_client",
  subjectId: "user_programs_client",
};

const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";
const UNSAVED_FORMULA_ID = "7e6d5c4b-3a29-4180-9f8e-7d6c5b4a3928";
const UNKNOWN_EXERCISE_ID = "5c1e9a3d-7b2f-4e8a-a6d4-3f0b9c2e8d71";

const ANA_DATE_OF_BIRTH = "1994-03-14";
const DAY_AFTER_ONBOARDING = new Date("2026-10-22T08:00:00.000Z");
const AFTER_MIDNIGHT_IN_HER_ZONE = new Date("2026-10-22T23:30:00.000Z");

const PAID_THROUGH = new Date("2027-01-21T08:00:00.000Z");

const AFTER_THE_PAID_PERIOD = new Date("2027-01-22T08:00:00.000Z");

const NOT_CREATED_MESSAGE =
  "The program wasn’t created. Your choices are still here, so try again.";

const PREFILLED_BEGINNER_SETUP: ProgramSetupRequest = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Full gym", "Dumbbells"],
};

type WeekEntry =
  | { kind: "session"; sessionId: string }
  | { kind: "cardio"; cardioId: string }
  | { kind: "rest" };

const EMPTY_WEEK: Record<string, WeekEntry> = {
  mon: { kind: "rest" },
  tue: { kind: "rest" },
  wed: { kind: "rest" },
  thu: { kind: "rest" },
  fri: { kind: "rest" },
  sat: { kind: "rest" },
  sun: { kind: "rest" },
};

function emptySession(id: string, name: string) {
  return {
    id,
    originId: id,
    name,
    warmUp: { items: [] },
    coolDown: { enabled: false, items: [] },
    rows: [],
  };
}

function block(id: string, type: string, weeks: number) {
  const calendar: Record<string, WeekEntry> = {
    ...EMPTY_WEEK,
    tue: { kind: "session", sessionId: `${id}-a` },
    fri: { kind: "session", sessionId: `${id}-b` },
    sun: { kind: "cardio", cardioId: `${id}-walk` },
  };

  return {
    id,
    originId: id,
    type,
    weeks,
    trainingDays: 2,
    calibrationWeek: false,
    introText: "",
    clientNote: "",
    split: { shape: "full-body", name: "", text: "" },
    targetMinutes: 45,
    calendar,
    sessions: [
      emptySession(`${id}-a`, "Full Body A"),
      emptySession(`${id}-b`, "Full Body B"),
    ],
    cardioSessions: [
      {
        id: `${id}-walk`,
        originId: `${id}-walk`,
        name: "Cardio",
        segments: [],
      },
    ],
    dailySteps: 8000,
    missedDayNote: "",
  };
}

function reshapedPlan(...blocks: ReturnType<typeof block>[]) {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

const RESHAPED_PLAN = reshapedPlan(
  block("block-1", "foundation", 3),
  block("block-2", "strength", 5),
);

function roundsSegment(exerciseId: string) {
  return {
    id: "block-1-intervals",
    kind: "rounds",
    items: [
      { id: "item-1", exerciseId, workSeconds: 30 },
      { id: "item-2", exerciseId, reps: 12 },
    ],
    easySeconds: 90,
    restBetweenRoundsSeconds: 0,
    rounds: 8,
    intensity: "hard",
  };
}

function planWithCardioSegments(segments: unknown[]) {
  const first = block("block-1", "foundation", 3);

  return reshapedPlan({
    ...first,
    cardioSessions: [{ ...first.cardioSessions[0], segments }],
  } as ReturnType<typeof block>);
}

const STRUCTURED_EXPERIENCE =
  "I train consistently and follow a structured program";

const LUTEAL_180 = {
  calorieChanges: { menstrual: 0, follicular: 0, ovulatory: 0, luteal: 180 },
};

const INCLINE_WALK: ExerciseFields = {
  name: "Incline walk",
  type: "cardio",
  unit: "time",
  perSide: false,
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: ["Treadmill"],
  difficulty: "Beginner",
  pattern: null,
  role: null,
  tags: [],
  cues: "",
};

const BACK_SQUAT: ExerciseFields = {
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  primaryMuscles: ["Quadriceps", "Glutes"],
  secondaryMuscles: ["Core"],
  equipment: ["Barbell", "Squat rack"],
  difficulty: "Intermediate",
  pattern: "squat",
  role: "main-compound",
  tags: ["Strength"],
  cues: "",
};

const GOBLET_SQUAT: ExerciseFields = {
  ...BACK_SQUAT,
  name: "Goblet squat",
  equipment: ["Dumbbells"],
  difficulty: "Beginner",
};

const SPLIT_SQUAT: ExerciseFields = {
  ...BACK_SQUAT,
  name: "Bulgarian split squat",
  perSide: true,
  equipment: ["Dumbbells", "Bench"],
  pattern: "lunge",
  role: "secondary-compound",
};

const DUMBBELL_ROW: ExerciseFields = {
  ...BACK_SQUAT,
  name: "One-arm dumbbell row",
  perSide: true,
  primaryMuscles: ["Lats", "Upper back"],
  secondaryMuscles: ["Biceps"],
  equipment: ["Dumbbells", "Bench"],
  pattern: "horizontal-pull",
  role: "secondary-compound",
};

const HIP_CIRCLES: ExerciseFields = {
  ...INCLINE_WALK,
  name: "Hip circles",
  type: "mobility",
  unit: "time",
  primaryMuscles: ["Hip flexors"],
  equipment: [],
};

const PIGEON_STRETCH: ExerciseFields = {
  ...INCLINE_WALK,
  name: "Pigeon stretch",
  type: "stretching",
  unit: "time",
  primaryMuscles: ["Glutes"],
  equipment: ["Mat"],
};

describe("a client's training program, from her profile", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  describe("creating her program", () => {
    it("creates her program from the prefilled setup, with version 1 a draft of the beginner plan, and opens it in the builder", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.create(
        COACH_SESSION,
        clientId,
        PREFILLED_BEGINNER_SETUP,
      );

      // assert
      const versions = await programs.versionRowsOf(clientId);
      const blocks = versions[0]?.content.plan.blocks ?? [];

      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(
        programBuilderPage(clientId),
      );
      expect(await programs.programRowsOf(clientId)).toEqual([
        expect.objectContaining({
          goal: "Lose fat",
          level: "beginner",
          language: "en",
        }),
      ]);
      expect(
        versions.map(({ number, status }) => ({ number, status })),
      ).toEqual([{ number: 1, status: "draft" }]);
      expect(blocks.map(({ type, weeks }) => ({ type, weeks }))).toEqual([
        { type: "foundation", weeks: 4 },
        { type: "hypertrophy", weeks: 6 },
        { type: "deload", weeks: 1 },
      ]);
      expect(blocks.map(setupCarriedBy)).toEqual(
        blocks.map(() => ({
          splitShape: "full-body",
          trainingDays: 3,
          sessionMinutes: 60,
          dailySteps: 6000,
        })),
      );
      expect(blocks.map(sessionNamesOf)).toEqual(
        blocks.map(() => ["Full Body A", "Full Body B", "Full Body C"]),
      );
      expect(blocks.flatMap(exerciseRowsOf)).toEqual([]);
    });

    it("builds the intermediate plan for an intermediate client, every block carrying the setup's split, training days, session length and daily steps", async () => {
      // arrange
      const clientId = await programs.approvedClient(
        ANA_CLIENT,
        submissionAnswering({
          experienceLevel: STRUCTURED_EXPERIENCE,
          trainingDaysPerWeek: "4 days",
          minutesPerSession: "30–45 minutes",
        }),
      );

      // act
      const response = await programs.create(COACH_SESSION, clientId, {
        ...PREFILLED_BEGINNER_SETUP,
        goal: "Build muscle",
        level: "intermediate",
        trainingDays: 4,
        sessionMinutes: 45,
        splitShape: "upper-lower",
        dailySteps: 8000,
        language: "ro",
      });

      // assert
      const [version] = await programs.versionRowsOf(clientId);
      const blocks = version?.content.plan.blocks ?? [];

      expect(response.status).toBe(302);
      expect(await programs.programRowsOf(clientId)).toEqual([
        expect.objectContaining({
          goal: "Build muscle",
          level: "intermediate",
          language: "ro",
        }),
      ]);
      expect(
        blocks.map(({ type, weeks, calibrationWeek }) => ({
          type,
          weeks,
          calibrationWeek,
        })),
      ).toEqual([
        { type: "hypertrophy", weeks: 6, calibrationWeek: true },
        { type: "deload", weeks: 1, calibrationWeek: false },
        { type: "hypertrophy", weeks: 6, calibrationWeek: false },
      ]);
      expect(blocks.map(setupCarriedBy)).toEqual(
        blocks.map(() => ({
          splitShape: "upper-lower",
          trainingDays: 4,
          sessionMinutes: 45,
          dailySteps: 8000,
        })),
      );
      expect(blocks.map(sessionNamesOf)).toEqual(
        blocks.map(() => ["Lower A", "Upper A", "Lower B", "Upper B"]),
      );
      expect(blocks.flatMap(exerciseRowsOf)).toEqual([]);
    });

    it("prefills every block's cardio sessions with a cardio exercise from the coach's library", async () => {
      // arrange
      await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const walk = await library.createAccepted(COACH_SESSION, INCLINE_WALK);
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

      // assert
      const [version] = await programs.versionRowsOf(clientId);
      const blocks = version?.content.plan.blocks ?? [];

      expect(blocks.map(cardioSessionCountOf)).toEqual([2, 3, 3]);
      expect(new Set(blocks.flatMap(cardioExercisesOf))).toEqual(
        new Set([walk.id]),
      );
    });

    it("prefills the cardio sessions without an exercise when the coach's library holds no cardio exercise", async () => {
      // arrange
      await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

      // assert
      const [version] = await programs.versionRowsOf(clientId);
      const blocks = version?.content.plan.blocks ?? [];

      expect(blocks.map(cardioSessionCountOf)).toEqual([2, 3, 3]);
      expect(new Set(blocks.flatMap(cardioExercisesOf))).toEqual(new Set([""]));
    });
  });

  describe("her equipment", () => {
    it("saves equipment changed in the setup to her client profile", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      await programs.start(clientId, {
        ...PREFILLED_BEGINNER_SETUP,
        equipment: ["Kettlebells", "Resistance bands"],
      });

      // assert
      const profile = await onboarding.profileRowOf(clientId);

      expect([...(profile?.equipment ?? [])].sort()).toEqual([
        "Kettlebells",
        "Resistance bands",
      ]);
    });

    it("leaves her client profile as it was when the setup keeps her equipment", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      const before = await onboarding.profileRowOf(clientId);

      // act
      await programs.start(clientId, {
        ...PREFILLED_BEGINNER_SETUP,
        equipment: ["Dumbbells", "Full gym"],
      });

      // assert
      expect(await onboarding.profileRowOf(clientId)).toEqual(before);
      expect(await programs.programRowsOf(clientId)).toHaveLength(1);
    });

    it("creates no program and keeps her equipment when the save fails because her profile changed meanwhile", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      const concurrentProfileSave = await suite.postgres.beginTransaction();
      await concurrentProfileSave.executeSql({
        sql: "update app.client_profiles set updated_at = updated_at + interval '1 second' where client_id = $1",
        values: [clientId],
      });

      // act
      const pendingCreate = programs.create(COACH_SESSION, clientId, {
        ...PREFILLED_BEGINNER_SETUP,
        equipment: ["Kettlebells"],
      });
      await waitForAWriteBlockedOnTheOpenTransaction();
      await concurrentProfileSave.commit();
      const response = await pendingCreate;

      // assert
      const texts = textNodesOf(await visibleDocument(response));
      const profile = await onboarding.profileRowOf(clientId);

      expect(response.status).toBe(200);
      expect(texts).toContain(NOT_CREATED_MESSAGE);
      expect(await programs.programRowsOf(clientId)).toEqual([]);
      expect(await programs.versionRowsOf(clientId)).toEqual([]);
      expect(profile?.equipment).toEqual(["Full gym", "Dumbbells"]);
    });
  });

  describe("a create refused by direct request", () => {
    it("leads back to the setup and creates nothing while her answers are not approved", async () => {
      // arrange
      const clientId = await programs.submittedClient(ANA_CLIENT);

      // act
      const response = await programs.create(
        COACH_SESSION,
        clientId,
        PREFILLED_BEGINNER_SETUP,
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(programSetupPage(clientId));
      expect(await programs.programRowsOf(clientId)).toEqual([]);
    });

    it("leads back to her page and creates nothing once her coaching has ended", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await endHerCoaching();

      // act
      const response = await programs.create(
        COACH_SESSION,
        clientId,
        PREFILLED_BEGINNER_SETUP,
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(coachClientPage(clientId));
      expect(await programs.programRowsOf(clientId)).toEqual([]);
    });

    it("opens her existing draft in the builder and makes no second program when she already has one", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

      // act
      const response = await programs.create(COACH_SESSION, clientId, {
        ...PREFILLED_BEGINNER_SETUP,
        level: "advanced",
        equipment: ["Kettlebells"],
      });

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(
        programBuilderPage(clientId),
      );
      expect(await programs.programRowsOf(clientId)).toEqual([
        expect.objectContaining({ level: "beginner" }),
      ]);
      expect(await programs.versionRowsOf(clientId)).toHaveLength(1);
      expect((await onboarding.profileRowOf(clientId))?.equipment).toEqual([
        "Full gym",
        "Dumbbells",
      ]);
    });

    it.each([
      ["without a goal", { goal: "" }, '"goal","missing"'],
      ["without equipment", { equipment: [] }, '"equipment","missing"'],
      [
        "with a goal outside her options",
        { goal: "Run a marathon" },
        '"goal","unknown"',
      ],
      [
        "with equipment outside her options",
        { equipment: ["Rowing machine"] },
        '"equipment","unknown"',
      ],
    ])(
      "answers the setup %s with its problem and creates nothing",
      async (_case, change, problem) => {
        // arrange
        const clientId = await programs.approvedClient(ANA_CLIENT);
        const before = await onboarding.profileRowOf(clientId);

        // act
        const response = await programs.submitSetupForm(clientId, {
          ...PREFILLED_BEGINNER_SETUP,
          ...change,
        });

        // assert
        expect(response.status).toBe(200);
        expect(await response.text()).toContain(problem);
        expect(await programs.programRowsOf(clientId)).toEqual([]);
        expect(await onboarding.profileRowOf(clientId)).toEqual(before);
      },
    );
  });

  describe("the setup page", () => {
    it("opens with her training days, session length and equipment prefilled from her profile and the split that follows them", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.openSetup(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(page).toContain("<title>Build Ana’s program | Evoa</title>");
      expect(texts).toContain("Build Ana’s program");
      expect(texts).toContain("Back to Ana Popescu");
      expect(checkedChoicesOf(page)).toEqual(["3 days", "Full Body", "60 min"]);
      expect(checkedEquipmentOf(page)).toEqual(["Full gym", "Dumbbells"]);
      expect(texts).toContain("Create program");
    });

    it("says the program is not ready yet while her answers wait for approval", async () => {
      // arrange
      const clientId = await programs.submittedClient(ANA_CLIENT);

      // act
      const response = await programs.openSetup(COACH_SESSION, clientId);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("Program not ready yet");
      expect(texts).toContain(
        "The program opens once her answers are approved.",
      );
      expect(texts).not.toContain("Create program");
    });

    it("leads back to her page once her coaching has ended", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await endHerCoaching();

      // act
      const response = await programs.openSetup(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(coachClientPage(clientId));
    });

    it("opens her draft in the builder once she has a program", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

      // act
      const response = await programs.openSetup(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(
        programBuilderPage(clientId),
      );
    });

    it("answers 404 for a client no one paid for and for an id that is not one", async () => {
      // arrange
      await programs.approvedClient(ANA_CLIENT);

      // act
      const unknown = await programs.openSetup(
        COACH_SESSION,
        UNKNOWN_CLIENT_ID,
      );
      const malformed = await programs.openSetup(COACH_SESSION, "client-1");

      // assert
      expect(unknown.status).toBe(404);
      expect(malformed.status).toBe(404);
    });
  });

  describe("the Program card on her page", () => {
    it("waits for her answers before offering a program", async () => {
      // arrange
      const clientId = await programs.submittedClient(ANA_CLIENT);

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("Program");
      expect(texts).toContain("No program yet");
      expect(texts).toContain(
        "The program opens once her answers are approved.",
      );
      expect(texts).not.toContain("Build program");
    });

    it("offers Build program once her answers are approved", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("No program yet");
      expect(texts).toContain("Build it from her profile.");
      expect(buildProgramLinkOf(page)).toContain(
        `href="${programSetupPage(clientId)}"`,
      );
    });

    it("offers Build program to a cancelled client whose paid period still runs", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await scheduleHerCancellation();

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("Cancelled");
      expect(texts).toContain("No program yet");
      expect(buildProgramLinkOf(page)).toBeDefined();
    });

    it("says her coaching has ended and offers nothing once her coaching has ended", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await endHerCoaching();

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("No program");
      expect(texts).toContain("Her coaching has ended.");
      expect(texts).not.toContain("No program yet");
      expect(buildProgramLinkOf(page)).toBeUndefined();
    });

    it("says her coaching has ended once a cancelled client's paid period is over", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await scheduleHerCancellation();
      await rig.holdClock(AFTER_THE_PAID_PERIOD);

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("No program");
      expect(texts).toContain("Her coaching has ended.");
      expect(buildProgramLinkOf(page)).toBeUndefined();
    });

    it("says her coaching has ended rather than waiting when her answers were never approved", async () => {
      // arrange
      const clientId = await programs.submittedClient(ANA_CLIENT);
      await endHerCoaching();

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("No program");
      expect(texts).toContain("Her coaching has ended.");
      expect(texts).not.toContain(
        "The program opens once her answers are approved.",
      );
    });

    it("shows the draft's blocks, its empty sessions and what is still missing", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("Version 1 · draft");
      expect(texts).toContain("Foundation · 4 wk");
      expect(texts).toContain("Hypertrophy · 6 wk");
      expect(texts).toContain("Deload · 1 wk");
      expect(texts.filter((text) => text === "0 of 3 sessions")).toHaveLength(
        3,
      );
      expect(texts).toContain("Still missing");
      expect(texts).toContain("9 sessions without exercises");
      expect(texts).not.toContain("No program yet");
      expect(buildProgramLinkOf(page)).toBeUndefined();
      expect(page).toContain(`href="${programBuilderPage(clientId)}"`);
      expect(texts).toContain("Continue draft");
    });

    it("shows the draft and says it can't be published once her coaching has ended", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await endHerCoaching();

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("Version 1 · draft");
      expect(texts).toContain("Foundation · 4 wk");
      expect(texts).toContain(
        "Her coaching has ended, so this draft can’t be published.",
      );
      expect(texts).not.toContain("Still missing");
      expect(texts).not.toContain("9 sessions without exercises");
    });
  });

  describe("the builder page", () => {
    it("opens her draft on the plan overview with its blocks and her name on the draft line", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

      // act
      const response = await programs.openBuilder(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(page).toContain("<title>Overview · Ana Popescu | Evoa</title>");
      expect(texts).toContain("Ana Popescu · v1 draft");
      expect(texts).toContain("Overview");
      expect(texts).toContain("Foundation");
      expect(texts).toContain("Hypertrophy");
      expect(texts).toContain("Deload");
      expect(texts).toContain("Add block");
    });

    it("is given her latest weight and when it was recorded, profile facts, age, reported health reasons and meal habits, without her date of birth", async () => {
      // arrange
      const submission = regularSubmission();
      const clientId = await programs.approvedClient(ANA_CLIENT, {
        ...submission,
        answers: {
          ...submission.answers,
          "cycle-context": {
            ...submission.answers["cycle-context"],
            lifeStage: ["Breastfeeding"],
          },
        },
      });
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await rig.holdClock(DAY_AFTER_ONBOARDING);
      await measurements.recordAccepted(ANA_CLIENT, {
        values: { weightKg: 65.4, waistCm: 73.5 },
      });

      // act
      const response = await programs.openBuilderData(COACH_SESSION, clientId);

      // assert
      const raw = await response.clone().text();
      const { nutritionFacts } = await pageDataIn<{ nutritionFacts: unknown }>(
        response,
        BUILDER_PAGE_ROUTE,
      );

      expect(nutritionFacts).toEqual({
        weightKg: 65.4,
        weightRecordedAt: DAY_AFTER_ONBOARDING.toISOString(),
        heightCm: 165,
        ageYears: 32,
        activityLevel: "Mostly sitting",
        healthFlags: {
          chronicCondition: false,
          chronicMedication: false,
          pregnant: false,
          postpartum: false,
          breastfeeding: true,
        },
        mealHabits: {
          mainMeals: 3,
          snacks: 1,
          firstMeal: "7-to-9",
          lastMeal: "18-to-20",
        },
      });
      expect(raw).not.toContain("dateOfBirth");
      expect(raw).not.toContain(ANA_DATE_OF_BIRTH);
    });

    it("is given her cycle facts and the day it is in her time zone, without her other cycle answers", async () => {
      // arrange
      const clientId = await programs.approvedClient(
        ANA_CLIENT,
        regularSubmission(),
      );
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await rig.holdClock(AFTER_MIDNIGHT_IN_HER_ZONE);

      // act
      const response = await programs.openBuilderData(COACH_SESSION, clientId);

      // assert
      const raw = await response.clone().text();
      const { cycle } = await pageDataIn<{ cycle: unknown }>(
        response,
        BUILDER_PAGE_ROUTE,
      );

      expect(cycle).toEqual({
        cycleMode: "adapted",
        lastPeriodStart: REGULAR_LAST_PERIOD_START,
        cycleLengthDays: 29,
        today: "2026-10-23",
      });
      expect(raw).not.toContain("cycleRegularity");
    });

    it("is given her allergens and what the coach's foods hold now, an archived food's included", async () => {
      // arrange
      const clientId = await clientAllergicToSesameAndKiwi();
      const tahini = await foods.createAccepted(COACH_SESSION, {
        ...BANANA,
        name: "Tahini",
        allergens: [],
      });
      const banana = await foods.createAccepted(COACH_SESSION, BANANA);
      const oats = await foods.createAccepted(COACH_SESSION, {
        ...OATS,
        allergens: ["gluten"],
      });
      await expectSaved(
        saveNutrition(clientId, {
          mealPlan: mealPlanFilledWith(
            [tahini, banana, oats].map(placedFoodOf),
          ),
        }),
      );
      await foods.edit(COACH_SESSION, tahini.id, {
        ...BANANA,
        name: "Tahini",
        allergens: ["sesame"],
      });
      await foods.archive(oats.id);

      // act
      const { clientAllergens, foodAllergens } = await openedDraftOf(clientId);

      // assert
      expect(clientAllergens).toEqual({
        status: "recorded",
        known: ["sesame"],
        inOwnWords: ["kiwi"],
      });
      expect(foodAllergens).toEqual({
        [tahini.id]: ["sesame"],
        [banana.id]: null,
        [oats.id]: ["gluten"],
      });
    });

    it("is given nothing about another coach's food, even one her stored draft names", async () => {
      // arrange
      const clientId = await clientAllergicToSesameAndKiwi();
      await rig.provisionOtherCoach();
      const own = await foods.createAccepted(COACH_SESSION, OATS);
      const others = await foods.createAccepted(OTHER_COACH_SESSION, {
        ...BANANA,
        allergens: ["sesame"],
      });
      await expectSaved(
        saveNutrition(clientId, {
          mealPlan: mealPlanFilledWith([placedFoodOf(own)]),
        }),
      );
      await storeDraftNamingInstead(clientId, {
        foodId: own.id,
        replacement: others.id,
      });

      // act
      const { content, foodAllergens } = await openedDraftOf(clientId);

      // assert
      expect(JSON.stringify(content)).toContain(others.id);
      expect(foodAllergens).toEqual({ [own.id]: null });
    });

    it("is given her listed allergens, those in her own words, and the allergens of each recipe's ingredients", async () => {
      // arrange
      const clientId = await programs.approvedClient(
        ANA_CLIENT,
        regularSubmission(),
      );
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const oats = await foods.createAccepted(COACH_SESSION, {
        ...OATS,
        allergens: ["gluten"],
      });
      await recipes.createAccepted(COACH_SESSION, porridgeOf(oats.id));

      // act
      const response = await programs.openBuilderData(COACH_SESSION, clientId);

      // assert
      const { clientAllergens, nutritionLibrary } = await pageDataIn<{
        clientAllergens: unknown;
        nutritionLibrary: { recipes: unknown[] };
      }>(response, BUILDER_PAGE_ROUTE);

      expect(clientAllergens).toEqual({
        status: "recorded",
        known: ["milk"],
        inOwnWords: ["kiwi"],
      });
      expect(nutritionLibrary.recipes).toEqual([
        expect.objectContaining({
          ingredients: [
            expect.objectContaining({
              foodId: oats.id,
              allergens: ["gluten"],
            }),
          ],
        }),
      ]);
    });

    it("says she has no program yet and offers the setup", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.openBuilder(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);

      expect(response.status).toBe(200);
      expect(texts).toContain("No program yet");
      expect(texts).toContain(
        "There is no draft to edit yet. Set up the program to start its first version.",
      );
      expect(texts).toContain("Set up program");
      expect(page).toContain(`href="${programSetupPage(clientId)}"`);
    });

    it("answers 404 for a client no one paid for and for an id that is not one", async () => {
      // arrange
      await programs.approvedClient(ANA_CLIENT);

      // act
      const unknown = await programs.openBuilder(
        COACH_SESSION,
        UNKNOWN_CLIENT_ID,
      );
      const malformed = await programs.openBuilder(COACH_SESSION, "client-1");

      // assert
      expect(unknown.status).toBe(404);
      expect(malformed.status).toBe(404);
    });
  });

  describe("saving her draft", () => {
    it("saves the changed draft as the coach sent it and answers the new marker, and her page shows it", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      const createdAt = await holdClockAfter(rig.now());
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const savedAt = await holdClockAfter(createdAt);

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content: RESHAPED_PLAN,
        level: "beginner",
        language: "en",
        updatedAt: createdAt.toISOString(),
      });

      // assert
      const page = await programs.openClientPage(COACH_SESSION, clientId);
      const texts = textNodesOf(await visibleDocument(page));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "saved",
        updatedAt: savedAt.toISOString(),
      });
      expect(await programs.draftRowsOf(clientId)).toEqual([
        { content: RESHAPED_PLAN, updatedAt: savedAt },
      ]);
      expect(texts).toContain("Foundation · 3 wk");
      expect(texts).toContain("Strength · 5 wk");
      expect(texts).not.toContain("Hypertrophy · 6 wk");
    });

    it("saves a change of level and language with the draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      const createdAt = await holdClockAfter(rig.now());
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await holdClockAfter(createdAt);

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content: RESHAPED_PLAN,
        level: "advanced",
        language: "ro",
        updatedAt: createdAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(200);
      expect(await programs.programRowsOf(clientId)).toEqual([
        expect.objectContaining({ level: "advanced", language: "ro" }),
      ]);
    });

    it("refuses a save from an older copy as changed elsewhere and keeps the newer draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      const createdAt = await holdClockAfter(rig.now());
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const savedAt = await holdClockAfter(createdAt);
      await expectSaved(
        programs.saveDraft(COACH_SESSION, clientId, {
          ...NO_TEXTS,
          content: RESHAPED_PLAN,
          level: "beginner",
          language: "en",
          updatedAt: createdAt.toISOString(),
        }),
      );
      await holdClockAfter(savedAt);

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content: reshapedPlan(block("block-9", "hypertrophy", 8)),
        level: "advanced",
        language: "ro",
        updatedAt: createdAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "changed-elsewhere" });
      expect(await programs.draftRowsOf(clientId)).toEqual([
        { content: RESHAPED_PLAN, updatedAt: savedAt },
      ]);
      expect(await programs.programRowsOf(clientId)).toEqual([
        expect.objectContaining({ level: "beginner", language: "en" }),
      ]);
    });

    it("refuses a draft that is not well formed and keeps the stored one", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      const createdAt = await holdClockAfter(rig.now());
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const save = (content: unknown) =>
        programs.saveDraft(COACH_SESSION, clientId, {
          ...NO_TEXTS,
          content,
          level: "beginner",
          language: "en",
          updatedAt: createdAt.toISOString(),
        });

      // act
      const longDeload = await save(
        reshapedPlan(
          block("block-1", "foundation", 3),
          block("block-2", "deload", 2),
        ),
      );
      const noWeeks = await save(
        reshapedPlan(block("block-1", "foundation", 0)),
      );
      const unknownDay = await save(
        reshapedPlan({
          ...block("block-1", "foundation", 3),
          calendar: {
            ...EMPTY_WEEK,
            mon: { kind: "session", sessionId: "gone" },
          },
        }),
      );

      // assert
      expect(
        [longDeload, noWeeks, unknownDay].map((response) => response.status),
      ).toEqual([400, 400, 400]);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("refuses targets that do not add up and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const save = (changes: Partial<typeof DAILY_TARGETS>) =>
        programs.saveDraft(COACH_SESSION, clientId, {
          ...NO_TEXTS,
          content: {
            ...RESHAPED_PLAN,
            nutrition: { dailyTargets: { ...DAILY_TARGETS, ...changes } },
          },
          level: "beginner",
          language: "en",
          updatedAt: stored.updatedAt.toISOString(),
        });

      // act
      const responses = [
        await save({ dailyCalories: 1600 }),
        await save({ macroShares: { protein: 30, carbs: 40, fat: 20 } }),
      ];

      // assert
      expect(responses.map((response) => response.status)).toEqual([400, 400]);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("saves targets worked out with a copy of an own formula she no longer has saved, and reads them back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const nutrition = { dailyTargets: ownFormulaTargets(UNSAVED_FORMULA_ID) };

      // act
      const saved = await saveNutrition(clientId, nutrition);

      // assert
      const { content, ownFormulas } = await pageDataIn<{
        content: { nutrition?: unknown };
        ownFormulas: unknown;
      }>(
        await programs.openBuilderData(COACH_SESSION, clientId),
        BUILDER_PAGE_ROUTE,
      );

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual(nutrition);
      expect(ownFormulas).toEqual([]);
    });

    it("refuses a resting rate the own formula does not give, or one of zero or less, and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const targets = ownFormulaTargets(UNSAVED_FORMULA_ID);
      const offByOne = {
        ...targets,
        restingRateKcal: 1345,
        maintenanceKcal: 1849,
        dailyCalories: 1572,
      };
      const belowZero = {
        ...targets,
        ownFormula: {
          ...targets.ownFormula,
          weightMultiplier: 0,
          heightMultiplier: 0,
          ageMultiplier: 0,
          constant: -120,
        },
        restingRateKcal: -120,
        activityLevel: null,
        maintenanceKcal: null,
        adjustmentPercent: null,
        dailyCalories: null,
      };

      // act
      const responses = [
        await saveNutrition(clientId, { dailyTargets: offByOne }),
        await saveNutrition(clientId, { dailyTargets: belowZero }),
      ];

      // assert
      expect(responses.map(({ status }) => status)).toEqual([400, 400]);
      for (const response of responses) {
        expect(await response.text()).toContain("not well formed");
      }
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("saves the meals of the day and reads them back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const nutrition = { mealPlan: MEAL_PLAN };

      // act
      const saved = await saveNutrition(clientId, nutrition);

      // assert
      const { content } = await pageDataIn<{
        content: { nutrition?: unknown };
      }>(
        await programs.openBuilderData(COACH_SESSION, clientId),
        BUILDER_PAGE_ROUTE,
      );

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual(nutrition);
    });

    it("saves meals beside daily targets and keeps both", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const nutrition = { dailyTargets: DAILY_TARGETS, mealPlan: MEAL_PLAN };

      // act
      const saved = await saveNutrition(clientId, nutrition);

      // assert
      expect(saved.status).toBe(200);
      expect(await programs.draftRowsOf(clientId)).toEqual([
        {
          content: { ...RESHAPED_PLAN, nutrition },
          updatedAt: expect.any(Date),
        },
      ]);
    });

    it("saves a dismissed weight beside her daily targets and reads it back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const nutrition = {
        dailyTargets: DAILY_TARGETS,
        dismissedWeight: {
          weightKg: 68.1,
          recordedAt: "2026-12-27T08:00:00.000Z",
        },
      };

      // act
      const saved = await saveNutrition(clientId, nutrition);

      // assert
      const { content } = await pageDataIn<{
        content: { nutrition?: unknown };
      }>(
        await programs.openBuilderData(COACH_SESSION, clientId),
        BUILDER_PAGE_ROUTE,
      );

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual(nutrition);
    });

    it.each([
      [
        "a weight of 0",
        { weightKg: 0, recordedAt: "2026-12-27T08:00:00.000Z" },
      ],
      ["a date that is none", { weightKg: 68.1, recordedAt: "yesterday" }],
    ])(
      "refuses a dismissed weight with %s as not well formed and keeps the stored draft",
      async (_case, dismissedWeight) => {
        // arrange
        const clientId = await programs.approvedClient(ANA_CLIENT);
        await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
        const stored = await storedDraftOf(clientId);

        // act
        const response = await saveNutrition(clientId, {
          dailyTargets: DAILY_TARGETS,
          dismissedWeight,
        });

        // assert
        expect(response.status).toBe(400);
        expect(await response.text()).toContain("not well formed");
        expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
      },
    );

    it("saves the calories the week was last fitted to beside her daily targets and meals, and reads them back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const nutrition = {
        dailyTargets: DAILY_TARGETS,
        mealPlan: MEAL_PLAN,
        refitFromCalories: 2160,
      };

      // act
      const saved = await saveNutrition(clientId, nutrition);

      // assert
      const { content } = await pageDataIn<{
        content: { nutrition?: unknown };
      }>(
        await programs.openBuilderData(COACH_SESSION, clientId),
        BUILDER_PAGE_ROUTE,
      );

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual(nutrition);
    });

    it.each([
      ["0 kcal", 0],
      ["more than the most daily calories", 10000],
      ["a fraction of a calorie", 2124.5],
    ])(
      "refuses a week last fitted to %s as not well formed and keeps the stored draft",
      async (_case, refitFromCalories) => {
        // arrange
        const clientId = await programs.approvedClient(ANA_CLIENT);
        await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
        const stored = await storedDraftOf(clientId);

        // act
        const response = await saveNutrition(clientId, {
          dailyTargets: DAILY_TARGETS,
          refitFromCalories,
        });

        // assert
        expect(response.status).toBe(400);
        expect(await response.text()).toContain("not well formed");
        expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
      },
    );

    it("refuses two meals at one time and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const [breakfast, lunch] = MEAL_PLAN.meals;

      // act
      const response = await saveNutrition(clientId, {
        mealPlan: { meals: [breakfast, { ...lunch, time: breakfast?.time }] },
      });

      // assert
      expect(response.status).toBe(400);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it.each([
      [
        "a published cycle",
        {
          ...LUTEAL_180,
          publishedCycle: {
            cycleMode: "adapted",
            lastPeriodStart: "2026-11-20",
            cycleLengthDays: 31,
          },
        },
      ],
      [
        "a cycle length of 14 days",
        {
          ...LUTEAL_180,
          correctedCycle: {
            lastPeriodStart: "2026-11-20",
            cycleLengthDays: 14,
          },
        },
      ],
    ])(
      "refuses cycle phases with %s and keeps the stored draft",
      async (_case, cyclePhases) => {
        // arrange
        const clientId = await programs.approvedClient(ANA_CLIENT);
        await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
        const stored = await storedDraftOf(clientId);

        // act
        const response = await saveNutrition(clientId, { cyclePhases });

        // assert
        expect(response.status).toBe(400);
        expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
      },
    );

    it("saves a calorie change that takes a phase below 1 kcal", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const nutrition = {
        dailyTargets: DAILY_TARGETS,
        cyclePhases: {
          calorieChanges: {
            ...LUTEAL_180.calorieChanges,
            menstrual: -DAILY_TARGETS.dailyCalories,
          },
        },
      };

      // act
      const saved = await saveNutrition(clientId, nutrition);

      // assert
      expect(saved.status).toBe(200);
      expect((await storedDraftOf(clientId)).content).toEqual({
        ...RESHAPED_PLAN,
        nutrition,
      });
    });

    it("saves a draft with weekly changes as the coach sent it", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const content = planWithSession({
        rows: [mainLiftWithWeekChanges(squat.id, WEEK_CHANGES)],
      });

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content,
        level: "beginner",
        language: "en",
        updatedAt: stored.updatedAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(
        expect.objectContaining({ status: "saved" }),
      );
      expect(await programs.draftRowsOf(clientId)).toEqual([
        { content, updatedAt: expect.any(Date) },
      ]);
    });

    it("refuses weekly changes that leave a week without a working set, hold a value the fields refuse or do not have the stored shape, and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const save = (weekChanges: Record<string, unknown>) =>
        programs.saveDraft(COACH_SESSION, clientId, {
          content: planWithSession({
            rows: [mainLiftWithWeekChanges(squat.id, weekChanges)],
          }),
          level: "beginner",
          language: "en",
          updatedAt: stored.updatedAt.toISOString(),
        });
      const typedInWeek3 = (targets: Record<string, unknown>) => ({
        3: { typed: { "row-1-set-1": targets } },
      });
      const atWeek = (week: string) => ({
        [week]: { typed: { "row-1-set-1": { weightKg: 60 } } },
      });

      // act
      const responses = [
        await save({
          3: { removed: ["row-1-set-1", "row-1-set-2", "row-1-set-3"] },
        }),
        await save(typedInWeek3({ weightKg: 0 })),
        await save(typedInWeek3({ reps: { min: 10, max: 8 } })),
        await save(atWeek("0")),
        await save(atWeek("-1")),
        await save(atWeek("1.5")),
        await save(atWeek("abc")),
        await save(atWeek("01")),
        await save({ 3: { removed: ["row-1-set-1"], note: "lighter" } }),
      ];

      // assert
      expect(responses.map((response) => response.status)).toEqual(
        Array.from({ length: 9 }, () => 400),
      );
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("refuses an RIR above 10 typed in a week, on an added set or in the first week's sets, and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const plain = mainLiftWithWeekChanges(squat.id, {});
      const save = (row: typeof plain) =>
        programs.saveDraft(COACH_SESSION, clientId, {
          ...NO_TEXTS,
          content: planWithSession({ rows: [row] }),
          level: "beginner",
          language: "en",
          updatedAt: stored.updatedAt.toISOString(),
        });

      // act
      const responses = [
        await save(
          mainLiftWithWeekChanges(squat.id, {
            3: { typed: { "row-1-set-1": { rir: 11 } } },
          }),
        ),
        await save(
          mainLiftWithWeekChanges(squat.id, {
            3: {
              added: [
                {
                  id: "row-1-added",
                  kind: "working",
                  start: { reps: { min: 8, max: 10 }, rir: 11 },
                },
              ],
            },
          }),
        ),
        await save({
          ...plain,
          startSets: plain.startSets.map((set) =>
            set.id === "row-1-set-1"
              ? { ...set, start: { ...set.start, rir: 11 } }
              : set,
          ),
        }),
      ];

      // assert
      expect(responses.map((response) => response.status)).toEqual([
        400, 400, 400,
      ]);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("accepts a change in a week beyond the block's length that keeps a working set", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const content = planWithSession({
        rows: [
          mainLiftWithWeekChanges(squat.id, {
            5: { removed: ["row-1-set-1", "row-1-set-2"] },
          }),
        ],
      });

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content,
        level: "beginner",
        language: "en",
        updatedAt: stored.updatedAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(200);
      expect(await programs.draftRowsOf(clientId)).toEqual([
        { content, updatedAt: expect.any(Date) },
      ]);
    });

    it("answers that she has no program yet", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content: RESHAPED_PLAN,
        level: "beginner",
        language: "en",
        updatedAt: rig.now().toISOString(),
      });

      // assert
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "no-program" });
    });

    it("answers 404 for a client no one paid for and for an id that is not one", async () => {
      // arrange
      const request = {
        ...NO_TEXTS,
        content: RESHAPED_PLAN,
        level: "beginner",
        language: "en",
        updatedAt: rig.now().toISOString(),
      };

      // act
      const unknown = await programs.saveDraft(
        COACH_SESSION,
        UNKNOWN_CLIENT_ID,
        request,
      );
      const malformed = await programs.saveDraft(
        COACH_SESSION,
        "not-a-client",
        request,
      );

      // assert
      expect(unknown.status).toBe(404);
      expect(malformed.status).toBe(404);
    });
  });

  describe("filling a session", () => {
    it("saves a session filled from her library, details, warm-up and a switched-off cool-down included, and the builder opens it again after a reload", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const content = planWithSession(await filledSession());
      const [draft] = await programs.draftRowsOf(clientId);

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content,
        level: "beginner",
        language: "en",
        updatedAt: draft?.updatedAt.toISOString(),
      });

      // assert
      const reload = await programs.openBuilder(COACH_SESSION, clientId);

      expect(response.status).toBe(200);
      expect(await programs.draftRowsOf(clientId)).toEqual([
        { content, updatedAt: expect.any(Date) },
      ]);
      expect(reload.status).toBe(200);
      expect(textNodesOf(await visibleDocument(reload))).toContain(
        "Foundation",
      );
    });

    it("counts the filled session on the Program card of her page", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await programs.saveOverStoredDraft(
        clientId,
        planWithSession(await filledSession()),
      );

      // act
      const response = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      const texts = textNodesOf(await visibleDocument(response));

      expect(response.status).toBe(200);
      expect(texts).toContain("Foundation · 3 wk");
      expect(texts).toContain("1 of 2 sessions");
      expect(texts).toContain("Still missing");
      expect(texts).toContain("1 session without exercises");
    });

    it("refuses a session naming another coach's exercise or an unknown one as not well formed and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      await rig.provisionOtherCoach();
      const othersSquat = await library.createAccepted(
        OTHER_COACH_SESSION,
        GOBLET_SQUAT,
      );
      const save = (session: Parameters<typeof planWithSession>[0]) =>
        programs.saveDraft(COACH_SESSION, clientId, {
          ...NO_TEXTS,
          content: planWithSession(session),
          level: "beginner",
          language: "en",
          updatedAt: stored.updatedAt.toISOString(),
        });

      // act
      const othersExercise = await save({
        rows: [exerciseRow("row-1", othersSquat.id, { slot: "A" })],
      });
      const unknownSubstitution = await save({
        rows: [
          exerciseRow("row-1", squat.id, {
            slot: "A",
            substitutions: [UNKNOWN_EXERCISE_ID],
          }),
        ],
      });

      // assert
      expect(othersExercise.status).toBe(400);
      expect(unknownSubstitution.status).toBe(400);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });
  });

  describe("filling a meal", () => {
    it("saves the recipes and foods placed in a meal and reads them back beside what her library holds", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { banana, oats, porridge, mealPlan } =
        await programs.mealPlanFilledFromLibrary();

      // act
      const saved = await saveNutrition(clientId, { mealPlan });

      // assert
      const { content, nutritionLibrary } = await openedDraftOf(clientId);

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual({ mealPlan });
      expect(nutritionLibrary.foods.map(({ foodId }) => foodId).sort()).toEqual(
        [banana.id, oats.id].sort(),
      );
      expect(nutritionLibrary.recipes).toEqual([
        expect.objectContaining({
          recipeId: porridge.id,
          name: "Porridge",
          ingredients: [
            expect.objectContaining({ foodId: oats.id, name: "Oats" }),
          ],
        }),
      ]);
    });

    it("saves a recipe's servings, grams and locks and reads them back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await programs.mealPlanFilledFromLibrary();
      const mealPlan = mealPlanFilledWith([
        placedFoodOf(stored.banana),
        fittedPorridgeOf(stored, {
          servings: 1.5,
          grams: 95,
          locked: true,
        }),
      ]);

      // act
      const saved = await saveNutrition(clientId, { mealPlan });

      // assert
      const { content, nutritionLibrary } = await openedDraftOf(clientId);

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual({ mealPlan });
      expect(nutritionLibrary.recipes).toEqual([
        expect.objectContaining({
          recipeId: stored.porridge.id,
          ingredients: [expect.objectContaining({ grams: 40 })],
        }),
      ]);
    });

    it("saves a recipe with an alternative and reads it back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { mealPlan } = await porridgeWithAlternative();

      // act
      const saved = await saveNutrition(clientId, { mealPlan });

      // assert
      const { content } = await openedDraftOf(clientId);

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual({ mealPlan });
    });

    it.each([
      { problem: "0 servings", fit: { servings: 0 } },
      { problem: "20.01 servings", fit: { servings: 20.01 } },
      { problem: "1.234 servings", fit: { servings: 1.234 } },
      { problem: "an ingredient of 0 grams", fit: { grams: 0 } },
    ])(
      "refuses a placed recipe with $problem as not well formed and keeps the stored draft",
      async ({ fit }) => {
        // arrange
        const clientId = await programs.approvedClient(ANA_CLIENT);
        await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
        const stored = await storedDraftOf(clientId);
        const porridge = await porridgeStoredBy(COACH_SESSION);

        // act
        const response = await saveNutrition(clientId, {
          mealPlan: mealPlanFilledWith([fittedPorridgeOf(porridge, fit)]),
        });

        // assert
        expect(response.status).toBe(400);
        expect(await response.text()).toContain("not well formed");
        expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
      },
    );

    it("saves a day copied to other days and reads it back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { mealPlan } = await programs.mealPlanFilledFromLibrary();
      const copied = MealFilling.withDayCopied(mealPlan as MealPlan, "mon", {
        days: ["fri", "sun"],
        newId: randomUUID,
      });

      // act
      const saved = await saveNutrition(clientId, { mealPlan: copied });

      // assert
      const { content } = await openedDraftOf(clientId);

      expect(saved.status).toBe(200);
      expect(MealFilling.daysHolding(copied, "meal-breakfast")).toEqual([
        "mon",
        "fri",
        "sun",
      ]);
      expect(content.nutrition).toEqual({ mealPlan: copied });
    });

    it("saves a phase extra with a food of her library and reads it back", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const oats = await foods.createAccepted(COACH_SESSION, OATS);
      const mealPlan = {
        ...MEAL_PLAN,
        phaseExtras: [lutealExtraOf([placedFoodOf(oats)])],
      };

      // act
      const saved = await saveNutrition(clientId, { mealPlan });

      // assert
      const { content } = await openedDraftOf(clientId);

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual({ mealPlan });
    });

    it("refuses a phase extra with another coach's food as not well formed and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      await rig.provisionOtherCoach();
      const othersOats = await foods.createAccepted(OTHER_COACH_SESSION, OATS);

      // act
      const response = await saveNutrition(clientId, {
        mealPlan: {
          ...MEAL_PLAN,
          phaseExtras: [lutealExtraOf([placedFoodOf(othersOats)])],
        },
      });

      // assert
      expect(response.status).toBe(400);
      expect(await response.text()).toContain("not well formed");
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("refuses two extras of one phase at one time as not well formed and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);

      // act
      const response = await saveNutrition(clientId, {
        mealPlan: {
          ...MEAL_PLAN,
          phaseExtras: [lutealExtraOf([]), lutealExtraOf([])],
        },
      });

      // assert
      expect(response.status).toBe(400);
      expect(await response.text()).toContain("not well formed");
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("leaves what is placed as it was when the library's recipe and food change", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { banana, oats, porridge, mealPlan } =
        await programs.mealPlanFilledFromLibrary();
      await expectSaved(saveNutrition(clientId, { mealPlan }));
      const fields = porridgeOf(oats.id);

      // act
      const edits = [
        await recipes.edit(COACH_SESSION, porridge.id, {
          ...fields,
          ingredients: [{ ...fields.ingredients[0], grams: 90 }],
        }),
        await foods.edit(COACH_SESSION, banana.id, {
          ...BANANA,
          name: "Ripe banana",
        }),
      ];

      // assert
      const { content, nutritionLibrary } = await openedDraftOf(clientId);

      expect(edits.map(({ status }) => status)).toEqual([200, 200]);
      expect(content.nutrition).toEqual({ mealPlan });
      expect(nutritionLibrary.foods).toContainEqual(
        expect.objectContaining({ foodId: banana.id, name: "Ripe banana" }),
      );
      expect(nutritionLibrary.recipes).toEqual([
        expect.objectContaining({
          ingredients: [expect.objectContaining({ grams: 90 })],
        }),
      ]);
    });

    it("keeps saving a placed food and recipe that were archived since, and no longer offers them", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { banana, oats, porridge, mealPlan } =
        await programs.mealPlanFilledFromLibrary();
      await expectSaved(saveNutrition(clientId, { mealPlan }));
      await foods.archive(banana.id);
      await recipes.archive(porridge.id);

      // act
      const saved = await saveNutrition(clientId, { mealPlan });

      // assert
      const { content, nutritionLibrary } = await openedDraftOf(clientId);

      expect(saved.status).toBe(200);
      expect(content.nutrition).toEqual({ mealPlan });
      expect(nutritionLibrary.foods.map(({ foodId }) => foodId)).toEqual([
        oats.id,
      ]);
      expect(nutritionLibrary.recipes).toEqual([]);
    });

    it.each([
      {
        placed: "food",
        itemOf: ({ others }: BothLibraries) => placedFoodOf(others.oats),
      },
      {
        placed: "recipe",
        itemOf: ({ own, others }: BothLibraries) =>
          placedRecipeOf(
            { ...others.porridge, ingredients: own.porridge.ingredients },
            [own.oats],
          ),
      },
      {
        placed: "recipe ingredient",
        itemOf: ({ own, others }: BothLibraries) =>
          placedRecipeOf(
            { ...own.porridge, ingredients: others.porridge.ingredients },
            [others.oats],
          ),
      },
      {
        placed: "recipe's alternative",
        itemOf: ({ own, others }: BothLibraries) => ({
          ...placedRecipeOf(own.porridge, [own.oats]),
          alternatives: [
            placedRecipeOf(
              { ...others.porridge, ingredients: own.porridge.ingredients },
              [own.oats],
            ),
          ],
        }),
      },
    ])(
      "refuses a placed $placed of another coach as not well formed and keeps the stored draft",
      async ({ itemOf }) => {
        // arrange
        const clientId = await programs.approvedClient(ANA_CLIENT);
        await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
        const stored = await storedDraftOf(clientId);
        await rig.provisionOtherCoach();
        const libraries = {
          own: await porridgeStoredBy(COACH_SESSION),
          others: await porridgeStoredBy(OTHER_COACH_SESSION),
        };

        // act
        const response = await saveNutrition(clientId, {
          mealPlan: mealPlanFilledWith([itemOf(libraries)]),
        });

        // assert
        expect(response.status).toBe(400);
        expect(await response.text()).toContain("not well formed");
        expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
      },
    );

    it("saves a full week of the longest recipes", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const mealPlan = fullWeekOf(await porridgeStoredBy(COACH_SESSION));

      // act
      const saved = await saveNutrition(clientId, { mealPlan });

      // assert
      const { content } = await storedDraftOf(clientId);

      expect(saved.status).toBe(200);
      expect(content).toMatchObject({ nutrition: { mealPlan } });
    });

    it("lets a food and a recipe be deleted once they are taken out of the draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { banana, porridge, mealPlan } =
        await programs.mealPlanFilledFromLibrary();
      await expectSaved(saveNutrition(clientId, { mealPlan }));
      await expectSaved(saveNutrition(clientId, { mealPlan: MEAL_PLAN }));

      // act
      await foods.delete(banana.id);
      await recipes.delete(porridge.id);

      // assert
      const { nutritionLibrary } = await openedDraftOf(clientId);

      expect(nutritionLibrary.foods.map(({ name }) => name)).toEqual(["Oats"]);
      expect(nutritionLibrary.recipes).toEqual([]);
    });

    it("keeps an ingredient of a placed recipe from being deleted after the library's recipe drops it", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { banana, oats, porridge, mealPlan } =
        await programs.mealPlanFilledFromLibrary();
      await expectSaved(saveNutrition(clientId, { mealPlan }));
      await recipes.edit(COACH_SESSION, porridge.id, porridgeOf(banana.id));

      // act
      const deleting = foods.delete(oats.id);

      // assert
      await expect(deleting).rejects.toThrow(/food_program_usages_food_id/);
    });

    it("keeps a placed food and a placed recipe from being deleted", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { banana, porridge, mealPlan } =
        await programs.mealPlanFilledFromLibrary();
      await expectSaved(saveNutrition(clientId, { mealPlan }));

      // act
      const deletingFood = foods.delete(banana.id);
      const deletingRecipe = recipes.delete(porridge.id);

      // assert
      const [food, recipe] = await Promise.allSettled([
        deletingFood,
        deletingRecipe,
      ]);

      expect(food).toMatchObject({
        status: "rejected",
        reason: {
          message: expect.stringContaining("food_program_usages_food_id"),
        },
      });
      expect(recipe).toMatchObject({
        status: "rejected",
        reason: {
          message: expect.stringContaining("recipe_program_usages_recipe_id"),
        },
      });
    });

    it("keeps a recipe placed only as an alternative from being deleted", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const { alternative, mealPlan } = await porridgeWithAlternative();
      await expectSaved(saveNutrition(clientId, { mealPlan }));

      // act
      const deleting = recipes.delete(alternative.id);

      // assert
      await expect(deleting).rejects.toThrow(/recipe_program_usages_recipe_id/);
    });
  });

  describe("an intervals segment", () => {
    it("saves a cardio day with an intervals segment as sent and reads it back equal, and refuses a segment of an unknown kind or with a missing field, keeping the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const bike = await library.createAccepted(COACH_SESSION, INCLINE_WALK);
      const [draft] = await programs.draftRowsOf(clientId);
      const save = (segments: unknown[], updatedAt: string | undefined) =>
        programs.saveDraft(COACH_SESSION, clientId, {
          ...NO_TEXTS,
          content: planWithCardioSegments(segments),
          level: "beginner",
          language: "en",
          updatedAt,
        });
      const intervals = roundsSegment(bike.id);

      // act
      const saved = await save([intervals], draft?.updatedAt.toISOString());
      const [stored] = await programs.draftRowsOf(clientId);
      const unknownKind = await save(
        [{ ...intervals, kind: "ladder" }],
        stored?.updatedAt.toISOString(),
      );
      const { rounds: _rounds, ...withoutRounds } = intervals;
      const missingRounds = await save(
        [withoutRounds],
        stored?.updatedAt.toISOString(),
      );

      // assert
      expect(saved.status).toBe(200);
      expect(stored?.content).toEqual(planWithCardioSegments([intervals]));
      expect([unknownKind.status, missingRounds.status]).toEqual([400, 400]);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("refuses an intervals segment naming another coach's exercise as not well formed and keeps the stored draft", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      await rig.provisionOtherCoach();
      const others = await library.createAccepted(
        OTHER_COACH_SESSION,
        INCLINE_WALK,
      );

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content: planWithCardioSegments([roundsSegment(others.id)]),
        level: "beginner",
        language: "en",
        updatedAt: stored.updatedAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(400);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });
  });

  describe("access", () => {
    it("keeps a signed-in client out of the setup page", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await rig.provisionClient();

      // act
      const response = await programs.openSetup(CLIENT_SESSION, clientId);

      // assert
      expect(response.status).toBe(403);
    });

    it("refuses a signed-in client's create and creates nothing", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await rig.provisionClient();

      // act
      const response = await programs.create(
        CLIENT_SESSION,
        clientId,
        PREFILLED_BEGINNER_SETUP,
      );

      // assert
      expect(response.status).toBe(403);
      expect(await programs.programRowsOf(clientId)).toEqual([]);
    });

    it("keeps a signed-in client out of the client's page and its Program card", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await rig.provisionClient();

      // act
      const response = await programs.openClientPage(CLIENT_SESSION, clientId);

      // assert
      expect(response.status).toBe(403);
    });

    it("sends a signed-out visitor from the setup page to sign in", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.openSetup(SIGNED_OUT, clientId);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
    });

    it("refuses a signed-out visitor's create and creates nothing", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.create(
        SIGNED_OUT,
        clientId,
        PREFILLED_BEGINNER_SETUP,
      );

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
      expect(await programs.programRowsOf(clientId)).toEqual([]);
    });

    it("refuses a signed-in client's draft save and saves nothing", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);
      await rig.provisionClient();

      // act
      const response = await programs.saveDraft(CLIENT_SESSION, clientId, {
        ...NO_TEXTS,
        content: RESHAPED_PLAN,
        level: "beginner",
        language: "en",
        updatedAt: stored.updatedAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(403);
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("sends a signed-out visitor's draft save to sign in and saves nothing", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      const stored = await storedDraftOf(clientId);

      // act
      const response = await programs.saveDraft(SIGNED_OUT, clientId, {
        ...NO_TEXTS,
        content: RESHAPED_PLAN,
        level: "beginner",
        language: "en",
        updatedAt: stored.updatedAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
      expect(await programs.draftRowsOf(clientId)).toEqual([stored]);
    });

    it("keeps a signed-in client out of the builder", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await rig.provisionClient();

      // act
      const response = await programs.openBuilder(CLIENT_SESSION, clientId);

      // assert
      expect(response.status).toBe(403);
    });

    it("sends a signed-out visitor from the builder to sign in", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

      // act
      const response = await programs.openBuilder(SIGNED_OUT, clientId);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
    });

    it("sends a signed-out visitor from the client's page to sign in", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.openClientPage(SIGNED_OUT, clientId);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
    });
  });
});

const WEEK_CHANGES = {
  1: { typed: { "row-1-set-1": { weightKg: 60 } } },
  3: {
    typed: { "row-1-set-2": { weightKg: 62.5 } },
    added: [
      {
        id: "row-1-added-1",
        kind: "working",
        start: { reps: { min: 6, max: 8 }, rir: 1 },
      },
    ],
    removed: ["row-1-set-1"],
    switched: ["row-1-set-3"],
  },
};

function mainLiftWithWeekChanges(
  exerciseId: string,
  weekChanges: Record<string, unknown>,
) {
  const working = (id: string) => ({
    id,
    kind: "working",
    start: { reps: { min: 8, max: 10 }, rir: 2 },
  });

  return exerciseRow("row-1", exerciseId, {
    slot: "A",
    startSets: [
      {
        id: "row-1-warm-up",
        kind: "warm-up",
        start: { reps: { min: 8, max: 8 }, rir: 5 },
      },
      working("row-1-set-1"),
      working("row-1-set-2"),
      working("row-1-set-3"),
    ],
    weekChanges,
  });
}

async function filledSession() {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const goblet = await library.createAccepted(COACH_SESSION, GOBLET_SQUAT);
  const splitSquat = await library.createAccepted(COACH_SESSION, SPLIT_SQUAT);
  const dumbbellRow = await library.createAccepted(COACH_SESSION, DUMBBELL_ROW);
  const hipCircles = await library.createAccepted(COACH_SESSION, HIP_CIRCLES);
  const pigeon = await library.createAccepted(COACH_SESSION, PIGEON_STRETCH);

  return {
    rows: [
      exerciseRow("row-1", squat.id, {
        slot: "A",
        tempo: "3-1-1-0",
        substitutions: [goblet.id],
        cues: "Drive through the whole foot.",
        touched: ["tempo"],
      }),
      exerciseRow("row-2", splitSquat.id, { supersetGroup: "superset-1" }),
      exerciseRow("row-3", dumbbellRow.id, { supersetGroup: "superset-1" }),
    ],
    warmUp: [
      { id: "warm-up-1", exerciseId: hipCircles.id, sets: 1, seconds: 45 },
    ],
    coolDown: {
      enabled: false,
      items: [{ id: "cool-down-1", exerciseId: pigeon.id, seconds: 30 }],
    },
  };
}

function submissionAnswering(
  goalAndWeek: Record<string, unknown>,
): OnboardingSubmission {
  const submission = regularSubmission();

  return {
    ...submission,
    answers: {
      ...submission.answers,
      "goal-availability": {
        ...submission.answers["goal-availability"],
        ...goalAndWeek,
      },
    },
  };
}

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_programs_coaching_ended",
    type: "customer.subscription.deleted",
    object: stripeSubscriptionObject({
      status: "canceled",
      ended_at: toUnixSeconds(rig.now()),
    }),
  });

  if (response.status !== 200) {
    throw new Error(`Ending her coaching answered ${response.status}.`);
  }
}

async function saveNutrition(
  clientId: string,
  nutrition: Record<string, unknown>,
): Promise<Response> {
  const { updatedAt } = await storedDraftOf(clientId);

  return programs.saveDraft(COACH_SESSION, clientId, {
    ...NO_TEXTS,
    content: { ...RESHAPED_PLAN, nutrition },
    level: "beginner",
    language: "en",
    updatedAt: updatedAt.toISOString(),
  });
}

type StoredPorridge = Awaited<ReturnType<typeof porridgeStoredBy>>;

type BothLibraries = { own: StoredPorridge; others: StoredPorridge };

/** A porridge and its oats, stored in the library of the coach given. */
async function porridgeStoredBy(coach: AccountSession) {
  const oats = await foods.createAccepted(coach, OATS);
  const porridge = await recipes.createAccepted(coach, porridgeOf(oats.id));

  return { oats, porridge };
}

/** The porridge placed in a meal, and a banana porridge as its alternative. */
async function porridgeWithAlternative() {
  const { banana, oats, porridge } = await programs.mealPlanFilledFromLibrary();
  const alternative = await recipes.createAccepted(COACH_SESSION, {
    ...porridgeOf(banana.id),
    name: "Banana porridge",
  });

  return {
    alternative,
    mealPlan: mealPlanFilledWith([
      {
        ...placedRecipeOf(porridge, [oats]),
        alternatives: [placedRecipeOf(alternative, [banana])],
      },
    ]),
  };
}

/** The porridge placed in a meal, with its servings and its oats changed as given. */
function fittedPorridgeOf(
  { oats, porridge }: StoredPorridge,
  {
    servings,
    ...oatsChanges
  }: { servings?: number; grams?: number; locked?: boolean },
) {
  const recipe = placedRecipeOf(porridge, [oats]);

  return {
    ...recipe,
    ...(servings !== undefined && { servings }),
    ingredients: recipe.ingredients.map((ingredient) => ({
      ...ingredient,
      ...oatsChanges,
    })),
  };
}

/** Ten meals on each of the seven days, each with eight recipes of eight ingredients and the longest instructions. */
function fullWeekOf({ oats, porridge }: StoredPorridge) {
  const recipe = placedRecipeOf(
    {
      ...porridge,
      ingredients: Array.from({ length: 8 }, () => porridge.ingredients).flat(),
      instructions: "ă".repeat(2_000),
    },
    [oats],
  );
  const meals = Array.from({ length: 10 }, (_, index) => ({
    id: `meal-${index}`,
    name: `Meal ${index}`,
    time: `${10 + index}:00`,
  }));

  return {
    meals,
    filledMeals: Object.keys(EMPTY_WEEK).flatMap((day) =>
      meals.map(({ id: mealId }) => ({
        day,
        mealId,
        items: Array.from({ length: 8 }, (_, index) => ({
          ...recipe,
          id: `${day}-${mealId}-${index}`,
        })),
      })),
    ),
  };
}

async function clientAllergicToSesameAndKiwi(): Promise<string> {
  const clientId = await programs.approvedClient(
    ANA_CLIENT,
    submissionReportingAllergies(["Sesame", "kiwi"]),
  );
  await programs.start(clientId, PREFILLED_BEGINNER_SETUP);

  return clientId;
}

/** Writes the row itself: the application refuses to save a draft naming a food of another coach. */
async function storeDraftNamingInstead(
  clientId: string,
  { foodId, replacement }: { foodId: string; replacement: string },
): Promise<void> {
  await suite.postgres.executeSql({
    sql: `update app.program_versions set content = replace(content::text, $2, $3)::jsonb
      where status = 'draft'
        and program_id = (select id from app.programs where client_id = $1)`,
    values: [clientId, foodId, replacement],
  });
}

/** Her draft's nutrition and the coach's nutrition library, as the builder is given them. */
async function openedDraftOf(clientId: string) {
  return pageDataIn<{
    content: { nutrition?: unknown };
    nutritionLibrary: {
      foods: { foodId: string; name: string }[];
      recipes: unknown[];
    };
    clientAllergens: unknown;
    foodAllergens: unknown;
  }>(
    await programs.openBuilderData(COACH_SESSION, clientId),
    BUILDER_PAGE_ROUTE,
  );
}

async function storedDraftOf(clientId: string): Promise<DraftRow> {
  const [draft] = await programs.draftRowsOf(clientId);

  if (!draft) {
    throw new Error("Her program holds no draft.");
  }

  return draft;
}

async function holdClockAfter(instant: Date): Promise<Date> {
  const later = new Date(instant.getTime() + 60_000);
  await rig.holdClock(later);

  return later;
}

async function expectSaved(saving: Promise<Response>): Promise<void> {
  const response = await saving;

  if (response.status !== 200) {
    throw new Error(`Saving her draft answered ${response.status}.`);
  }
}

async function scheduleHerCancellation(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_programs_cancellation_scheduled",
    type: "customer.subscription.updated",
    object: stripeSubscriptionObject({
      cancel_at: toUnixSeconds(PAID_THROUGH),
    }),
    previousAttributes: { cancel_at: null },
  });

  if (response.status !== 200) {
    throw new Error(`Scheduling her cancellation answered ${response.status}.`);
  }
}

async function waitForAWriteBlockedOnTheOpenTransaction(): Promise<void> {
  await expect
    .poll(async () =>
      suite.postgres.countRows({
        tableName: "pg_locks",
        values: [],
        whereClause: "not granted",
      }),
    )
    .toBeGreaterThan(0);
}

function setupCarriedBy(block: StoredBlock) {
  return {
    splitShape: block.split.shape,
    trainingDays: block.trainingDays,
    sessionMinutes: block.targetMinutes,
    dailySteps: block.dailySteps,
  };
}

function sessionNamesOf(block: StoredBlock): string[] {
  return block.sessions.map((session) => session.name);
}

function exerciseRowsOf(block: StoredBlock): unknown[] {
  return block.sessions.flatMap((session) => session.rows);
}

function cardioSessionCountOf(block: StoredBlock): number {
  return block.cardioSessions.length;
}

function cardioExercisesOf(block: StoredBlock): string[] {
  return block.cardioSessions.flatMap((cardio) =>
    cardio.segments.map((segment) => segment.exerciseId),
  );
}

function buildProgramLinkOf(page: string): string | undefined {
  return /<a[^>]*>Build program<\/a>/.exec(page)?.[0];
}

function checkedChoicesOf(page: string): string[] {
  return [
    ...page.matchAll(/<button[^>]*aria-checked="true"[^>]*>([^<]*)</g),
  ].map(([, label = ""]) => label);
}

function checkedEquipmentOf(page: string): string[] {
  return [...page.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)]
    .map(([input]) => input)
    .filter((input) => input.includes('checked=""'))
    .map((input) => /aria-label="([^"]*)"/.exec(input)?.[1] ?? "");
}
