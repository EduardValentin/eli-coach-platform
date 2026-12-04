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
import {
  ClientOnboardingJourney,
  completeAnswers,
  givenConsents,
  REGULAR_LAST_PERIOD_START,
  type OnboardingSubmission,
} from "~integration-test-config/client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "~integration-test-config/exercise-library-journey";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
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
  exerciseRow,
  programBuilderPage,
  programPage,
  SIGNED_OUT,
  TrainingProgramsJourney,
  type ProgramSetupRequest,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_program_page_client",
  subjectId: "user_program_page_client",
};

const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const FRIDAY_NOON = new Date("2026-12-04T12:00:00.000Z");

const SETUP: ProgramSetupRequest = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Full gym", "Dumbbells"],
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

const REST_WEEK = {
  mon: { kind: "rest" },
  tue: { kind: "rest" },
  wed: { kind: "rest" },
  thu: { kind: "rest" },
  fri: { kind: "rest" },
  sat: { kind: "rest" },
  sun: { kind: "rest" },
};

function block(id: string, type: string, weeks: number, rows: unknown[]) {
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
    calendar: {
      ...REST_WEEK,
      tue: { kind: "session", sessionId: `${id}-a` },
    },
    sessions: [
      {
        id: `${id}-a`,
        originId: `${id}-a`,
        name: "Full Body A",
        warmUp: { items: [] },
        coolDown: { enabled: false, items: [] },
        rows,
      },
    ],
    cardioSessions: [],
    dailySteps: 8000,
    missedDayNote: "",
  };
}

