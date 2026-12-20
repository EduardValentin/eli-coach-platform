import { randomUUID } from "node:crypto";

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

import { checkInFormAttachmentPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  anaAndMariaPublished,
  type AttachmentUpload,
  type CheckInFormAnswersBody,
  type CheckInFormAttachmentRow,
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
const NOT_FOUND_TITLE = "We couldn&#x27;t find this check-in form";

const SMALL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);

const PAINFUL: CheckInFormAnswersBody = {
  ...VALID_ANSWERS,
  pain: true,
  painWhere: "Left knee",
  painWhen: "On the stairs",
  anythingElse: "Away next week.\nBack on the 28th.",
};

type SentWithFiles = {
  formId: string;
  files: CheckInFormAttachmentRow[];
};

describe("a check-in form she sent", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    await anaAndMariaPublished(programs, library, PUBLISHED_AT);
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

  it("shows what she sent: every answer, where and when, and her files in her order", async () => {
    // arrange
    const { formId, files } = await anaSentPainfulWithFiles();
    const week1 = files.find(({ fileName }) => fileName === "week-1.pdf");

    // act
    const response = await forms.openSentForm(ANA_OWN, formId);

    // assert
    expect(response.status).toBe(200);
    const page = await visibleDocument(response);
    const texts = textNodesOf(page);
    expect(texts).toEqual(
      expect.arrayContaining([
        "Check-in form",
        "Sent Tuesday, 8 December 2026 at 12:00 PM",
        "How your week felt",
        "Overall",
        "Training",
        "Kept every session.",
        "Sleep on Tuesday.",
        "Left knee",
        "On the stairs",
        "Not answered",
      ]),
    );
    expect(
      texts.filter((text) => text === "page-1.jpg" || text === "week-1.pdf"),
    ).toEqual(["page-1.jpg", "week-1.pdf"]);
    expect(page).not.toContain("dropped.pdf");
    expect(page).not.toContain("<input");
    expect(page).not.toContain("<textarea");
    expect(page).not.toContain("Remove");
    expect(page).toContain(checkInFormAttachmentPath(week1?.id ?? ""));
  });

  it("leaves out where and when without pain and says no log pages were attached", async () => {
    // arrange
    await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);
    const formId = await anasNewestFormId();

    // act
    const response = await forms.openSentForm(ANA_OWN, formId);

    // assert
    expect(response.status).toBe(200);
    const texts = textNodesOf(await visibleDocument(response));
    expect(texts).toContain("No log pages attached.");
    expect(texts).not.toContain("Where do you feel it?");
  });

  it("answers the page and its data request as not to be stored", async () => {
    // arrange
    await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);
    const formId = await anasNewestFormId();

    // act
    const page = await forms.openSentForm(ANA_OWN, formId);
    const data = await forms.openSentFormData(ANA_OWN, formId);

    // assert
    expect(page.status).toBe(200);
    expect(data.status).toBe(200);
    expect(page.headers.get("cache-control")).toBe(UNSTORED);
    expect(data.headers.get("cache-control")).toBe(UNSTORED);
  });

  it("answers not found alike for another client's form, an id that matches no form and an id that is no identifier, and records only the first", async () => {
    // arrange
    const { formId } = await anaSentPainfulWithFiles();
    const unknownId = randomUUID();

    // act
    const answers = await Promise.all(
      [formId, unknownId, "not-an-id"].map((id) =>
        forms.openSentForm(MARIA_OWN, id),
      ),
    );

    // assert
    expect(answers.map(({ status }) => status)).toEqual([404, 404, 404]);
    expect(
      answers.map((answer) => answer.headers.get("cache-control")),
    ).toEqual([UNSTORED, UNSTORED, UNSTORED]);
    const pages = await Promise.all(answers.map(visibleDocument));
    const texts = pages.map(textNodesOf);
    expect(texts[1]).toEqual(texts[0]);
    expect(texts[2]).toEqual(texts[0]);
    expect(texts[0]).toContain(NOT_FOUND_TITLE);
    for (const page of pages) {
      expect(page).not.toContain("Left knee");
    }
    const refusedAccess = new RegExp(
      `check_in_form_access_refused',\\s+formId: '${formId}',\\s+requesterRole: 'CLIENT'`,
    );
    await vi.waitFor(() => expect(suite.serverOutput()).toMatch(refusedAccess));
    const output = suite.serverOutput();
    expect(output.match(/check_in_form_access_refused/g)).toHaveLength(1);
    expect(output).not.toContain(`formId: '${unknownId}'`);
    expect(output).not.toContain("Left knee");
    expect(output).not.toContain("page-1.jpg");
  });

  it("answers another client's data request as not found, with none of her answers", async () => {
    // arrange
    const { formId } = await anaSentPainfulWithFiles();

    // act
    const response = await forms.openSentFormData(MARIA_OWN, formId);

    // assert
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe(UNSTORED);
    const body = await response.text();
    expect(body).not.toContain("Left knee");
    expect(body).not.toContain("On the stairs");
    expect(body).not.toContain("Kept every session.");
  });

  it("sends a signed-out visitor to sign in, refuses a coach and leads a client whose coaching has ended to /client/ended", async () => {
    // arrange
    await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);
    const formId = await anasNewestFormId();
    const signedOut = await forms.openSentForm(SIGNED_OUT, formId);
    const coach = await forms.openSentForm(COACH_SESSION, formId);
    await endAnasCoaching(rig, lifecycle);

    // act
    const ended = await forms.openSentForm(ANA_OWN, formId);

    // assert
    expect(signedOut.status).toBe(302);
    expect(signedOut.headers.get("location")).toContain("/sign-in");
    expect(coach.status).toBe(403);
    expect(ended.status).toBe(302);
    expect(ended.headers.get("location")).toBe("/client/ended");
  });

  it("still lists a file whose stored bytes are gone, and answers not found when she opens it", async () => {
    // arrange
    const { formId, files } = await anaSentPainfulWithFiles();
    const week1 = fileNamed(files, "week-1.pdf");
    await forms.loseStoredAttachmentFile(week1);

    // act
    const page = await forms.openSentForm(ANA_OWN, formId);
    const opened = await forms.openAttachment(ANA_OWN, week1.id);

    // assert
    expect(page.status).toBe(200);
    expect(textNodesOf(await visibleDocument(page))).toContain("week-1.pdf");
    expect(opened.status).toBe(404);
  });

  it("keeps a sent form as it was when she asks to remove one of its files", async () => {
    // arrange
    const { formId, files } = await anaSentPainfulWithFiles();
    const week1 = fileNamed(files, "week-1.pdf");

    // act
    const removal = await forms.removeAttachment(ANA_OWN, week1.id);

    // assert
    expect(removal.status).toBe(409);
    const page = await forms.openSentForm(ANA_OWN, formId);
    expect(textNodesOf(await visibleDocument(page))).toContain("week-1.pdf");
  });
});

