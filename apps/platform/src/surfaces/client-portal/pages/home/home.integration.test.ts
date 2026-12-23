import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import { CheckInFormsJourney } from "~integration-test-config/check-in-forms-journey";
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
  ANA,
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  clientSessionOf,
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
const forms = new CheckInFormsJourney(rig);

const ANA_OWN = clientSessionOf(ANA);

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

  describe("a due check-in form", () => {
    const FORM_DUE_LINE = "Your check-in form is due";
    const DAY_ONE = new Date("2026-12-04T12:00:00.000Z");
    const THE_13TH_DAY = new Date("2026-12-17T12:00:00.000Z");
    const THE_14TH_DAY = new Date("2026-12-18T12:00:00.000Z");

    async function dashboardOf(client: AccountSession): Promise<string> {
      return visibleDocument(await rig.requestAs(client, DASHBOARD));
    }

    it("is said from the 14th day after day 1 and leads to the form", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(DAY_ONE);

      // act
      await rig.holdClock(THE_13TH_DAY);
      const onThe13thDay = await dashboardOf(ANA_OWN);
      await rig.holdClock(THE_14TH_DAY);
      const onThe14thDay = await dashboardOf(ANA_OWN);

      // assert
      expect(textNodesOf(onThe13thDay)).toContain(READY_LABEL);
      expect(onThe13thDay).not.toContain(FORM_DUE_LINE);
      expect(textNodesOf(onThe14thDay)).toContain(FORM_DUE_LINE);
      expect(onThe14thDay).toContain(`href="${CLIENT_CHECK_IN_FORM_PATH}"`);
    });

    it("is no longer said once she sends it", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(DAY_ONE);
      await rig.holdClock(THE_14TH_DAY);
      const sent = await forms.send(ANA_OWN, forms.validSend());

      // act
      const page = await dashboardOf(ANA_OWN);

      // assert
      expect(sent.status).toBe(200);
      expect(textNodesOf(page)).toContain(READY_LABEL);
      expect(page).not.toContain(FORM_DUE_LINE);
    });

    it("is not said before her program is published", async () => {
      // arrange
      await programs.approvedClient(ANA_CLIENT);

      // act
      const page = await dashboardOf(ANA_CLIENT);

      // assert
      expect(textNodesOf(page)).toContain(APPROVED_LABEL);
      expect(page).not.toContain(FORM_DUE_LINE);
    });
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
