import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { CLIENT_SENT_CHECK_IN_FORMS_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  anaAndMariaPublished,
  CheckInFormsJourney,
  endAnasCoaching,
  MARIA_OWN,
  VALID_ANSWERS,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import { SubscriptionLifecycleJourney } from "~integration-test-config/subscription-lifecycle-journey";
import {
  ANA,
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import {
  clientSessionOf,
  SIGNED_OUT,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const forms = new CheckInFormsJourney(rig);

const ANA_OWN = clientSessionOf(ANA);

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");
const DECEMBER_11 = new Date("2026-12-11T05:15:00.000Z");
const DECEMBER_19 = new Date("2026-12-19T16:42:00.000Z");

const TITLE = "Sent check-in forms";
const EMPTY_TITLE = "No check-in forms sent yet";
const EMPTY_DESCRIPTION = "Each form you send your coach is kept here.";

describe("her list of sent check-in forms", () => {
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

  it("says nothing is sent yet to a client who has sent no form", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await rig.holdClock(DECEMBER_8);

    // act
    const response = await forms.openSentForms(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const page = await visibleDocument(response);
    expect(textNodesOf(page)).toEqual(
      expect.arrayContaining([TITLE, EMPTY_TITLE, EMPTY_DESCRIPTION]),
    );
    expect(forms.sentFormIdsListedIn(page)).toEqual([]);
  });

  it("shows the same empty list before her program is published", async () => {
    // arrange
    await programs.approvedClient(ANA_OWN);

    // act
    const response = await forms.openSentForms(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const page = await visibleDocument(response);
    expect(textNodesOf(page)).toEqual(
      expect.arrayContaining([TITLE, EMPTY_TITLE, EMPTY_DESCRIPTION]),
    );
    expect(forms.sentFormIdsListedIn(page)).toEqual([]);
  });

  it("lists her sent forms newest first with the day and time of each, and none of another client's", async () => {
    // arrange
    const { anasClientId } = await anaAndMariaPublished(
      programs,
      library,
      PUBLISHED_AT,
    );
    await sendAt(ANA_OWN, DECEMBER_8);
    await sendAt(ANA_OWN, DECEMBER_11);
    await sendAt(ANA_OWN, DECEMBER_19);
    await sendAt(MARIA_OWN, DECEMBER_11);

    // act
    const anas = await forms.openSentForms(ANA_OWN);
    const marias = await forms.openSentForms(MARIA_OWN);

    // assert
    expect(anas.status).toBe(200);
    const anasPage = await visibleDocument(anas);
    const mariasPage = await visibleDocument(marias);
    const listed = new Set([
      "December 2026",
      "Saturday, 19 December 2026",
      "at 4:42 PM",
      "Friday, 11 December 2026",
      "at 5:15 AM",
      "Tuesday, 8 December 2026",
      "at 12:00 PM",
    ]);
    expect(textNodesOf(anasPage).filter((text) => listed.has(text))).toEqual([
      "December 2026",
      "Saturday, 19 December 2026",
      "at 4:42 PM",
      "Friday, 11 December 2026",
      "at 5:15 AM",
      "Tuesday, 8 December 2026",
      "at 12:00 PM",
    ]);
    const anasIds = forms.sentFormIdsListedIn(anasPage);
    const mariasIds = forms.sentFormIdsListedIn(mariasPage);
    expect(anasIds).toEqual(await forms.sentFormIdsNewestFirstOf(anasClientId));
    expect(anasIds).toHaveLength(3);
    expect(mariasIds).toHaveLength(1);
    expect(anasIds).not.toContain(mariasIds[0]);
  });

  it("carries no answer in the page or in its data", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await sendAt(ANA_OWN, DECEMBER_8, {
      ...VALID_ANSWERS,
      wentWell: "Hit every squat.",
      pain: true,
      painWhere: "Left knee",
      painWhen: "On the stairs",
    });

    // act
    const page = await forms.openSentForms(ANA_OWN);
    const data = await rig.requestAs(
      ANA_OWN,
      `${CLIENT_SENT_CHECK_IN_FORMS_PATH}.data`,
    );

    // assert
    expect(page.status).toBe(200);
    expect(data.status).toBe(200);
    const bodies = [await page.text(), await data.text()];
    for (const body of bodies) {
      expect(body).not.toContain("Hit every squat.");
      expect(body).not.toContain("Left knee");
      expect(body).not.toContain("On the stairs");
    }
  });

  it("lists a send she repeated once", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await rig.holdClock(DECEMBER_8);
    const send = forms.validSend();
    await forms.send(ANA_OWN, send);
    await forms.send(ANA_OWN, send);

    // act
    const response = await forms.openSentForms(ANA_OWN);

    // assert
    expect(
      forms.sentFormIdsListedIn(await visibleDocument(response)),
    ).toHaveLength(1);
  });

  it("sends a signed-out visitor to sign in, refuses a coach and leads a client whose coaching has ended to /client/ended", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await rig.holdClock(DECEMBER_8);
    const signedOut = await forms.openSentForms(SIGNED_OUT);
    const coach = await forms.openSentForms(COACH_SESSION);
    await endAnasCoaching(rig, lifecycle);

    // act
    const ended = await forms.openSentForms(ANA_OWN);

    // assert
    expect(signedOut.status).toBe(302);
    expect(signedOut.headers.get("location")).toContain("/sign-in");
    expect(coach.status).toBe(403);
    expect(ended.status).toBe(302);
    expect(ended.headers.get("location")).toBe("/client/ended");
  });
});

async function sendAt(
  requester: typeof ANA_OWN,
  instant: Date,
  answers: typeof VALID_ANSWERS = VALID_ANSWERS,
): Promise<void> {
  await rig.holdClock(instant);
  const response = await forms.send(requester, forms.validSend({ answers }));

  if (response.status !== 200) {
    throw new Error(
      `Sending answered ${response.status}: ${await response.text()}`,
    );
  }
}
