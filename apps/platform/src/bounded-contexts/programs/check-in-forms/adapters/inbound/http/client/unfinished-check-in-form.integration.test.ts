import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { CHECK_IN_FORMS_API_PATHS } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  anaAndMariaPublished,
  type CheckInFormAnswersBody,
  CheckInFormsJourney,
  endAnasCoaching,
  expectStatus,
  MARIA_OWN,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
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

describe("her unfinished check-in form", () => {
  let anasClientId: string;
  let mariasClientId: string;

  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    ({ anasClientId, mariasClientId } = await anaAndMariaPublished(
      programs,
      library,
      PUBLISHED_AT,
    ));
    await rig.holdClock(DECEMBER_8);
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  it("keeps exactly the answers she has so far, an empty and an out-of-range one included", async () => {
    // arrange
    const sendId = await forms.nextSendIdOf(anasClientId);

    // act
    const response = await forms.keepUnfinished(ANA_OWN, {
      sendId,
      answers: HALF_DONE,
    });

    // assert
    expect(response.status).toBe(204);
    expect(await forms.unfinishedFormRowOf(anasClientId)).toEqual({
      clientId: anasClientId,
      sendId,
      answers: HALF_DONE,
      changedAt: DECEMBER_8,
    });
  });

  it("replaces her first save whole with her second", async () => {
    // arrange
    const sendId = await forms.nextSendIdOf(anasClientId);
    await expectStatus(
      forms.keepUnfinished(ANA_OWN, { sendId, answers: HALF_DONE }),
      204,
    );
    const later: CheckInFormAnswersBody = {
      ...HALF_DONE,
      overallFeeling: null,
      energy: 2,
      wentWell: "",
      anythingElse: "Away next week.",
    };

    // act
    await expectStatus(
      forms.keepUnfinished(ANA_OWN, { sendId, answers: later }),
      204,
    );

    // assert
    expect((await forms.unfinishedFormRowOf(anasClientId))?.answers).toEqual(
      later,
    );
  });

  it("keeps where and when it hurts only while she says it hurts", async () => {
    // arrange
    const sendId = await forms.nextSendIdOf(anasClientId);
    await expectStatus(
      forms.keepUnfinished(ANA_OWN, { sendId, answers: HALF_DONE }),
      204,
    );
    const painful = (await forms.unfinishedFormRowOf(anasClientId))?.answers;

    // act
    await expectStatus(
      forms.keepUnfinished(ANA_OWN, {
        sendId,
        answers: { ...HALF_DONE, pain: false },
      }),
      204,
    );

    // assert
    expect(painful).toMatchObject({
      pain: true,
      painWhere: "Left knee",
      painWhen: "On the stairs",
    });
    expect(
      (await forms.unfinishedFormRowOf(anasClientId))?.answers,
    ).toMatchObject({ pain: false, painWhere: "", painWhen: "" });
  });

  it("keeps another client's save as hers only and leaves Ana's untouched", async () => {
    // arrange
    const anasSendId = await forms.nextSendIdOf(anasClientId);
    await expectStatus(
      forms.keepUnfinished(ANA_OWN, { sendId: anasSendId, answers: HALF_DONE }),
      204,
    );
    const anasRow = await forms.unfinishedFormRowOf(anasClientId);
    const mariasSendId = await forms.nextSendIdOf(mariasClientId);

    // act
    const response = await forms.keepUnfinished(MARIA_OWN, {
      sendId: mariasSendId,
      clientId: anasClientId,
      answers: { ...HALF_DONE, wentWell: "Maria's week." },
    });

    // assert
    expect(response.status).toBe(204);
    expect(await forms.unfinishedFormRowOf(anasClientId)).toEqual(anasRow);
    expect(await forms.unfinishedFormRowOf(mariasClientId)).toMatchObject({
      sendId: mariasSendId,
      answers: { wentWell: "Maria's week." },
    });
  });

  it("refuses a coach and a signed-out visitor the way the access layer does, and keeps nothing", async () => {
    // arrange
    const sendId = await forms.nextSendIdOf(anasClientId);

    // act
    const coach = await forms.keepUnfinished(COACH_SESSION, {
      sendId,
      answers: HALF_DONE,
    });
    const signedOut = await forms.keepUnfinished(SIGNED_OUT, {
      sendId,
      answers: HALF_DONE,
    });

    // assert
    expect(coach.status).toBe(403);
    expect(signedOut.status).toBe(302);
    expect(signedOut.headers.get("location")).toContain("/sign-in");
    expect(await forms.unfinishedFormRowOf(anasClientId)).toBeNull();
  });

  it("refuses her save once her coaching has ended and changes nothing", async () => {
    // arrange
    const sendId = await forms.nextSendIdOf(anasClientId);
    await expectStatus(
      forms.keepUnfinished(ANA_OWN, { sendId, answers: HALF_DONE }),
      204,
    );
    const kept = await forms.unfinishedFormRowOf(anasClientId);
    await endAnasCoaching(rig, lifecycle);

    // act
    const response = await forms.keepUnfinished(ANA_OWN, {
      sendId,
      answers: { ...HALF_DONE, wentWell: "After the end." },
    });

    // assert
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ status: "unavailable" });
    expect(await forms.unfinishedFormRowOf(anasClientId)).toEqual(kept);
  });

  it("answers already sent to a save under the send identity of a form she has sent, and keeps nothing", async () => {
    // arrange
    const sendId = await forms.nextSendIdOf(anasClientId);
    await expectStatus(forms.send(ANA_OWN, forms.validSend({ sendId })), 200);

    // act
    const response = await forms.keepUnfinished(ANA_OWN, {
      sendId,
      answers: HALF_DONE,
    });

    // assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ status: "already-sent" });
    expect(await forms.unfinishedFormRowOf(anasClientId)).toBeNull();
  });

  it("puts none of her answers in the answer or the server's output when the write fails", async () => {
    // arrange
    const sendId = await forms.nextSendIdOf(anasClientId);
    await refuseUnfinishedFormWrites();

    // act
    const response = await forms
      .keepUnfinished(ANA_OWN, { sendId, answers: HALF_DONE })
      .finally(allowUnfinishedFormWrites);

    // assert
    expect(response.status).toBe(500);
    const answered = await response.text();
    expect(answered).toContain(
      "The unfinished check-in form could not be stored.",
    );
    await vi.waitFor(() =>
      expect(suite.serverOutput()).toContain(
        `PUT ${CHECK_IN_FORMS_API_PATHS.unfinished} 500`,
      ),
    );
    const output = suite.serverOutput();
    for (const leaked of [
      "knee",
      "squats",
      "Left knee",
      "On the stairs",
      HALF_DONE.wentWell as string,
    ]) {
      expect(answered).not.toContain(leaked);
      expect(output).not.toContain(leaked);
    }
  });

  it.each(["GET", "POST", "DELETE"])("answers %s with 405", async (method) => {
    // act
    const response = await rig.requestAs(
      ANA_OWN,
      CHECK_IN_FORMS_API_PATHS.unfinished,
      { method },
    );

    // assert
    expect(response.status).toBe(405);
  });
});

async function refuseUnfinishedFormWrites(): Promise<void> {
  await suite.postgres.executeSql({
    sql: `alter table app.unfinished_check_in_forms
      add constraint unfinished_check_in_forms_refused check (false) not valid`,
  });
}

async function allowUnfinishedFormWrites(): Promise<void> {
  await suite.postgres.executeSql({
    sql: `alter table app.unfinished_check_in_forms
      drop constraint unfinished_check_in_forms_refused`,
  });
}