async function anaSentPainfulWithFiles(): Promise<SentWithFiles> {
  const sendId = randomUUID();
  const photo = await addedBy({
    sendId,
    name: "page-1.jpg",
    type: "image/jpeg",
    bytes: await cameraJpegWithOrientationAndLocation(),
  });
  const dropped = await addedBy(pdfUnder(sendId, "dropped.pdf"));
  const week1 = await addedBy(pdfUnder(sendId, "week-1.pdf"));
  await expectStatus(forms.removeAttachment(ANA_OWN, dropped), 204);
  await expectStatus(
    forms.send(
      ANA_OWN,
      forms.validSend({
        sendId,
        answers: PAINFUL,
        attachments: [photo, week1],
      }),
    ),
    200,
  );

  return {
    formId: await anasNewestFormId(),
    files: await forms.attachmentsOfForm(sendId),
  };
}

async function anasNewestFormId(): Promise<string> {
  const list = await forms.openSentForms(ANA_OWN);
  const [newest] = forms.sentFormIdsListedIn(await visibleDocument(list));
  if (!newest) throw new Error("Her list shows no sent form.");

  return newest;
}

async function addedBy(upload: AttachmentUpload): Promise<string> {
  const response = await forms.addAttachment(ANA_OWN, upload);
  if (response.status !== 201) {
    throw new Error(`Adding answered ${response.status}.`);
  }

  return (await response.json()).attachment.id;
}

function pdfUnder(sendId: string, name: string): AttachmentUpload {
  return { sendId, name, type: "application/pdf", bytes: SMALL_PDF };
}

function fileNamed(
  files: CheckInFormAttachmentRow[],
  name: string,
): CheckInFormAttachmentRow {
  const file = files.find(({ fileName }) => fileName === name);
  if (!file) throw new Error(`No sent file named ${name}.`);

  return file;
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