/** The beginner plan: Foundation for 4 weeks, Hypertrophy for 6, then a one-week Deload, 11 weeks in all. */
function beginnerPlan(exerciseId: string) {
  const rows = (id: string) => [
    exerciseRow(`${id}-row`, exerciseId, { slot: "A" }),
  ];

  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: {
      blocks: [
        block("block-1", "foundation", 4, rows("block-1")),
        block("block-2", "hypertrophy", 6, rows("block-2")),
        block("block-3", "deload", 1, rows("block-3")),
      ],
    },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

function submissionWithCheckInDay(checkInDay: string): OnboardingSubmission {
  const answers = completeAnswers(REGULAR_LAST_PERIOD_START);

  return {
    answers: {
      ...answers,
      "nutrition-lifestyle": { ...answers["nutrition-lifestyle"], checkInDay },
    },
    consents: givenConsents(),
  };
}

describe("the coach's program page", () => {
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

  describe("once version 1 is published", () => {
    it("reads week 1 of 11 ending 18 February, her next form day and the version, on the day of a publish at noon UTC on Friday 4 December 2026", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toEqual(
        expect.arrayContaining([
          "Program",
          "Version 1 · published 4 December",
          "Plan",
          "Week 1 of 11",
          "ends 18 February",
          "Next check-in form",
          "Mon 21 Dec",
          "in 17 days",
          "Versions",
          "Published",
          "4 December",
        ]),
      );
    });

    it.each([
      ["2026-12-10T23:59:00.000Z", "Week 1 of 11"],
      ["2026-12-11T00:00:00.000Z", "Week 2 of 11"],
    ])(
      "reads the week by the server's clock: at %s it is %s",
      async (instant, week) => {
        // arrange
        const clientId = await clientPublishedAt(FRIDAY_NOON);
        await rig.holdClock(new Date(instant));

        // act
        const page = await programPageTexts(clientId);

        // assert
        expect(page).toContain(week);
      },
    );

    it("says the plan ended on its last day, with no next form day, after it", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);
      await rig.holdClock(new Date("2027-02-19T12:00:00.000Z"));

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("Ended 18 February");
      expect(page).not.toContain("ends 18 February");
      expect(page).not.toContain("Next check-in form");
    });

    it.each([
      ["Monday", "Mon 21 Dec", "in 17 days", "on Mondays"],
      ["Friday", "Fri 18 Dec", "in 14 days", "on Fridays"],
      ["Thursday", "Thu 24 Dec", "in 20 days", "on Thursdays"],
    ])(
      "dates her form days by her preferred %s",
      async (checkInDay, formDay, inDays, keyed) => {
        // arrange
        const clientId = await clientPublishedAt(
          FRIDAY_NOON,
          submissionWithCheckInDay(checkInDay),
        );

        // act
        const page = await programPageTexts(clientId);

        // assert
        expect(page).toEqual(expect.arrayContaining([formDay, inDays]));
        expect(page).toContain(`Check-in form day, every two weeks, ${keyed}`);
      },
    );

    it("dates her form days on Mondays when she has no preferred day", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);
      await programs.forgetPreferredCheckInDay(clientId);

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toEqual(
        expect.arrayContaining([
          "Mon 21 Dec",
          "Check-in form day, every two weeks, on Mondays",
        ]),
      );
    });

    it("says today on her form day", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);
      await rig.holdClock(new Date("2026-12-21T09:00:00.000Z"));

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toEqual(
        expect.arrayContaining(["Week 3 of 11", "Mon 21 Dec", "today"]),
      );
    });

    it("shows the same summary on her client page, with the way to the program page", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const page = await visibleDocument(
        await programs.openClientPage(COACH_SESSION, clientId),
      );

      // assert
      expect(textNodesOf(page)).toEqual(
        expect.arrayContaining([
          "Week 1 of 11",
          "ends 18 February",
          "Mon 21 Dec",
          "in 17 days",
          "Version 1",
          "published 4 December",
          "View program",
        ]),
      );
      expect(page).toContain(`href="${programPage(clientId)}"`);
    });

    it("leads the builder's and the setup's addresses to the program page", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const builder = await programs.openBuilder(COACH_SESSION, clientId);
      const setup = await programs.openSetup(COACH_SESSION, clientId);
      const afterSetup = await programs.openBuilder(COACH_SESSION, clientId);

      // assert
      expect(builder.status).toBe(302);
      expect(builder.headers.get("location")).toBe(programPage(clientId));
      expect(setup.status).toBe(302);
      expect(setup.headers.get("location")).toBe(programBuilderPage(clientId));
      expect(afterSetup.headers.get("location")).toBe(programPage(clientId));
    });
  });

  describe("before the first publication", () => {
    it("says no version is published yet and promises she sees it once it is", async () => {
      // arrange
      const clientId = await clientWithDraft();

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toEqual(
        expect.arrayContaining([
          "No published version yet",
          "Version 1 is a draft. Ana sees her program once you publish it.",
          "Continue draft",
        ]),
      );
      expect(page).not.toContain("Versions");
    });

    it("says her coaching has ended in place of the promise once it has", async () => {
      // arrange
      const clientId = await clientWithDraft();
      await endHerCoaching();

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("Version 1 is a draft. Her coaching has ended.");
    });
  });

  describe("access", () => {
    it("answers client not found for a known client who has no program", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.openProgramPage(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(404);
      expect(textNodesOf(await visibleDocument(response))).toContain(
        "Client not found",
      );
    });

    it.each([
      ["a client no one paid for", UNKNOWN_CLIENT_ID],
      ["an id that is not one", "not-a-client-id"],
    ])("answers client not found for %s", async (_case, clientId) => {
      // act
      const response = await programs.openProgramPage(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(404);
      expect(textNodesOf(await visibleDocument(response))).toContain(
        "Client not found",
      );
    });

    it("refuses a signed-in client and sends a signed-out visitor to sign in", async () => {
      // arrange
      const clientId = await clientWithDraft();
      await rig.provisionClient();

      // act
      const refused = await programs.openProgramPage(CLIENT_SESSION, clientId);
      const visitor = await programs.openProgramPage(SIGNED_OUT, clientId);

      // assert
      expect(refused.status).toBe(403);
      expect(visitor.status).toBe(302);
      expect(visitor.headers.get("location")).toContain("/sign-in");
    });
  });
});

async function clientWithDraft(
  submission?: OnboardingSubmission,
): Promise<string> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.approvedClient(ANA_CLIENT, submission);
  await programs.start(clientId, SETUP);
  await programs.saveOverStoredDraft(clientId, beginnerPlan(squat.id));

  return clientId;
}

async function clientPublishedAt(
  instant: Date,
  submission?: OnboardingSubmission,
): Promise<string> {
  const clientId = await clientWithDraft(submission);
  await rig.holdClock(instant);
  const [draft] = await programs.draftRowsOf(clientId);

  if (!draft) {
    throw new Error("Her program holds no draft to publish.");
  }

  const response = await programs.publish(COACH_SESSION, clientId, {
    updatedAt: draft.updatedAt.toISOString(),
    timeZone: "Europe/London",
  });

  if (response.status !== 200) {
    throw new Error(
      `Publishing her draft answered ${response.status}: ${await response.text()}`,
    );
  }

  return clientId;
}

async function programPageTexts(clientId: string): Promise<string[]> {
  const response = await programs.openProgramPage(COACH_SESSION, clientId);

  if (response.status !== 200) {
    throw new Error(`Her program page answered ${response.status}.`);
  }

  return textNodesOf(await visibleDocument(response));
}

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_program_page_coaching_ended",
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
