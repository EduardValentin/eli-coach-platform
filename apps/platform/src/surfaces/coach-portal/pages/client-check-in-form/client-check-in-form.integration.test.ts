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

import { checkInFormAttachmentPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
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
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import { cameraJpegWithOrientationAndLocation } from "~integration-test-config/sample-images";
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
const UNSTORED = "private, no-store";

const SMALL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);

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
  "page-1.jpg",
  "week-1.pdf",
];

let anasClientId: string;
let mariasClientId: string;

describe("the coach's page of a client's check-in form", () => {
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

  it("shows every answer, where and when, and her files in the order she sent them", async () => {
    // arrange
    const { form, attachmentIds } = await anaSentWithFiles();

    // act
    const response = await forms.openClientsForm(COACH_SESSION, form);

    // assert
    expect(response.status).toBe(200);
    const page = await visibleDocument(response);
    const texts = textNodesOf(page);
    expect(page).toContain("<title>Ana’s check-in form | Evoa</title>");
    expect(texts).toEqual(
      expect.arrayContaining([
        "Ana Popescu",
        "Sent Tuesday, 8 December 2026 at 12:00 PM",
        "How the week felt",
        "Kept every session.",
        "Sleep on Tuesday.",
        "Left knee",
        "On the stairs",
        "Not answered",
        "Away next week.",
      ]),
    );
    expect(
      texts.filter((text) => text === "page-1.jpg" || text === "week-1.pdf"),
    ).toEqual(["week-1.pdf", "page-1.jpg"]);
    for (const attachmentId of attachmentIds) {
      expect(page).toContain(checkInFormAttachmentPath(attachmentId));
    }
  });

  it("still opens her form after her coaching has ended", async () => {
    // arrange
    const { form } = await anaSentWithFiles();
    await endAnasCoaching(rig, lifecycle);

    // act
    const response = await forms.openClientsForm(COACH_SESSION, form);

    // assert
    expect(response.status).toBe(200);
    expect(textNodesOf(await visibleDocument(response))).toContain("Left knee");
  });

  it("opens her form at an address that spells its ids in upper case", async () => {
    // arrange
    const { form } = await anaSentWithFiles();

    // act
    const response = await forms.openClientsForm(COACH_SESSION, {
      clientId: form.clientId.toUpperCase(),
      formId: form.formId.toUpperCase(),
    });

    // assert
    expect(response.status).toBe(200);
    expect(textNodesOf(await visibleDocument(response))).toContain("Left knee");
  });

  it("answers not found alike for another client's form, an unknown one and an id that is no identifier, with none of her answers", async () => {
    // arrange
    const { form } = await anaSentWithFiles();

    // act
    const answers = await Promise.all(
      [form.formId, randomUUID(), "not-an-id"].map((formId) =>
        forms.openClientsForm(COACH_SESSION, {
          clientId: mariasClientId,
          formId,
        }),
      ),
    );

    // assert
    expect(answers.map(({ status }) => status)).toEqual([404, 404, 404]);
    expect(
      answers.map((answer) => answer.headers.get("cache-control")),
    ).toEqual([UNSTORED, UNSTORED, UNSTORED]);
    const bodies = await Promise.all(answers.map((answer) => answer.text()));
    const texts = await Promise.all(
      bodies.map(async (body) =>
        textNodesOf(await visibleDocument(new Response(body))),
      ),
    );
    expect(texts[0]).toContain("Check-in form not found");
    expect(texts[1]).toEqual(texts[0]);
    expect(texts[2]).toEqual(texts[0]);
    for (const words of HER_WORDS) {
      expect(bodies.join()).not.toContain(words);
    }
  });

  it("answers an unknown client 404 for a form that exists", async () => {
    // arrange
    const { form } = await anaSentWithFiles();

    // act
    const response = await forms.openClientsForm(COACH_SESSION, {
      clientId: randomUUID(),
      formId: form.formId,
    });

    // assert
    expect(response.status).toBe(404);
    const page = await response.text();
    expect(page).toContain("Client not found");
    expect(page).not.toContain("Left knee");
  });

  it("refuses the client herself and sends a signed-out visitor to sign in", async () => {
    // arrange
    const { form } = await anaSentWithFiles();

    // act
    const ana = await forms.openClientsForm(ANA_OWN, form);
    const signedOut = await forms.openClientsForm(SIGNED_OUT, form);

    // assert
    expect(ana.status).toBe(403);
    expect(signedOut.status).toBe(302);
    expect(signedOut.headers.get("location")).toContain("/sign-in");
  });

  it("answers the page and its data request as not to be stored, and writes none of her words to the output", async () => {
    // arrange
    const { form } = await anaSentWithFiles();

    // act
    const page = await forms.openClientsForm(COACH_SESSION, form);
    const data = await forms.openClientsFormData(COACH_SESSION, form);

    // assert
    expect([page.status, data.status]).toEqual([200, 200]);
    expect(page.headers.get("cache-control")).toBe(UNSTORED);
    expect(data.headers.get("cache-control")).toBe(UNSTORED);
    expect(await data.text()).toContain("Left knee");
    for (const words of HER_WORDS) {
      expect(suite.serverOutput()).not.toContain(words);
    }
  });
});

/** Her PDF is listed before her photo, though she added it after. */
async function anaSentWithFiles(): Promise<{
  form: { clientId: string; formId: string };
  attachmentIds: string[];
}> {
  const sendId = await forms.formSendIdOf(ANA_OWN);
  const photo = await forms.addedAttachmentId(ANA_OWN, {
    sendId,
    name: "page-1.jpg",
    type: "image/jpeg",
    bytes: await cameraJpegWithOrientationAndLocation(),
  });
  const pdf = await forms.addedAttachmentId(ANA_OWN, {
    sendId,
    name: "week-1.pdf",
    type: "application/pdf",
    bytes: SMALL_PDF,
  });
  await expectStatus(
    forms.send(
      ANA_OWN,
      forms.validSend({ sendId, answers: PAINFUL, attachments: [pdf, photo] }),
    ),
    200,
  );
  const [formId] = await forms.sentFormIdsNewestFirstOf(anasClientId);
  if (!formId) throw new Error("Her form is not stored.");

  return {
    form: { clientId: anasClientId, formId },
    attachmentIds: [pdf, photo],
  };
}
