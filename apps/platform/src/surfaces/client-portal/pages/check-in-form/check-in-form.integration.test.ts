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
import {
  anaAndMariaPublished,
  type CheckInFormAnswersBody,
  CheckInFormsJourney,
  MARIA_OWN,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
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
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import {
  clientSessionOf,
  SIGNED_OUT,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const forms = new CheckInFormsJourney(rig);

const ANA_OWN = clientSessionOf(ANA);
const ANA_SECOND: AccountSession = {
  sessionId: "sess_check_in_form_page_ana_second",
  subjectId: ANA_OWN.subjectId,
};

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");

const SEND = "Send to my coach";

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

const HALF_DONE: CheckInFormAnswersBody = {
  overallFeeling: 4,
  energy: null,
  sleep: 5,
  sessionsDone: 150,
  wentWell: "Kept every squats session.",
  wasHard: "",
  pain: true,
  painWhere: "Left knee",
  painWhen: "On the stairs",
  nutritionEase: null,
  nutritionComment: "",
  anythingElse: "",
};

const HALF_DONE_TEXTS = [
  "Kept every squats session.",
  "Left knee",
  "On the stairs",
];

describe("her check-in form page", () => {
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

  it("shows the form to a client with a published program who has not sent her turn's form", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await rig.holdClock(DECEMBER_8);

    // act
    const response = await openCheckInForm(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const page = textNodesOf(await visibleDocument(response));
    expect(page).toEqual(
      expect.arrayContaining([
        "Check-in form",
        "Tell your coach how your training went.",
        "How did you feel overall?",
        SEND,
        "A check-in form cannot be changed once it is sent.",
      ]),
    );
  });

  it("serves a form that posts, and refuses a post of her answers to the page without storing or echoing them", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await rig.holdClock(DECEMBER_8);
    const page = await (await openCheckInForm(ANA_OWN)).text();
    const answers = new URLSearchParams({
      wentWell: "Kept every session.",
      anythingElse: "My knee hurts on stairs.",
    });

    // act
    const posted = await rig.requestAs(ANA_OWN, CLIENT_CHECK_IN_FORM_PATH, {
      body: answers,
      method: "POST",
    });

    // assert
    expect(page).toMatch(/<form aria-label="Check-in form"[^>]* method="post"/);
    expect(posted.status).toBe(405);
    expect(posted.headers.get("location")).toBeNull();
    expect(await posted.text()).not.toContain("knee");
    expect(
      await forms.sentRowsOf(await onboarding.clientIdOf(ANA_OWN)),
    ).toEqual([]);
  });

  it("shows that there is no form yet to a client whose program is not published", async () => {
    // arrange
    await programs.clientWithPublishableDraft({
      visitor: ANA,
      purchase: FIRST_PURCHASE,
    });

    // act
    const response = await openCheckInForm(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const page = textNodesOf(await visibleDocument(response));
    expect(page).toEqual(
      expect.arrayContaining([
        "No check-in form yet",
        "You can send your first check-in form once your coach publishes your program.",
      ]),
    );
    expect(page).not.toContain(SEND);
    expect(page).not.toContain("How did you feel overall?");
  });

  it("shows when she can send next, and no fields, once her turn's form is sent", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await rig.holdClock(DECEMBER_8);
    await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);

    // act
    const response = await openCheckInForm(ANA_OWN);

    // assert
    expect(response.status).toBe(200);
    const page = textNodesOf(await visibleDocument(response));
    expect(page).toEqual(
      expect.arrayContaining([
        "Your check-in form is sent",
        "You can send the next one from 11 December.",
        "See your sent check-in forms",
      ]),
    );
    expect(page).not.toContain(SEND);
    expect(page).not.toContain("How did you feel overall?");
  });

  it("leads a client whose coaching has ended to /client/ended", async () => {
    // arrange
    await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    await rig.holdClock(DECEMBER_8);
    await endAnasCoaching();

    // act
    const response = await openCheckInForm(ANA_OWN);

    // assert
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/client/ended");
  });

  it("sends a signed-out visitor to sign in and refuses a coach", async () => {
    // act
    const signedOut = await openCheckInForm(SIGNED_OUT);
    const coach = await openCheckInForm(COACH_SESSION);

    // assert
    expect(signedOut.status).toBe(302);
    expect(signedOut.headers.get("location")).toContain("/sign-in");
    expect(coach.status).toBe(403);
  });

  describe("her unfinished form", () => {
    it("comes back with the answers she saved in one session when she opens the form in another", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await expectStatus(
        forms.keepUnfinished(ANA_OWN, { sendId, answers: HALF_DONE }),
        204,
      );

      // act
      const page = await forms.formPageOf(ANA_SECOND);

      // assert
      expect(page.sendId).toBe(sendId);
      expect(page.unfinished).toEqual({ answers: HALF_DONE, files: [] });
    });

    it("is carried by a page and a data answer the browser does not store", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
      await rig.holdClock(DECEMBER_8);

      // act
      const data = await forms.openFormData(ANA_OWN);
      const document = await openCheckInForm(ANA_OWN);

      // assert
      expect(data.status).toBe(200);
      expect(data.headers.get("Cache-Control")).toBe("private, no-store");
      expect(document.status).toBe(200);
      expect(document.headers.get("Cache-Control")).toBe("private, no-store");
    });

    it("gives another client, a coach and a signed-out visitor none of her answers", async () => {
      // arrange
      await anaAndMariaPublished(programs, library, PUBLISHED_AT);
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await expectStatus(
        forms.keepUnfinished(ANA_OWN, { sendId, answers: HALF_DONE }),
        204,
      );

      // act
      const maria = await forms.openFormData(MARIA_OWN);
      const coach = await forms.openFormData(COACH_SESSION);
      const signedOut = await forms.openFormData(SIGNED_OUT);
      const mariasPage = await forms.formPageOf(MARIA_OWN);

      // assert
      expect(maria.status).toBe(200);
      expect(mariasPage.unfinished).toBeNull();
      expect(mariasPage.sendId).not.toBe(sendId);
      expect(coach.status).toBe(403);
      expect(signedOut.status).toBe(202);
      const [mariasBody, coachsBody, signedOutBody] = await Promise.all(
        [maria, coach, signedOut].map((response) => response.text()),
      );
      expect(signedOutBody).toContain("/sign-in");
      for (const body of [mariasBody, coachsBody, signedOutBody]) {
        for (const text of HALF_DONE_TEXTS) {
          expect(body).not.toContain(text);
        }
      }
    });

    it("waits untouched while this turn's form is sent, and is given with the sent turn", async () => {
      // arrange
      const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
      await rig.holdClock(DECEMBER_8);
      const sentId = await forms.formSendIdOf(ANA_OWN);
      await expectStatus(
        forms.send(ANA_OWN, forms.validSend({ sendId: sentId })),
        200,
      );
      const nextId = await forms.formSendIdOf(ANA_OWN);
      await forms.seedUnfinishedForm({
        clientId,
        sendId: nextId,
        answers: HALF_DONE,
        changedAt: DECEMBER_8,
      });

      // act
      const page = await forms.formPageOf(ANA_OWN);
      const shown = textNodesOf(
        await visibleDocument(await openCheckInForm(ANA_OWN)),
      );

      // assert
      expect(nextId).not.toBe(sentId);
      expect(page.form).toMatchObject({
        state: "form",
        sentForms: [{ planWeek: 1, sentAt: DECEMBER_8.toISOString() }],
      });
      expect(page.unfinished).toEqual({ answers: HALF_DONE, files: [] });
      expect(shown).toContain("Your check-in form is sent");
      expect(shown).not.toContain(SEND);
    });

    it("is not given once 30 days have passed since its last change", async () => {
      // arrange
      const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await forms.seedUnfinishedForm({
        clientId,
        sendId,
        answers: HALF_DONE,
        changedAt: new Date(DECEMBER_8.getTime() - THIRTY_DAYS),
      });

      // act
      const page = await forms.formPageOf(ANA_OWN);

      // assert
      expect(page.sendId).toBe(sendId);
      expect(page.unfinished).toBeNull();
    });
  });
});

function openCheckInForm(
  requester: AccountSession | typeof SIGNED_OUT,
): Promise<Response> {
  return requester === SIGNED_OUT
    ? suite.request(new Request(suite.url(CLIENT_CHECK_IN_FORM_PATH)))
    : rig.requestAs(requester, CLIENT_CHECK_IN_FORM_PATH);
}

async function endAnasCoaching(): Promise<void> {
  await expectStatus(
    lifecycle.deliverEvent({
      id: "evt_check_in_form_page_coaching_ended",
      type: "customer.subscription.deleted",
      object: stripeSubscriptionObject({
        status: "canceled",
        ended_at: toUnixSeconds(rig.now()),
      }),
    }),
    200,
  );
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
