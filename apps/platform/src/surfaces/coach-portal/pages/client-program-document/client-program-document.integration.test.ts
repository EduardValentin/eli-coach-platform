import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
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
  beginnerPlanWith,
  clientSessionOf,
  PREFILLED_BEGINNER_SETUP,
  SIGNED_OUT,
  TrainingProgramsJourney,
  VERSION_ONE_WORDS,
  VERSION_TWO_WORDS,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";
import { standardGuideLines } from "~test-support/standard-texts";

const STANDARD_WARM_UP_LINE = standardGuideLines("warmUp", "en").at(-1);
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

  it("serves a Romanian program's document to the coach in Romanian, and keeps version 1 in Romanian once version 2 is published", async () => {
    // arrange
    const clientId = await romanianClientWithVersionOne();
    await rig.holdClock(VERSION_TWO_STARTED_AT);
    await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
    await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

    // act
    const versionOne = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "1",
    );
    const versionTwo = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "2",
    );

    // assert
    const wording = documentWordingOf("ro");
    const english = documentWordingOf("en");
    const first = await visibleDocument(versionOne);
    const second = await visibleDocument(versionTwo);
    expect(versionOne.status).toBe(200);
    expect(first).toMatch(/<article[^>]*lang="ro"/);
    expect(pageText(first)).toContain(wording.glance.heading);
    expect(pageText(first)).toContain(wording.readingGuide.heading);
    expect(pageText(first)).toContain(wording.dates.months[11]);
    expect(pageText(first)).toContain("RIR");
    expect(pageText(first)).not.toContain(english.glance.heading);
    expect(pageText(first)).not.toContain(english.glance.backLink);
    expect(textNodesOf(first)).toContain("Back to Ana&#x27;s program");
    expect(pageText(second)).toContain(wording.glance.heading);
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

  it("holds the version's own focus, note, block intro, warm-up and progression", async () => {
    // arrange
    const { clientId } = await clientWithWrittenVersionOne();

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "1",
    );

    // assert
    expect(response.status).toBe(200);
    const page = pageText(await visibleDocument(response));
    expect(page).toContain("Squat your bodyweight by spring.");
    expect(page).toContain("Welcome aboard, we start gently.");
    expect(page).toContain("Laying the groundwork");
    expect(page).toContain("Technique comes before load.");
    expect(page).toContain("Ten minutes on the rower first.");
    expect(page).toContain("Add one rep a week.");
    expect(page).not.toContain(STANDARD_WARM_UP_LINE);
  });

  it("holds nothing of the texts in a later version's draft", async () => {
    // arrange
    const { clientId, squatId } = await clientWithWrittenVersionOne();
    await startVersionTwoWith(clientId, squatId);

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "1",
    );

    // assert
    expect(response.status).toBe(200);
    const page = pageText(await visibleDocument(response));
    expect(page).toContain("Squat your bodyweight by spring.");
    expect(page).toContain("Ten minutes on the rower first.");
    expect(page).not.toContain("Hold your form under heavier load.");
    expect(page).not.toContain("Fifteen minutes on the bike first.");
    expect(page).not.toContain("Squats moved to Friday.");
  });

  it("holds a published version 2's change note and legend, and version 1's own legend with no note", async () => {
    // arrange
    const { clientId, squatId } = await clientWithWrittenVersionOne();
    await startVersionTwoWith(clientId, squatId);
    await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

    // act
    const versionTwo = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "2",
    );
    const versionOne = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "1",
    );

    // assert
    const second = pageText(await visibleDocument(versionTwo));
    expect(second).toContain("What changed:");
    expect(second).toContain("Squats moved to Friday.");
    expect(second).toContain("now counted slowly.");
    const first = pageText(await visibleDocument(versionOne));
    expect(first).toContain("how many to do.");
    expect(first).not.toContain("now counted slowly.");
    expect(first).not.toContain("What changed:");
    expect(first).not.toContain("Squats moved to Friday.");
  });

  it("reads the standard wording for a version made without guide texts", async () => {
    // arrange
    const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
    const clientId = await programs.approvedClient(CLIENT_SESSION);
    await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
    await programs.saveOverStoredDraft(
      clientId,
      beginnerPlanWith(squat.id, VERSION_ONE_WORDS),
      VERSION_ONE_WORDS.texts,
    );
    await programs.storeDraftWithoutGuideTexts(clientId);
    await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

    // act
    const response = await programs.openCoachDocument(
      COACH_SESSION,
      clientId,
      "1",
    );

    // assert
    expect(response.status).toBe(200);
    const page = pageText(await visibleDocument(response));
    expect(page).toContain(STANDARD_WARM_UP_LINE);
    expect(page).not.toContain("Ten minutes on the rower first.");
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

/** A Romanian program for Ana, published as version 1 at Friday noon with the standard guide texts. */
async function romanianClientWithVersionOne(): Promise<string> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.approvedClient(CLIENT_SESSION);
  await rig.holdClock(FRIDAY_NOON);
  await programs.start(clientId, {
    ...PREFILLED_BEGINNER_SETUP,
    language: "ro",
  });
  await programs.saveOverStoredDraft(clientId, beginnerPlan(squat.id));
  await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

  return clientId;
}

/** Version 1 published with her own words and texts. */
async function clientWithWrittenVersionOne(): Promise<VersionedClient> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.beginnerPlanPublishedOn(
    FRIDAY_NOON,
    beginnerPlanWith(squat.id, VERSION_ONE_WORDS),
    VERSION_ONE_WORDS.texts,
  );

  return { clientId, squatId: squat.id };
}

/** A version 2 draft that holds other texts than version 1's. */
async function startVersionTwoWith(
  clientId: string,
  squatId: string,
): Promise<void> {
  await rig.holdClock(VERSION_TWO_STARTED_AT);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  await programs.saveOverStoredDraft(
    clientId,
    beginnerPlanWith(squatId, VERSION_TWO_WORDS),
    VERSION_TWO_WORDS.texts,
  );
}

function pageText(page: string): string {
  return textNodesOf(page).join(" ").replaceAll("&#x27;", "'");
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
