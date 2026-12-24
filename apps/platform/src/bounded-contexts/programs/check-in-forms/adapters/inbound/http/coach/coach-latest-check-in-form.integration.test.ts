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

import { coachLatestCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  anaAndMariaPublished,
  type CheckInFormAnswersBody,
  CheckInFormsJourney,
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
const forms = new CheckInFormsJourney(rig);

const ANA_OWN = clientSessionOf(ANA);
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");
const DECEMBER_22 = new Date("2026-12-22T12:00:00.000Z");

const PAINFUL: CheckInFormAnswersBody = {
  ...VALID_ANSWERS,
  pain: true,
  painWhere: "Left knee",
  painWhen: "On the stairs",
  anythingElse: "Away next week.",
};

const SMALL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);

const UNSTORED = "private, no-store";

let anasClientId: string;

describe("reading the latest check-in form a client sent", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    ({ anasClientId } = await anaAndMariaPublished(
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

  it("answers the later of her two sent forms, with its answers and its files in the order sent, as not to be stored", async () => {
    // arrange
    await anaSent();
    await rig.holdClock(DECEMBER_22);
    const { formId, attachmentIds } = await anaSentPainWithFiles();

    // act
    const response = await forms.readClientsLatestForm(
      COACH_SESSION,
      anasClientId,
    );

    // assert
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(UNSTORED);
    expect(await response.json()).toEqual({
      state: "form",
      formId,
      sentAt: DECEMBER_22.toISOString(),
      answers: { ...PAINFUL, nutritionComment: null },
      files: [
        {
          id: attachmentIds[0],
          kind: "pdf",
          name: "week-2.pdf",
          sizeBytes: SMALL_PDF.byteLength,
        },
        {
          id: attachmentIds[1],
          kind: "pdf",
          name: "week-1.pdf",
          sizeBytes: SMALL_PDF.byteLength,
        },
      ],
    });
  });

  it("answers that none is sent while she has only an unfinished form, as not to be stored", async () => {
    // arrange
    await anaKeptUnfinished();

    // act
    const response = await forms.readClientsLatestForm(
      COACH_SESSION,
      anasClientId,
    );

    // assert
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(UNSTORED);
    expect(await response.json()).toEqual({ state: "none-sent" });
  });

  it("tells the coach's browser not to store her form or that none is sent", async () => {
    // arrange
    const readAsData = () =>
      forms.readClientsLatestFormData(COACH_SESSION, anasClientId);

    // act
    const noneSent = await readAsData();
    await anaSent();
    const form = await readAsData();

    // assert
    expect([noneSent.status, form.status]).toEqual([200, 200]);
    expect(noneSent.headers.get("cache-control")).toBe(UNSTORED);
    expect(form.headers.get("cache-control")).toBe(UNSTORED);
    expect(await noneSent.text()).toContain("none-sent");
    expect(await form.text()).toContain(VALID_ANSWERS.wentWell);
  });

  it("answers her sent form while a newer one is unfinished", async () => {
    // arrange
    const formId = await anaSent();
    await rig.holdClock(DECEMBER_22);
    await anaKeptUnfinished();

    // act
    const response = await forms.readClientsLatestForm(
      COACH_SESSION,
      anasClientId,
    );

    // assert
    expect(await response.json()).toMatchObject({
      state: "form",
      formId,
      sentAt: DECEMBER_8.toISOString(),
    });
  });

  it("records no opening, so her form stays new on her page", async () => {
    // arrange
    const formId = await anaSent();

    // act
    await expectStatus(
      forms.readClientsLatestForm(COACH_SESSION, anasClientId),
      200,
    );

    // assert
    expect(await forms.coachOpenedAtOf(formId)).toBeNull();
    const page = await forms.clientFormsIn(
      await forms.openClientPageData(COACH_SESSION, anasClientId),
    );
    expect(page.forms).toEqual([
      expect.objectContaining({ id: formId, isNew: true }),
    ]);
  });

  it("refuses the client herself and sends a signed-out visitor to sign in", async () => {
    // arrange
    await anaSent();

    // act
    const ana = await forms.readClientsLatestForm(ANA_OWN, anasClientId);
    const signedOut = await forms.readClientsLatestForm(
      SIGNED_OUT,
      anasClientId,
    );

    // assert
    expect(ana.status).toBe(403);
    expect(signedOut.status).toBe(302);
    expect(signedOut.headers.get("location")).toContain("/sign-in");
  });

  it("answers not found for an unknown client and an id that is no identifier", async () => {
    // act
    const answers = await Promise.all(
      [randomUUID(), "not-an-id"].map((clientId) =>
        forms.readClientsLatestForm(COACH_SESSION, clientId),
      ),
    );

    // assert
    expect(answers.map(({ status }) => status)).toEqual([404, 404]);
    expect(await Promise.all(answers.map((answer) => answer.text()))).toEqual([
      "Not Found",
      "Not Found",
    ]);
  });

  it("answers her form at an address that spells her id in upper case", async () => {
    // arrange
    const formId = await anaSent();

    // act
    const response = await forms.readClientsLatestForm(
      COACH_SESSION,
      anasClientId.toUpperCase(),
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ state: "form", formId });
  });

  it("is read only as a GET", async () => {
    // act
    const response = await rig.requestAs(
      COACH_SESSION,
      coachLatestCheckInFormPath(anasClientId),
      { method: "POST" },
    );

    // assert
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET");
  });
});

async function anaSent(): Promise<string> {
  await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);

  return anasNewestFormId();
}

/** Her second file is listed before her first. */
async function anaSentPainWithFiles(): Promise<{
  formId: string;
  attachmentIds: string[];
}> {
  const sendId = await forms.formSendIdOf(ANA_OWN);
  const week1 = await anaAddedPdf(sendId, "week-1.pdf");
  const week2 = await anaAddedPdf(sendId, "week-2.pdf");
  const attachmentIds = [week2, week1];
  await expectStatus(
    forms.send(
      ANA_OWN,
      forms.validSend({
        sendId,
        answers: PAINFUL,
        attachments: attachmentIds,
      }),
    ),
    200,
  );

  return { formId: await anasNewestFormId(), attachmentIds };
}

function anaAddedPdf(sendId: string, name: string): Promise<string> {
  return forms.addedAttachmentId(ANA_OWN, {
    sendId,
    name,
    type: "application/pdf",
    bytes: SMALL_PDF,
  });
}

async function anaKeptUnfinished(): Promise<void> {
  const sendId = await forms.formSendIdOf(ANA_OWN);
  await expectStatus(
    forms.keepUnfinished(ANA_OWN, { sendId, answers: PAINFUL }),
    204,
  );
}

async function anasNewestFormId(): Promise<string> {
  const [formId] = await forms.sentFormIdsNewestFirstOf(anasClientId);
  if (!formId) throw new Error("Her form is not stored.");

  return formId;
}
