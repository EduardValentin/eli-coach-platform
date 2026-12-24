import { randomUUID } from "node:crypto";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { coachCheckInFormOpeningPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  anaAndMariaPublished,
  type CheckInFormAnswersBody,
  CheckInFormsJourney,
  endAnasCoaching,
  expectStatus,
  VALID_ANSWERS,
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
const DECEMBER_9 = new Date("2026-12-09T08:15:00.000Z");
const DECEMBER_10 = new Date("2026-12-10T08:15:00.000Z");

const PAINFUL: CheckInFormAnswersBody = {
  ...VALID_ANSWERS,
  pain: true,
  painWhere: "Left knee",
  painWhen: "On the stairs",
  anythingElse: "Away next week.",
};

const HER_WORDS = [
  "Kept every session.",
  "Sleep on Tuesday.",
  "Left knee",
  "On the stairs",
  "Away next week.",
];

type FormAddress = { clientId: string; formId: string };

let anasClientId: string;
let mariasClientId: string;

describe("recording that the coach opened a client's check-in form", () => {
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

  it("records the opening at its moment, so her form is no longer new on her page and still reports pain", async () => {
    // arrange
    const form = await anaSentWithPain();
    await rig.holdClock(DECEMBER_9);

    // act
    const response = await forms.recordOpening(COACH_SESSION, form);

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "recorded" });
    expect(await forms.coachOpenedAtOf(form.formId)).toEqual(DECEMBER_9);
    expect(await anasFormsOnHerPage()).toEqual([
      {
        id: form.formId,
        sentAt: DECEMBER_8.toISOString(),
        isNew: false,
        reportsPain: true,
      },
    ]);
  });

  it("leaves her form new when its page and the page's data are read and no opening is sent", async () => {
    // arrange
    const form = await anaSentWithPain();

    // act
    const page = await forms.openClientsForm(COACH_SESSION, form);
    const data = await forms.openClientsFormData(COACH_SESSION, form);

    // assert
    expect([page.status, data.status]).toEqual([200, 200]);
    expect(await forms.coachOpenedAtOf(form.formId)).toBeNull();
    expect(await anasFormsOnHerPage()).toEqual([
      expect.objectContaining({ id: form.formId, isNew: true }),
    ]);
  });

  it("keeps the moment of the first opening when a second one arrives", async () => {
    // arrange
    const form = await anaSentWithPain();
    await rig.holdClock(DECEMBER_9);
    await expectStatus(forms.recordOpening(COACH_SESSION, form), 200);
    await rig.holdClock(DECEMBER_10);

    // act
    const second = await forms.recordOpening(COACH_SESSION, form);

    // assert
    expect(second.status).toBe(200);
    expect(await forms.coachOpenedAtOf(form.formId)).toEqual(DECEMBER_9);
  });

  it("refuses the client herself and sends a signed-out visitor to sign in, recording nothing", async () => {
    // arrange
    const form = await anaSentWithPain();

    // act
    const ana = await forms.recordOpening(ANA_OWN, form);
    const signedOut = await forms.recordOpening(SIGNED_OUT, form);

    // assert
    expect(ana.status).toBe(403);
    expect(signedOut.status).toBe(302);
    expect(signedOut.headers.get("location")).toContain("/sign-in");
    expect(await forms.coachOpenedAtOf(form.formId)).toBeNull();
  });

  it("answers not found for an unknown form, another client's form, an unknown client and ids that are no identifiers, recording nothing", async () => {
    // arrange
    const form = await anaSentWithPain();
    const addresses: FormAddress[] = [
      { clientId: anasClientId, formId: randomUUID() },
      { clientId: mariasClientId, formId: form.formId },
      { clientId: randomUUID(), formId: form.formId },
      { clientId: anasClientId, formId: "not-an-id" },
      { clientId: "not-an-id", formId: form.formId },
    ];

    // act
    const answers = await Promise.all(
      addresses.map((address) => forms.recordOpening(COACH_SESSION, address)),
    );

    // assert
    expect(answers.map(({ status }) => status)).toEqual([
      404, 404, 404, 404, 404,
    ]);
    expect(await forms.coachOpenedAtOf(form.formId)).toBeNull();
  });

  it("records an opening whose address spells its ids in upper case", async () => {
    // arrange
    const form = await anaSentWithPain();

    // act
    const response = await forms.recordOpening(COACH_SESSION, {
      clientId: form.clientId.toUpperCase(),
      formId: form.formId.toUpperCase(),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await forms.coachOpenedAtOf(form.formId)).toEqual(DECEMBER_8);
  });

  it("still records an opening after her coaching has ended", async () => {
    // arrange
    const form = await anaSentWithPain();
    await endAnasCoaching(rig, lifecycle);

    // act
    const response = await forms.recordOpening(COACH_SESSION, form);

    // assert
    expect(response.status).toBe(200);
    expect(await anasFormsOnHerPage()).toEqual([
      expect.objectContaining({
        id: form.formId,
        isNew: false,
        reportsPain: true,
      }),
    ]);
  });

  it("answers with none of her answers and writes none of them to the output", async () => {
    // arrange
    const form = await anaSentWithPain();

    // act
    const response = await forms.recordOpening(COACH_SESSION, form);

    // assert
    expect(await response.text()).toBe('{"status":"recorded"}');
    for (const words of HER_WORDS) {
      expect(suite.serverOutput()).not.toContain(words);
    }
  });

  it("takes an opening only as a POST", async () => {
    // arrange
    const form = await anaSentWithPain();
    const target = coachCheckInFormOpeningPath(form);

    // act
    const answers = await Promise.all([
      rig.requestAs(COACH_SESSION, target),
      rig.requestAs(COACH_SESSION, target, { method: "PUT" }),
    ]);

    // assert
    expect(answers.map(({ status }) => status)).toEqual([405, 405]);
    expect(answers.map((answer) => answer.headers.get("allow"))).toEqual([
      "POST",
      "POST",
    ]);
    expect(await forms.coachOpenedAtOf(form.formId)).toBeNull();
  });
});

async function anaSentWithPain(): Promise<FormAddress> {
  await expectStatus(
    forms.send(ANA_OWN, forms.validSend({ answers: PAINFUL })),
    200,
  );
  const [formId] = await forms.sentFormIdsNewestFirstOf(anasClientId);
  if (!formId) throw new Error("Her form is not stored.");

  return { clientId: anasClientId, formId };
}

async function anasFormsOnHerPage() {
  const view = await forms.clientFormsIn(
    await forms.openClientPageData(COACH_SESSION, anasClientId),
  );

  return view.forms;
}
