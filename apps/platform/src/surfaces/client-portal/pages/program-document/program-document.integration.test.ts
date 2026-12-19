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
import { ownExercisePath } from "~/bounded-contexts/programs/training-programs/public/paths";
import { guideText } from "~/bounded-contexts/programs/training-programs/public/program-editing";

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
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import {
  ANA,
  FIRST_PURCHASE,
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  beginnerPlan,
  beginnerPlanWith,
  clientSessionOf,
  type DraftTexts,
  NO_TEXTS,
  PREFILLED_BEGINNER_SETUP,
  SIGNED_OUT,
  TrainingProgramsJourney,
  VERSION_ONE_WORDS,
  VERSION_TWO_WORDS,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";
import { standardGuideLines } from "~test-support/standard-texts";

const STANDARD_WARM_UP_LINE = standardGuideLines("warmUp", "en").at(-1);
const ROMANIAN_RIR_TERM = standardGuideLines("legend", "ro")
  .map((line) => /^RIR \d/.exec(line)?.[0])
  .find((term) => term !== undefined);
const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_OWN = clientSessionOf(ANA);

const MARIA: Visitor = {
  email: "maria.own-program-document@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const MARIA_OWN: AccountSession = {
  sessionId: "sess_own_program_document_maria",
  subjectId: "user_own_program_document_maria",
};

const PUBLIC_APP_URL = "https://localhost:3000";

const FRIDAY_NOON = new Date("2026-12-04T12:00:00.000Z");

const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

const VERSION_THREE_STARTED_AT = new Date("2026-12-18T12:00:00.000Z");

const LATE_ON_3_JANUARY = new Date("2027-01-03T22:30:00.000Z");

const UTC = "UTC";

const ON_ITS_WAY = "Your program is on its way";

const PUTTING_IT_TOGETHER = "Eli is putting your program together.";

const NOT_AVAILABLE = "This version isn't available";

const DRAFT_ONLY_EXERCISE_NAME = "Romanian deadlift";

const UNUSED_EXERCISE_NAME = "Hip thrust";

const MARIAS_EXERCISE_NAME = "Maria's press";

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

const MARIAS_EXERCISE: ExerciseFields = {
  ...BACK_SQUAT,
  name: MARIAS_EXERCISE_NAME,
  pattern: "horizontal-push",
};

describe("her program document", () => {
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

  it("serves her published version at the address without a number", async () => {
    // arrange
    await anaWithThreeVersions();

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const visible = await visibleDocument(response);
    expect(titleOf(visible)).toBe("Ana's training program · Version 2 | Evoa");
    const page = pageText(visible);
    expect(page).toContain("Version 2 ·");
    expect(page).toContain("Print or save as PDF");
    expect(page).toContain("Back to your program");
  });

  it("serves a Romanian program's document in Romanian, with its key terms and the portal's controls in English", async () => {
    // arrange
    await anaWithRomanianVersionOne();

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    const wording = documentWordingOf("ro");
    const english = documentWordingOf("en");
    const visible = await visibleDocument(response);
    const page = pageText(visible);
    expect(response.status).toBe(200);
    expect(visible).toMatch(/<article[^>]*lang="ro"/);
    expect(titleOf(visible)).toBe(
      `${wording.title.standardFor("Ana")} · ${wording.title.version(1)} | Evoa`,
    );
    expect(page).toContain(wording.glance.heading);
    expect(page).toContain(wording.readingGuide.heading);
    expect(page).toContain(wording.dates.months[11]);
    expect(page).toContain("RIR");
    expect(page).not.toContain(english.glance.heading);
    expect(page).not.toContain(english.readingGuide.heading);
    expect(page).not.toContain(english.glance.backLink);
    expect(page).toContain("Print or save as PDF");
    expect(textNodesOf(visible)).toContain("Back to your program");
  });

  it("prints a Romanian program's English standard texts as they are", async () => {
    // arrange
    await anaWithRomanianVersionOne({
      guideTexts: {
        warmUp: guideText({ guideTexts: {}, language: "en" }, "warmUp"),
      },
      changeNote: "",
    });

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    expect(pageText(await visibleDocument(response))).toContain(
      STANDARD_WARM_UP_LINE,
    );
  });

  it("serves a superseded version by its number", async () => {
    // arrange
    await anaWithThreeVersions();

    // act
    const response = await programs.openOwnDocument(ANA_OWN, "1");

    // assert
    expect(response.status).toBe(200);
    expect(pageText(await visibleDocument(response))).toContain("Version 1 ·");
  });

  it("dates a version published late in the evening on its UTC day, with no word for today", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(LATE_ON_3_JANUARY);

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const visible = await visibleDocument(response);
    expect(pageText(visible)).toContain("published 3 January 2027");
    expect(
      textNodesOf(visible).filter((text) => text.toLowerCase() === "today"),
    ).toEqual([]);
  });

  it("shows each of two clients only her own document", async () => {
    // arrange
    await anaWithThreeVersions();
    const press = await library.createAccepted(COACH_SESSION, MARIAS_EXERCISE);
    await programs.publishedReadingClient(MARIA_OWN, beginnerPlan(press.id), {
      visitor: MARIA,
      purchase: SECOND_PURCHASE,
    });

    // act
    const anas = await (await programs.openOwnDocument(ANA_OWN)).text();
    const marias = await (await programs.openOwnDocument(MARIA_OWN)).text();

    // assert
    expect(anas).toContain(BACK_SQUAT.name);
    expect(anas).not.toContain("Maria&#x27;s press");
    expect(marias).toContain("Maria&#x27;s press");
    expect(marias).not.toContain(BACK_SQUAT.name);
  });

  it.each([
    "3",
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
    "answers 404 and This version isn't available for the version %s, with nothing of her draft",
    async (version) => {
      // arrange
      await anaWithThreeVersions();

      // act
      const response = await programs.openOwnDocument(ANA_OWN, version);

      // assert
      expect(response.status).toBe(404);
      const page = pageText(await visibleDocument(response.clone()));
      expect(page).toContain(NOT_AVAILABLE);
      expect(page).toContain("Go to your program");
      const body = await response.text();
      expect(body).not.toContain(DRAFT_ONLY_EXERCISE_NAME);
      expect(body).not.toContain("Version 3");
    },
  );

  it("answers 200 and Your program is on its way before anything is published, at the address with and without a number", async () => {
    // arrange
    await programs.approvedClient(ANA_OWN);

    // act
    const unnumbered = await programs.openOwnDocument(ANA_OWN);
    const numbered = await programs.openOwnDocument(ANA_OWN, "1");

    // assert
    for (const response of [unnumbered, numbered]) {
      expect(response.status).toBe(200);
      const page = pageText(await visibleDocument(response));
      expect(page).toContain(ON_ITS_WAY);
      expect(page).toContain(PUTTING_IT_TOGETHER);
      expect(page).toContain("Back to your program");
    }
  });

  it("says her program is on its way while it holds only a draft, and that a draft's number isn't available", async () => {
    // arrange
    const draftOnly = await library.createAccepted(
      COACH_SESSION,
      DRAFT_ONLY_EXERCISE,
    );
    const clientId = await programs.approvedClient(ANA_OWN);
    await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
    await programs.saveOverStoredDraft(clientId, beginnerPlan(draftOnly.id));

    // act
    const unnumbered = await programs.openOwnDocument(ANA_OWN);
    const numbered = await programs.openOwnDocument(ANA_OWN, "1");

    // assert
    expect(unnumbered.status).toBe(200);
    const awaiting = await unnumbered.text();
    expect(pageText(awaiting)).toContain(ON_ITS_WAY);
    expect(awaiting).not.toContain(DRAFT_ONLY_EXERCISE_NAME);
    expect(numbered.status).toBe(404);
    const unavailable = await numbered.text();
    expect(pageText(unavailable)).toContain(NOT_AVAILABLE);
    expect(unavailable).not.toContain(DRAFT_ONLY_EXERCISE_NAME);
  });

  it("holds only the exercises that version uses, none marked archived", async () => {
    // arrange
    const { squatId } = await anaWithThreeVersions();
    await library.createAccepted(COACH_SESSION, UNUSED_EXERCISE);
    await library.archive(COACH_SESSION, squatId);

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    const page = pageText(await visibleDocument(response.clone()));
    const body = await response.text();
    expect(body).toContain(BACK_SQUAT.name);
    expect(body).not.toContain(UNUSED_EXERCISE_NAME);
    expect(body).not.toContain(DRAFT_ONLY_EXERCISE_NAME);
    expect(page).not.toContain("archived");
  });

  it("builds exercise links from the app's public address", async () => {
    // arrange
    const { squatId } = await anaWithThreeVersions();

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    expect(await visibleDocument(response)).toContain(
      `href="${PUBLIC_APP_URL}${ownExercisePath(squatId)}"`,
    );
  });

  it("holds her version's own focus, note, block intro, warm-up and progression", async () => {
    // arrange
    await anaWithWrittenVersionOne();

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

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
    const { clientId, squatId } = await anaWithWrittenVersionOne();
    await startVersionTwoWith(clientId, squatId);

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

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
    const { clientId, squatId } = await anaWithWrittenVersionOne();
    await startVersionTwoWith(clientId, squatId);
    await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

    // act
    const versionTwo = await programs.openOwnDocument(ANA_OWN);
    const versionOne = await programs.openOwnDocument(ANA_OWN, "1");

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
    const clientId = await programs.approvedClient(ANA_OWN);
    await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
    await programs.saveOverStoredDraft(
      clientId,
      beginnerPlanWith(squat.id, VERSION_ONE_WORDS),
      VERSION_ONE_WORDS.texts,
    );
    await programs.storeDraftWithoutGuideTexts(clientId);
    await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const page = pageText(await visibleDocument(response));
    expect(page).toContain(STANDARD_WARM_UP_LINE);
    expect(page).not.toContain("Ten minutes on the rower first.");
  });

  it("prints a Romanian program's standard texts in Romanian", async () => {
    // arrange
    const clientId = await programs.clientWithPublishableDraft(
      { visitor: ANA, purchase: FIRST_PURCHASE },
      { ...PREFILLED_BEGINNER_SETUP, language: "ro" },
    );
    await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

    // act
    const response = await programs.openOwnDocument(ANA_OWN);

    // assert
    const page = pageText(await visibleDocument(response));
    expect(page).toContain(standardGuideLines("warmUp", "ro").at(-1));
    expect(page).not.toContain(STANDARD_WARM_UP_LINE);
    expect(ROMANIAN_RIR_TERM).toBeDefined();
    expect(page).toContain(ROMANIAN_RIR_TERM);
  });

  it("sends a signed-out visitor to sign in", async () => {
    // arrange
    const programPage = await programs.openOwnProgram(SIGNED_OUT);

    // act
    const response = await programs.openOwnDocument(SIGNED_OUT);

    // assert
    expect(response.status).toBe(programPage.status);
    expect(signInAddressOf(response)).toBe(signInAddressOf(programPage));
    expect(signInAddressOf(response)).toContain("/sign-in");
  });

  it("refuses a coach account as her other portal pages do", async () => {
    // arrange
    const programPage = await programs.openOwnProgram(COACH_SESSION);

    // act
    const response = await programs.openOwnDocument(COACH_SESSION, "1");

    // assert
    expect(response.status).toBe(programPage.status);
    expect(response.status).toBe(403);
  });

  it("leads a client whose coaching has ended, and one who has not sent her onboarding, where her Program page leads her", async () => {
    // arrange
    await anaWithThreeVersions();
    await endHerCoaching();
    await onboarding.admit(MARIA, MARIA_OWN, SECOND_PURCHASE);
    const endedProgramPage = await programs.openOwnProgram(ANA_OWN);
    const unsentProgramPage = await programs.openOwnProgram(MARIA_OWN);

    // act
    const ended = await programs.openOwnDocument(ANA_OWN, "2");
    const unsent = await programs.openOwnDocument(MARIA_OWN);

    // assert
    expect(ended.status).toBe(302);
    expect(ended.headers.get("location")).toBe(
      endedProgramPage.headers.get("location"),
    );
    expect(ended.headers.get("location")).toBe("/client/ended");
    expect(unsent.status).toBe(302);
    expect(unsent.headers.get("location")).toBe(
      unsentProgramPage.headers.get("location"),
    );
    expect(unsent.headers.get("location")).toBe("/client/welcome");
  });
});

/** Ana's program: version 1 superseded, version 2 published unchanged in the same week, and version 3 a draft that uses an exercise neither published version does. */
async function anaWithThreeVersions(): Promise<{ squatId: string }> {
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

  return { squatId: squat.id };
}

/** Ana's Romanian program, published as version 1 at Friday noon with the standard guide texts or the given ones. */
async function anaWithRomanianVersionOne(
  texts: DraftTexts = NO_TEXTS,
): Promise<void> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.approvedClient(ANA_OWN);
  await rig.holdClock(FRIDAY_NOON);
  await programs.start(clientId, {
    ...PREFILLED_BEGINNER_SETUP,
    language: "ro",
  });
  await programs.saveOverStoredDraft(clientId, beginnerPlan(squat.id), texts);
  await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
}

/** Ana's version 1 published with her own words and texts. */
async function anaWithWrittenVersionOne(): Promise<{
  clientId: string;
  squatId: string;
}> {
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

function titleOf(page: string): string {
  return (/<title>([^<]*)<\/title>/.exec(page)?.[1] ?? "").replaceAll(
    "&#x27;",
    "'",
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
    id: "evt_own_program_document_coaching_ended",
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
