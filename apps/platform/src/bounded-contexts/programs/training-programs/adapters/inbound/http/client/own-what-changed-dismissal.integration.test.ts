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
} from "~integration-test-config/platform-rig";
import {
  ANA,
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  beginnerPlan,
  beginnerPlanWith,
  clientSessionOf,
  SIGNED_OUT,
  TrainingProgramsJourney,
  VERSION_ONE_WORDS,
  VERSION_TWO_WORDS,
} from "~integration-test-config/training-programs-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_OWN = clientSessionOf(ANA);

const MARIA: Visitor = {
  email: "maria.dismissal@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const MARIA_OWN = clientSessionOf(MARIA);

const VERSION_ONE_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");
const DECEMBER_17 = new Date("2026-12-17T12:00:00.000Z");
const DECEMBER_18 = new Date("2026-12-18T12:00:00.000Z");

const UTC = "UTC";

const DISMISSAL_ADDRESS =
  "/api/client/program/versions/2/what-changed-dismissal";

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

describe("dismissing what changed in a published version", () => {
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

  it("stores her dismissal of her published version", async () => {
    // arrange
    const { clientId } = await anaWithVersionTwo();
    await rig.holdClock(DECEMBER_17);

    // act
    const response = await programs.dismissWhatChanged(ANA_OWN, "2");

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "dismissed" });
    expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([
      { versionNumber: 2, dismissedAt: DECEMBER_17 },
    ]);
  });

  it("answers a second dismissal the same and keeps one row with the first moment", async () => {
    // arrange
    const { clientId } = await anaWithVersionTwo();
    await rig.holdClock(DECEMBER_17);
    const first = await programs.dismissWhatChanged(ANA_OWN, "2");
    await rig.holdClock(DECEMBER_18);

    // act
    const second = await programs.dismissWhatChanged(ANA_OWN, "2");

    // assert
    expect(second.status).toBe(first.status);
    expect(await second.json()).toEqual(await first.json());
    expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([
      { versionNumber: 2, dismissedAt: DECEMBER_17 },
    ]);
  });

  it("leaves the version's row exactly as it was", async () => {
    // arrange
    const { clientId } = await anaWithVersionTwo();
    const before = await programs.versionStampsOf(clientId);
    await rig.holdClock(DECEMBER_17);

    // act
    await programs.dismissWhatChanged(ANA_OWN, "2");

    // assert
    const after = await programs.versionStampsOf(clientId);
    expect(after).toEqual(before);
  });

  it("answers a draft's number and a missing number alike and stores nothing", async () => {
    // arrange
    const { clientId } = await anaWithVersionTwo();
    await rig.holdClock(DECEMBER_18);
    expect((await programs.startVersion(clientId, COACH_SESSION)).status).toBe(
      200,
    );

    // act
    const draft = await programs.dismissWhatChanged(ANA_OWN, "3");
    const missing = await programs.dismissWhatChanged(ANA_OWN, "9");

    // assert
    expect(draft.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await draft.text()).toBe(await missing.text());
    expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([]);
  });

  it.each(["0", "02", "1.5", "-1", "9999999", "abc"])(
    "answers 404 for the version %s and stores nothing",
    async (version) => {
      // arrange
      const { clientId } = await anaWithVersionTwo();

      // act
      const response = await programs.dismissWhatChanged(ANA_OWN, version);

      // assert
      expect(response.status).toBe(404);
      expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([]);
    },
  );

  it("refuses a coach account and stores nothing", async () => {
    // arrange
    const { clientId } = await anaWithVersionTwo();

    // act
    const response = await programs.dismissWhatChanged(COACH_SESSION, "2");

    // assert
    expect(response.status).toBe(403);
    expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([]);
  });

  it("sends a signed-out visitor to sign in and stores nothing", async () => {
    // arrange
    const { clientId } = await anaWithVersionTwo();

    // act
    const response = await programs.dismissWhatChanged(SIGNED_OUT, "2");

    // assert
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain("/sign-in");
    expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([]);
  });

  it("keeps another client's dismissal out of her program", async () => {
    // arrange
    const { clientId: anasClientId, squatId } = await anaWithVersionTwo();
    const mariasClientId = await programs.publishedReadingClient(
      MARIA_OWN,
      beginnerPlan(squatId),
      { visitor: MARIA, purchase: SECOND_PURCHASE },
    );
    await rig.holdClock(DECEMBER_17);

    // act
    const response = await programs.dismissWhatChanged(MARIA_OWN, "1");

    // assert
    expect(response.status).toBe(200);
    expect(await programs.whatChangedDismissalRowsOf(mariasClientId)).toEqual([
      { versionNumber: 1, dismissedAt: DECEMBER_17 },
    ]);
    expect(await programs.whatChangedDismissalRowsOf(anasClientId)).toEqual([]);
  });

  it.each([
    ["a cross-site page", { "Sec-Fetch-Site": "cross-site" }],
    ["a same-site page on another origin", { "Sec-Fetch-Site": "same-site" }],
    [
      "a foreign origin with no fetch metadata",
      { Origin: "https://evil.example" },
    ],
  ])(
    "refuses a dismissal sent from %s and stores nothing",
    async (_sender, headers) => {
      // arrange
      const { clientId } = await anaWithVersionTwo();

      // act
      const response = await rig.requestAs(ANA_OWN, DISMISSAL_ADDRESS, {
        method: "POST",
        headers,
      });

      // assert
      expect(response.status).toBe(403);
      expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([]);
    },
  );

  it.each(["GET", "PUT", "PATCH", "DELETE"])(
    "answers a %s with 405 and stores nothing",
    async (method) => {
      // arrange
      const { clientId } = await anaWithVersionTwo();

      // act
      const response = await rig.requestAs(ANA_OWN, DISMISSAL_ADDRESS, {
        method,
      });

      // assert
      expect(response.status).toBe(405);
      expect(await programs.whatChangedDismissalRowsOf(clientId)).toEqual([]);
    },
  );
});

/** Ana's version 1 published, then her version 2 with a change note published. */
async function anaWithVersionTwo(): Promise<{
  clientId: string;
  squatId: string;
}> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.beginnerPlanPublishedOn(
    VERSION_ONE_PUBLISHED_AT,
    beginnerPlanWith(squat.id, VERSION_ONE_WORDS),
    VERSION_ONE_WORDS.texts,
  );
  await rig.holdClock(VERSION_TWO_STARTED_AT);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  await programs.saveOverStoredDraft(
    clientId,
    beginnerPlanWith(squat.id, VERSION_TWO_WORDS),
    VERSION_TWO_WORDS.texts,
  );
  await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

  return { clientId, squatId: squat.id };
}

async function expectStatus(
  pending: Promise<Response>,
  status: number,
): Promise<void> {
  const response = await pending;

  if (response.status !== status) {
    throw new Error(
      `Expected ${status}, answered ${response.status}: ${await response.text()}`,
    );
  }
}
