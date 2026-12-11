import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "~integration-test-config/exercise-library-journey";
import {
  COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  exerciseRow,
  planBlock,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_dashboard_ana",
  subjectId: "user_dashboard_ana",
};

const MARIA_CLIENT: AccountSession = {
  sessionId: "sess_dashboard_maria",
  subjectId: "user_dashboard_maria",
};

const MARIA: Visitor = {
  email: "maria.dashboard@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const DASHBOARD = "/client";
const APPROVED_LABEL = "Your answers are approved";
const READY_LABEL = "Your program is ready";
const SEE_MY_PROGRAM = "See my program";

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

describe("her dashboard", () => {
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

  it("shows her status card and no way to a program before the coach publishes", async () => {
    // arrange
    await programs.approvedClient(ANA_CLIENT);

    // act
    const response = await rig.requestAs(ANA_CLIENT, DASHBOARD);

    // assert
    expect(response.status).toBe(200);
    const page = textNodesOf(await visibleDocument(response));
    expect(page).toContain(APPROVED_LABEL);
    expect(page).not.toContain(READY_LABEL);
    expect(page).not.toContain(SEE_MY_PROGRAM);
  });

  it("tells her the program is ready and leads her to it once the coach publishes", async () => {
    // arrange
    const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
    await programs.publishedReadingClient(ANA_CLIENT, planWith(squat.id));

    // act
    const response = await rig.requestAs(ANA_CLIENT, DASHBOARD);

    // assert
    expect(response.status).toBe(200);
    const document = await visibleDocument(response);
    const page = textNodesOf(document);
    expect(page).toEqual(expect.arrayContaining([READY_LABEL, SEE_MY_PROGRAM]));
    expect(page).not.toContain(APPROVED_LABEL);
    expect(document).toContain('href="/client/program"');
  });

  it("leaves another client's dashboard without the ready card", async () => {
    // arrange
    const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
    await programs.publishedReadingClient(ANA_CLIENT, planWith(squat.id));
    await programs.approvedClient(MARIA_CLIENT, undefined, {
      visitor: MARIA,
      purchase: SECOND_PURCHASE,
    });

    // act
    const response = await rig.requestAs(MARIA_CLIENT, DASHBOARD);

    // assert
    expect(response.status).toBe(200);
    const page = textNodesOf(await visibleDocument(response));
    expect(page).toContain(APPROVED_LABEL);
    expect(page).not.toContain(READY_LABEL);
    expect(page).not.toContain(SEE_MY_PROGRAM);
  });
});

function planWith(exerciseId: string) {
  const block = (id: string, type: string, weeks: number) =>
    planBlock({
      id,
      type,
      weeks,
      rows: [exerciseRow(`${id}-row`, exerciseId, { slot: "A" })],
      days: { tue: { kind: "session", sessionId: `${id}-a` } },
    });

  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: {
      blocks: [
        block("block", "foundation", 4),
        block("block-2", "hypertrophy", 6),
        block("block-3", "deload", 1),
      ],
    },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}
