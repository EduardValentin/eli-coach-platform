import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { exerciseEditorPath } from "~/bounded-contexts/programs/exercise-library/public/paths";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "~integration-test-config/exercise-library-journey";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import {
  ANA,
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  beginnerPlan,
  clientSessionOf,
  SIGNED_OUT,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const PUBLIC_APP_URL = "https://localhost:3000";

const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const FRIDAY_NOON = new Date("2026-12-04T12:00:00.000Z");

const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

const VERSION_THREE_STARTED_AT = new Date("2026-12-18T12:00:00.000Z");

const UTC = "UTC";

const DRAFT_ONLY_EXERCISE_NAME = "Romanian deadlift";

const UNUSED_EXERCISE_NAME = "Hip thrust";

const DRAFT_ONLY_EXERCISE: ExerciseFields = {
  ...BACK_SQUAT,
  name: DRAFT_ONLY_EXERCISE_NAME,
  pattern: "hinge",
};

const UNUSED_EXERCISE: ExerciseFields = {
  ...BACK_SQUAT,
  name: UNUSED_EXERCISE_NAME,
  pattern: "hinge",
};

type VersionedClient = { clientId: string; squatId: string };

describe("the coach's program document", () => {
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

  it("serves the published version's document to the coach", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "2",
    );

    // assert
    expect(response.status).toBe(200);
    const visible = await visibleDocument(response);
    expect(/<title>([^<]*)<\/title>/.exec(visible)?.[1]).toBe(
      "Ana&#x27;s training program · Version 2 | Evoa",
    );
    const page = textNodesOf(visible);
    expect(page).toEqual(
      expect.arrayContaining([
        "Version 2",
        "Print or save as PDF",
        "Back to Ana&#x27;s program",
      ]),
    );
  });

  it("links the print stylesheet at an address the server serves", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();
    const page = await visibleDocument(
      await programs.openCoachDocument(COACH_SESSION, clientId, "2"),
    );
    const [, stylesheet = ""] =
      /<link rel="stylesheet" href="([^"]*program-document[^"]*\.css)"/.exec(
        page,
      ) ?? [];

    // act
    const response = await suite.request(new Request(suite.url(stylesheet)));

    // assert
    expect(stylesheet).toMatch(/^\/assets\//);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("@page");
  });

  it("serves a superseded version's document", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "1",
    );

    // assert
    expect(response.status).toBe(200);
    expect(textNodesOf(await visibleDocument(response))).toContain("Version 1");
  });

  it("serves a client's document after her coaching has ended", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();
    await endHerCoaching();

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "2",
    );

    // assert
    expect(response.status).toBe(200);
    expect(textNodesOf(await visibleDocument(response))).toContain("Version 2");
  });

  it("answers 404 for a draft's number, with its page and nothing of the draft", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "3",
    );

    // assert
    expect(response.status).toBe(404);
    const body = await response.text();
    expect(body).toContain("A draft gets its document when you publish it");
    expect(body).toContain(
      "Version 3 is still a draft. Publish it and its document is ready to print.",
    );
    expect(body).not.toContain(DRAFT_ONLY_EXERCISE_NAME);
  });

  it.each([
    "9",
    "0",
    "-1",
    "1.5",
    "01",
    "1e1",
    "abc",
    "%20",
    "99999999999999999999",
  ])(
    "answers 404 and This version isn't available for the version %s",
    async (version) => {
      // arrange
      const { clientId } = await clientWithThreeVersions();

      // act
      const response = await programs.openCoachDocument(
        COACH_SESSION,
        clientId,
        version,
      );

      // assert
      expect(response.status).toBe(404);
      expect(textNodesOf(await visibleDocument(response))).toEqual(
        expect.arrayContaining([
          "This version isn&#x27;t available",
          "Go to Ana&#x27;s program",
        ]),
      );
    },
  );

  it("answers 404 for a client without a program, while her program page says she has none yet", async () => {
    // arrange
    const clientId = await programs.approvedClient(clientSessionOf(ANA));

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "1",
    );
    const programPage = await programs.openProgramPage(COACH_SESSION, clientId);

    // assert
    expect(response.status).toBe(404);
    expect(textNodesOf(await visibleDocument(response))).toEqual(
      expect.arrayContaining([
        "This version isn&#x27;t available",
        "Back to Ana&#x27;s program",
        "Go to Ana&#x27;s program",
      ]),
    );
    const page = textNodesOf(await visibleDocument(programPage));
    expect(programPage.status).toBe(200);
    expect(page).toContain("No program yet");
    expect(page).not.toContain("Client not found");
  });

  it("answers as the program page does for a client that does not exist", async () => {
    // arrange
    const programPage = await programs.openProgramPage(
      COACH_SESSION,
      UNKNOWN_CLIENT_ID,
    );

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      UNKNOWN_CLIENT_ID,
      "1",
    );

    // assert
    expect(response.status).toBe(programPage.status);
    expect(textNodesOf(await visibleDocument(programPage))).toContain(
      "Client not found",
    );
    const page = textNodesOf(await visibleDocument(response));
    expect(page).toEqual(
      expect.arrayContaining(["Client not found", "Back to clients"]),
    );
  });

  it("sends a signed-out visitor to sign in", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();
    const programPage = await programs.openProgramPage(SIGNED_OUT, clientId);

    // act
    const response = await programs.openCoachDocument(
      SIGNED_OUT,
      clientId,
      "2",
    );

    // assert
    expect(response.status).toBe(programPage.status);
    expect(signInAddressOf(response)).toBe(signInAddressOf(programPage));
    expect(signInAddressOf(response)).toContain("/sign-in");
  });

  it("refuses a client account as every coach page does", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();
    await rig.provisionClient();
    const programPage = await programs.openProgramPage(
      CLIENT_SESSION,
      clientId,
    );

    // act
    const response = await programs.openCoachDocument(
      CLIENT_SESSION,
      clientId,
      "2",
    );

    // assert
    expect(response.status).toBe(programPage.status);
    expect(response.status).toBe(403);
  });

  it("holds only the exercises that version uses", async () => {
    // arrange
    const { clientId } = await clientWithThreeVersions();
    await library.createAccepted(COACH_SESSION, UNUSED_EXERCISE);

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "2",
    );

    // assert
    const body = await response.text();
    expect(body).toContain(BACK_SQUAT.name);
    expect(body).not.toContain(UNUSED_EXERCISE_NAME);
    expect(body).not.toContain(DRAFT_ONLY_EXERCISE_NAME);
  });

  it("builds exercise links from the app's public address", async () => {
    // arrange
    const { clientId, squatId } = await clientWithThreeVersions();

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "2",
    );

    // assert
    expect(await visibleDocument(response)).toContain(
      `href="${PUBLIC_APP_URL}${exerciseEditorPath(squatId)}"`,
    );
  });
});

/** Version 1 superseded, version 2 published unchanged in the same week, and version 3 a draft that uses an exercise neither published version does. */
async function clientWithThreeVersions(): Promise<VersionedClient> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.beginnerPlanPublishedOn(
    FRIDAY_NOON,
    beginnerPlan(squat.id),
  );
  await rig.holdClock(VERSION_TWO_STARTED_AT);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
  await rig.holdClock(VERSION_THREE_STARTED_AT);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  const draftOnly = await library.createAccepted(
    COACH_SESSION,
    DRAFT_ONLY_EXERCISE,
  );
  await programs.saveOverStoredDraft(clientId, beginnerPlan(draftOnly.id));

  return { clientId, squatId: squat.id };
}

function signInAddressOf(response: Response): string {
  const location = new URL(response.headers.get("location") ?? "");

  return `${location.origin}${location.pathname}`;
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

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_program_document_coaching_ended",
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
