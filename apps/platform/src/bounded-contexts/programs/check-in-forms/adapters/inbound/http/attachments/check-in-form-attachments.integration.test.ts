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

import {
  ApiIntegrationTestSuite,
  CLIENT_MEDIA_KEY_ID,
} from "~integration-test-config/api-integration-test-suite";
import {
  type AttachmentUpload,
  CheckInFormsJourney,
  VALID_ANSWERS,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import {
  type AccountSession,
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  cameraJpegWithOrientationAndLocation,
  imageFactsOf,
  landscapePng,
  smallWebp,
} from "~integration-test-config/sample-images";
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
  sessionId: "sess_check_in_form_attachments_ana_second",
  subjectId: ANA_OWN.subjectId,
};

const MARIA: Visitor = {
  email: "maria.check-in-form-attachments@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const MARIA_OWN = clientSessionOf(MARIA);

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");

const TWENTY_FIVE_HOURS_AFTER_DECEMBER_8 = new Date("2026-12-09T13:00:00.000Z");
const TWENTY_DAYS_AFTER_DECEMBER_8 = new Date("2026-12-28T12:00:00.000Z");
const THIRTY_DAYS_AFTER_DECEMBER_8 = new Date("2027-01-07T12:00:00.000Z");
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const A_YEAR_AFTER_DECEMBER_8 = new Date("2027-12-08T12:00:00.000Z");

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const PDF_SIGNATURE = Buffer.from("%PDF");
const SMALL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);
const LOG_PAGE_TEXT = "Week 3 log: squats felt heavy on Tuesday";
const LOG_PAGE_PDF = Buffer.from(
  `%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n% ${LOG_PAGE_TEXT}\ntrailer << /Root 1 0 R >>\n%%EOF\n`,
);
const NO_ANSWERS = {
  overallFeeling: null,
  energy: null,
  sleep: null,
  sessionsDone: null,
  wentWell: "",
  wasHard: "",
  pain: null,
  painWhere: "",
  painWhen: "",
  nutritionEase: null,
  nutritionComment: "",
  anythingElse: "",
};
const NOT_FOUND_REMOVAL = JSON.stringify({ status: "not-found" });
const WORD_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const WORD_DOCUMENT = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.from("word/document.xml notes of the week"),
]);

describe("check-in form attachments integration", () => {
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

  describe("adding a file to a check-in form", () => {
    it("stores a camera JPEG sealed, as an upright JPEG inside 2400 px without its location", async () => {
      // arrange
      const clientId = await anaPublished();
      const cameraJpeg = await cameraJpegWithOrientationAndLocation();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);

      // act
      const response = await forms.addAttachment(ANA_OWN, {
        sendId,
        name: "page-1.jpg",
        type: "image/jpeg",
        bytes: cameraJpeg,
      });

      // assert
      expect(response.status).toBe(201);
      const answer = await response.json();
      expect(answer).toEqual({
        status: "added",
        attachment: {
          id: expect.any(String),
          kind: "image",
          name: "page-1.jpg",
          sizeBytes: expect.any(Number),
        },
      });
      expect(answer.attachment.sizeBytes).not.toBe(cameraJpeg.byteLength);
      const rows = await forms.attachmentRowsOf(clientId);
      expect(rows).toEqual([
        {
          id: answer.attachment.id,
          clientId,
          sendId,
          formId: null,
          position: null,
          kind: "image",
          fileName: "page-1.jpg",
          sizeBytes: answer.attachment.sizeBytes,
          storedAt: DECEMBER_8,
          storageKey: `${clientId}/check-in-forms/${answer.attachment.id}.bin`,
          keyId: CLIENT_MEDIA_KEY_ID,
        },
      ]);
      const storedFile = await forms.storedAttachmentFileOf(rows[0]);
      expect(storedFile).not.toBeNull();
      expect(storedFile?.subarray(0, JPEG_SIGNATURE.length)).not.toEqual(
        JPEG_SIGNATURE,
      );
    });

    it("stores a PNG and a WebP as JPEG, and a PDF as she sent it, sealed", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);

      // act
      const png = await forms.addAttachment(ANA_OWN, {
        sendId,
        name: "page-2.png",
        type: "image/png",
        bytes: await landscapePng(),
      });
      const webp = await forms.addAttachment(ANA_OWN, {
        sendId,
        name: "page-3.webp",
        type: "image/webp",
        bytes: await smallWebp(),
      });
      const pdf = await forms.addAttachment(ANA_OWN, {
        sendId,
        name: "log.pdf",
        type: "application/pdf",
        bytes: SMALL_PDF,
      });

      // assert
      expect([png.status, webp.status, pdf.status]).toEqual([201, 201, 201]);
      expect(
        [await png.json(), await webp.json(), await pdf.json()].map(
          ({ attachment }) => [attachment.kind, attachment.name],
        ),
      ).toEqual([
        ["image", "page-2.png"],
        ["image", "page-3.webp"],
        ["pdf", "log.pdf"],
      ]);
      const rows = await forms.attachmentRowsOf(clientId);
      const pdfRow = rows.find((row) => row.kind === "pdf");
      expect(pdfRow?.sizeBytes).toBe(SMALL_PDF.byteLength);
      const storedPdf = pdfRow && (await forms.storedAttachmentFileOf(pdfRow));
      expect(storedPdf).not.toBeNull();
      expect(storedPdf?.includes(PDF_SIGNATURE)).toBe(false);
      expect(storedPdf?.includes(SMALL_PDF)).toBe(false);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(3);
    });

    it.each<
      [string, () => Promise<Omit<AttachmentUpload, "sendId">>, number, string]
    >([
      [
        "a Word document",
        async () => ({
          name: "notes.docx",
          type: WORD_TYPE,
          bytes: WORD_DOCUMENT,
        }),
        422,
        "wrong-kind",
      ],
      [
        "text named page.jpg and declared a JPEG",
        async () => ({
          name: "page.jpg",
          type: "image/jpeg",
          bytes: Buffer.from("These are my notes, not a photo."),
        }),
        422,
        "wrong-kind",
      ],
      [
        "an empty file",
        async () => ({
          name: "empty.jpg",
          type: "image/jpeg",
          bytes: new Uint8Array(),
        }),
        422,
        "wrong-kind",
      ],
      [
        "a JPEG cut off after its header",
        async () => ({
          name: "cut.jpg",
          type: "image/jpeg",
          bytes: (await cameraJpegWithOrientationAndLocation()).subarray(
            0,
            200,
          ),
        }),
        422,
        "unreadable",
      ],
      [
        "a JPEG of 10 MiB plus one byte",
        async () => ({
          name: "big.jpg",
          type: "image/jpeg",
          bytes: oversized(JPEG_SIGNATURE),
        }),
        413,
        "too-large",
      ],
      [
        "a PDF of 10 MiB plus one byte",
        async () => ({
          name: "big.pdf",
          type: "application/pdf",
          bytes: oversized(PDF_SIGNATURE),
        }),
        413,
        "too-large",
      ],
    ])(
      "refuses %s and stores nothing",
      async (_case, fileOf, status, refusal) => {
        // arrange
        const clientId = await anaPublished();
        const file = await fileOf();
        await rig.holdClock(DECEMBER_8);

        // act
        const response = await forms.addAttachment(ANA_OWN, {
          sendId: randomUUID(),
          ...file,
        });

        // assert
        expect(response.status).toBe(status);
        expect(await response.json()).toEqual({ status: "refused", refusal });
        expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
        expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(0);
      },
    );

    it("refuses a body far over the limit without reading it", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);

      // act
      const response = await forms.addAttachment(ANA_OWN, {
        sendId: randomUUID(),
        name: "huge.pdf",
        type: "application/pdf",
        bytes: Buffer.alloc(12 * 1024 * 1024),
      });

      // assert
      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({
        status: "refused",
        refusal: "too-large",
      });
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
    });

    it("refuses an eleventh file under one send identity and keeps the ten", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await addPdfs({ sendId, count: 10 });

      // act
      const response = await forms.addAttachment(ANA_OWN, pdfUnder(sendId));

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        status: "refused",
        refusal: "too-many",
      });
      expect(await forms.attachmentRowsOf(clientId)).toHaveLength(10);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(10);
    });

    it("stores exactly ten when two adds arrive together at nine", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await addPdfs({ sendId, count: 9 });

      // act
      const responses = await Promise.all([
        forms.addAttachment(ANA_OWN, pdfUnder(sendId)),
        forms.addAttachment(ANA_OWN, pdfUnder(sendId)),
      ]);

      // assert
      expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
      expect(await forms.attachmentRowsOf(clientId)).toHaveLength(10);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(10);
    });

    it("refuses a client without a published program and stores nothing", async () => {
      // arrange
      const clientId = await programs.clientWithPublishableDraft({
        visitor: ANA,
        purchase: FIRST_PURCHASE,
      });
      await rig.holdClock(DECEMBER_8);

      // act
      const response = await forms.addAttachment(
        ANA_OWN,
        pdfUnder(randomUUID()),
      );

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        status: "refused",
        refusal: "no-program",
      });
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(0);
    });

    it("refuses a send identity whose form is stored, and a client whose coaching has ended, and stores nothing", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sentId = await forms.formSendIdOf(ANA_OWN);
      await expectStatus(
        forms.send(ANA_OWN, forms.validSend({ sendId: sentId })),
        200,
      );
      const nextSendId = await forms.formSendIdOf(ANA_OWN);

      // act
      const alreadySent = await forms.addAttachment(ANA_OWN, pdfUnder(sentId));
      await endAnasCoaching();
      const ended = await forms.addAttachment(ANA_OWN, pdfUnder(nextSendId));

      // assert
      expect([alreadySent.status, ended.status]).toEqual([409, 403]);
      expect([await alreadySent.json(), await ended.json()]).toEqual([
        { status: "refused", refusal: "already-sent" },
        { status: "refused", refusal: "coaching-ended" },
      ]);
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(0);
    });

    it("refuses a signed-out request and a coach's the way a send is refused, and stores nothing", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);

      // act
      const signedOut = await forms.addAttachment(
        SIGNED_OUT,
        pdfUnder(randomUUID()),
      );
      const coach = await forms.addAttachment(
        COACH_SESSION,
        pdfUnder(randomUUID()),
      );

      // assert
      expect(signedOut.status).toBe(302);
      expect(signedOut.headers.get("location")).toContain("/sign-in");
      expect(coach.status).toBe(403);
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(0);
    });

    it("answers a request that is not multipart, has no file, or names no send identity or attachment id as malformed", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const withoutFile = new FormData();
      withoutFile.set("attachmentId", randomUUID());
      withoutFile.set("sendId", randomUUID());
      const withoutSendId = new FormData();
      withoutSendId.set("attachmentId", randomUUID());
      withoutSendId.set("file", new File([SMALL_PDF], "log.pdf"));
      const withBadSendId = new FormData();
      withBadSendId.set("attachmentId", randomUUID());
      withBadSendId.set("sendId", "not-a-send-identity");
      withBadSendId.set("file", new File([SMALL_PDF], "log.pdf"));
      const withoutAttachmentId = new FormData();
      withoutAttachmentId.set("sendId", randomUUID());
      withoutAttachmentId.set("file", new File([SMALL_PDF], "log.pdf"));

      // act
      const responses = await Promise.all([
        forms.postToAttachments(ANA_OWN, {
          body: JSON.stringify({ sendId: randomUUID() }),
          headers: { "Content-Type": "application/json" },
        }),
        forms.postToAttachments(ANA_OWN, { body: withoutFile }),
        forms.postToAttachments(ANA_OWN, { body: withoutSendId }),
        forms.postToAttachments(ANA_OWN, { body: withBadSendId }),
        forms.postToAttachments(ANA_OWN, { body: withoutAttachmentId }),
      ]);

      // assert
      expect(responses.map(({ status }) => status)).toEqual([
        400, 400, 400, 400, 400,
      ]);
      expect(
        await Promise.all(responses.map((response) => response.json())),
      ).toEqual(Array(5).fill({ status: "malformed" }));
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
    });

    it("keeps her at 30 unsent files by dropping the oldest of her other send identities", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const fourthPage = await forms.formSendIdOf(ANA_OWN);
      let minute = 0;
      for (const earlierForm of [randomUUID(), randomUUID(), randomUUID()]) {
        minute = await addPdfs({
          sendId: fourthPage,
          count: 10,
          fromMinute: minute,
        });
        const held = await forms.attachmentRowsOf(clientId);
        await forms.moveAttachmentsUnder({
          attachmentIds: held
            .filter((row) => row.sendId === fourthPage)
            .map(({ id }) => id),
          sendId: earlierForm,
        });
      }
      const earliest = await forms.attachmentRowsOf(clientId);

      // act
      const statuses: number[] = [];
      const heldCounts: number[] = [];
      for (let added = 0; added < 5; added += 1) {
        await rig.holdClock(minutesAfterDecember8(minute + added));
        const response = await forms.addAttachment(
          ANA_OWN,
          pdfUnder(fourthPage),
        );
        statuses.push(response.status);
        heldCounts.push((await forms.attachmentRowsOf(clientId)).length);
      }

      // assert
      expect(statuses).toEqual([201, 201, 201, 201, 201]);
      expect(heldCounts).toEqual([30, 30, 30, 30, 30]);
      const held = await forms.attachmentRowsOf(clientId);
      const dropped = earliest.slice(0, 5);
      expect(held.map(({ id }) => id)).toEqual(
        expect.not.arrayContaining(dropped.map(({ id }) => id)),
      );
      expect(held.filter((row) => row.sendId === fourthPage)).toHaveLength(5);
      for (const row of dropped) {
        expect(await forms.storedAttachmentFileOf(row)).toBeNull();
      }
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(30);
    });

    it("keeps each client's files apart", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const anasClientId = await programs.beginnerPlanPublishedOn(
        PUBLISHED_AT,
        beginnerPlan(squat.id),
      );
      const mariasClientId = await programs.publishedReadingClient(
        MARIA_OWN,
        beginnerPlan(squat.id),
        { visitor: MARIA, purchase: SECOND_PURCHASE },
      );
      await rig.holdClock(DECEMBER_8);
      const anasSendId = await forms.formSendIdOf(ANA_OWN);
      const mariasSendId = await forms.formSendIdOf(MARIA_OWN);
      await expectStatus(
        forms.send(ANA_OWN, forms.validSend({ sendId: anasSendId })),
        200,
      );

      // act
      const underAnas = await forms.addAttachment(
        MARIA_OWN,
        pdfUnder(anasSendId),
      );
      const underHers = await forms.addAttachment(
        MARIA_OWN,
        pdfUnder(mariasSendId),
      );

      // assert
      expect(mariasSendId).not.toBe(anasSendId);
      expect([underAnas.status, underHers.status]).toEqual([409, 201]);
      expect(await forms.attachmentRowsOf(mariasClientId)).toEqual([
        expect.objectContaining({
          clientId: mariasClientId,
          sendId: mariasSendId,
        }),
      ]);
      expect(await forms.attachmentRowsOf(anasClientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(anasClientId)).toBe(0);
    });
  });

  describe("adding a file again under the id her browser made", () => {
    it("answers a tenth add whose answer was lost with the same file when she retries it, storing no second one", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await addPdfs({ sendId, count: 9 });
      const attachmentId = randomUUID();
      await forms.addAttachment(ANA_OWN, { ...pdfUnder(sendId), attachmentId });

      // act
      const retried = await forms.addAttachment(ANA_OWN, {
        ...pdfUnder(sendId),
        attachmentId,
      });

      // assert
      expect(retried.status).toBe(201);
      expect(await retried.json()).toEqual({
        status: "added",
        attachment: {
          id: attachmentId,
          kind: "pdf",
          name: "log.pdf",
          sizeBytes: SMALL_PDF.byteLength,
        },
      });
      expect(await forms.attachmentRowsOf(clientId)).toHaveLength(10);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(10);
    });

    it("refuses an id another client or another of her send identities added as not found, and changes nothing", async () => {
      // arrange
      const { anasClientId, mariasClientId } = await anaAndMariaPublished();
      await rig.holdClock(DECEMBER_8);
      const anasSendId = await forms.formSendIdOf(ANA_OWN);
      const mariasSendId = await forms.formSendIdOf(MARIA_OWN);
      const attachmentId = randomUUID();
      await expectStatus(
        forms.addAttachment(ANA_OWN, { ...pdfUnder(anasSendId), attachmentId }),
        201,
      );
      await forms.moveAttachmentsUnder({
        attachmentIds: [attachmentId],
        sendId: randomUUID(),
      });

      // act
      const answers = await Promise.all([
        forms.addAttachment(MARIA_OWN, {
          ...pdfUnder(mariasSendId),
          attachmentId,
        }),
        forms.addAttachment(ANA_OWN, { ...pdfUnder(anasSendId), attachmentId }),
      ]);

      // assert
      expect(answers.map(({ status }) => status)).toEqual([404, 404]);
      expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual(
        [{ status: "not-found" }, { status: "not-found" }],
      );
      expect(await forms.attachmentRowsOf(anasClientId)).toHaveLength(1);
      expect(await forms.attachmentRowsOf(mariasClientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(mariasClientId)).toBe(0);
      expect(await forms.storedAttachmentFileCountOf(anasClientId)).toBe(1);
    });

    it("records a refused access by role and id when another client adds under her id, with no file name in the output", async () => {
      // arrange
      await anaAndMariaPublished();
      await rig.holdClock(DECEMBER_8);
      const mariasSendId = await forms.formSendIdOf(MARIA_OWN);
      const attachmentId = randomUUID();
      await expectStatus(
        forms.addAttachment(ANA_OWN, {
          ...pdfUnder(await forms.formSendIdOf(ANA_OWN)),
          attachmentId,
        }),
        201,
      );

      // act
      const answer = await forms.addAttachment(MARIA_OWN, {
        ...pdfUnder(mariasSendId),
        name: "marias-probe-log.pdf",
        attachmentId,
      });

      // assert
      expect(answer.status).toBe(404);
      expect(await answer.json()).toEqual({ status: "not-found" });
      const refusedAccess = new RegExp(
        `check_in_form_attachment_access_refused',\\s+attachmentId: '${attachmentId}',\\s+requesterRole: 'CLIENT'`,
      );
      await vi.waitFor(() =>
        expect(suite.serverOutput()).toMatch(refusedAccess),
      );
      expect(suite.serverOutput()).not.toContain("marias-probe-log.pdf");
    });

    it("takes any spelling of her ids when she adds, retries, sends and adds to the sent form", async () => {
      // arrange
      const clientId = await anaPublished();
      const attachmentId = randomUUID();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const upper = {
        ...pdfUnder(sendId.toUpperCase()),
        attachmentId: attachmentId.toUpperCase(),
      };

      // act
      const added = await forms.addAttachment(ANA_OWN, upper);
      const retried = await forms.addAttachment(ANA_OWN, {
        ...pdfUnder(sendId),
        attachmentId,
      });
      const sent = await forms.send(
        ANA_OWN,
        forms.validSend({
          sendId,
          attachments: [attachmentId.toUpperCase()],
        }),
      );
      const addedToSentForm = await forms.addAttachment(ANA_OWN, {
        ...pdfUnder(sendId.toUpperCase()),
      });

      // assert
      expect([
        added.status,
        retried.status,
        sent.status,
        addedToSentForm.status,
      ]).toEqual([201, 201, 200, 409]);
      expect((await added.json()).attachment.id).toBe(attachmentId);
      expect(await addedToSentForm.json()).toEqual({
        status: "refused",
        refusal: "already-sent",
      });
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id }) => id),
      ).toEqual([attachmentId]);
      expect(await forms.attachmentRowsOf(clientId)).toHaveLength(1);
    });
  });

  describe("sending a check-in form with files", () => {
    it("names a listed file whose record is there but whose file is not as gone, and stores nothing", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const kept = await addedBy(ANA_OWN, pdfUnder(sendId));
      const lost = await addedBy(ANA_OWN, pdfUnder(sendId));
      const lostRow = (await forms.attachmentRowsOf(clientId)).find(
        ({ id }) => id === lost.id,
      );
      await forms.loseStoredAttachmentFile(lostRow!);

      // act
      const response = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId, attachments: [kept.id, lost.id] }),
      );

      // assert
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({
        status: "invalid",
        problems: [],
        attachmentsProblem: { reason: "gone", attachmentIds: [lost.id] },
      });
      expect(await forms.sentRowsOf(clientId)).toEqual([]);
      expect(
        (await forms.attachmentRowsOf(clientId)).map(({ formId }) => formId),
      ).toEqual([null, null]);
    });

    it("stores the form and ties exactly the listed files, in the order listed", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const jpg = await addedBy(ANA_OWN, {
        sendId,
        name: "page-1.jpg",
        type: "image/jpeg",
        bytes: await cameraJpegWithOrientationAndLocation(),
      });
      const png = await addedBy(ANA_OWN, {
        sendId,
        name: "page-2.png",
        type: "image/png",
        bytes: await landscapePng(),
      });
      const pdf = await addedBy(ANA_OWN, pdfUnder(sendId));

      // act
      const response = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId, attachments: [pdf.id, jpg.id, png.id] }),
      );

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "sent" });
      expect(await forms.sentRowsOf(clientId)).toHaveLength(1);
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id, position }) => ({
          id,
          position,
        })),
      ).toEqual([
        { id: pdf.id, position: 0 },
        { id: jpg.id, position: 1 },
        { id: png.id, position: 2 },
      ]);
    });

    it("stores a form with no attachments when the request names none or has no attachments field, and removes the file she left out", async () => {
      // arrange
      const { anasClientId, mariasClientId } = await anaAndMariaPublished();
      await rig.holdClock(DECEMBER_8);
      const anasSendId = await forms.formSendIdOf(ANA_OWN);
      const mariasSendId = await forms.formSendIdOf(MARIA_OWN);
      await addedBy(ANA_OWN, pdfUnder(anasSendId));

      // act
      const anas = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId: anasSendId, attachments: [] }),
      );
      const marias = await forms.send(
        MARIA_OWN,
        forms.validSend({ sendId: mariasSendId }),
      );

      // assert
      expect([anas.status, marias.status]).toEqual([200, 200]);
      expect(await forms.sentRowsOf(anasClientId)).toHaveLength(1);
      expect(await forms.sentRowsOf(mariasClientId)).toHaveLength(1);
      expect(await forms.attachmentsOfForm(anasSendId)).toEqual([]);
      expect(await forms.attachmentsOfForm(mariasSendId)).toEqual([]);
      expect(await forms.attachmentRowsOf(anasClientId)).toEqual([]);
    });

    it("keeps her files untouched when an answer is missing, and sends them once it is fixed", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await addPdfs({ sendId, count: 3 });
      const added = (await forms.attachmentRowsOf(clientId)).map(
        ({ id }) => id,
      );
      const { wasHard: _missing, ...withoutWasHard } = VALID_ANSWERS;

      // act
      const refused = await forms.send(
        ANA_OWN,
        forms.validSend({
          sendId,
          answers: withoutWasHard,
          attachments: added,
        }),
      );
      const heldAfterRefusal = await forms.attachmentRowsOf(clientId);
      const fixed = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId, attachments: added }),
      );

      // assert
      expect(refused.status).toBe(422);
      expect(await refused.json()).toEqual({
        status: "invalid",
        problems: [{ field: "wasHard", message: expect.any(String) }],
        attachmentsProblem: null,
      });
      expect(heldAfterRefusal.map(({ formId }) => formId)).toEqual([
        null,
        null,
        null,
      ]);
      expect(fixed.status).toBe(200);
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id }) => id),
      ).toEqual(added);
    });

    it.each<
      [string, (arranging: { anasClientId: string }) => Promise<ListedFiles>]
    >([
      [
        "a file that does not exist",
        async () => {
          const unknownId = randomUUID();

          return { listed: [unknownId], gone: [unknownId] };
        },
      ],
      [
        "another client's file",
        async () => {
          const marias = await addedBy(
            MARIA_OWN,
            pdfUnder(await forms.formSendIdOf(MARIA_OWN)),
          );

          return { listed: [marias.id], gone: [marias.id] };
        },
      ],
      [
        "a file she added under another send identity",
        async () => {
          const earlierForms = await addedBy(
            ANA_OWN,
            pdfUnder(await forms.formSendIdOf(ANA_OWN)),
          );
          await forms.moveAttachmentsUnder({
            attachmentIds: [earlierForms.id],
            sendId: randomUUID(),
          });

          return { listed: [earlierForms.id], gone: [earlierForms.id] };
        },
      ],
      [
        "a file a stored form already carries",
        async () => {
          const storedSendId = await forms.formSendIdOf(ANA_OWN);
          const carried = await addedBy(ANA_OWN, pdfUnder(storedSendId));
          await expectStatus(
            forms.send(
              ANA_OWN,
              forms.validSend({
                sendId: storedSendId,
                attachments: [carried.id],
              }),
            ),
            200,
          );

          return { listed: [carried.id], gone: [carried.id] };
        },
      ],
      [
        "a file of her unfinished form last changed 30 days ago",
        async () => {
          const forgotten = await addedBy(
            ANA_OWN,
            pdfUnder(await forms.formSendIdOf(ANA_OWN)),
          );
          await rig.holdClock(THIRTY_DAYS_AFTER_DECEMBER_8);

          return {
            listed: [forgotten.id],
            gone: [forgotten.id],
            expired: [forgotten.id],
          };
        },
      ],
      [
        "one file twice",
        async () => {
          const twice = await addedBy(
            ANA_OWN,
            pdfUnder(await forms.formSendIdOf(ANA_OWN)),
          );

          return { listed: [twice.id, twice.id], problem: "repeated" };
        },
      ],
      [
        "eleven files",
        async ({ anasClientId }) => {
          await addPdfs({
            sendId: await forms.formSendIdOf(ANA_OWN),
            count: 10,
          });
          const ten = (await forms.attachmentRowsOf(anasClientId)).map(
            ({ id }) => id,
          );
          await rig.holdClock(minutesAfterDecember8(10));

          return { listed: [...ten, randomUUID()], problem: "too-many" };
        },
      ],
    ])(
      "refuses a send listing %s, stores no form and ties nothing",
      async (_case, arrangeFiles) => {
        // arrange
        const { anasClientId, mariasClientId } = await anaAndMariaPublished();
        await rig.holdClock(DECEMBER_8);
        const files = await arrangeFiles({ anasClientId });
        const sendId = await forms.formSendIdOf(ANA_OWN);
        const bothClientsRows = async () => [
          ...(await forms.attachmentRowsOf(anasClientId)),
          ...(await forms.attachmentRowsOf(mariasClientId)),
        ];
        const formsBefore = await forms.sentRowsOf(anasClientId);
        const rowsBefore = await bothClientsRows();

        // act
        const response = await forms.send(
          ANA_OWN,
          forms.validSend({ sendId, attachments: files.listed }),
        );

        // assert
        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({
          status: "invalid",
          problems: [],
          attachmentsProblem:
            "gone" in files
              ? { reason: "gone", attachmentIds: files.gone }
              : { reason: files.problem },
        });
        expect(await forms.sentRowsOf(anasClientId)).toEqual(formsBefore);
        const rowsAfter = await bothClientsRows();
        const expired = "gone" in files ? (files.expired ?? []) : [];
        const isExpired = ({ id }: { id: string }) => expired.includes(id);
        expect(rowsAfter.filter((row) => !isExpired(row))).toEqual(
          rowsBefore.filter((row) => !isExpired(row)),
        );
        expect(
          rowsAfter.filter(isExpired).every(({ formId }) => formId === null),
        ).toBe(true);
      },
    );

    it("answers the same send again as sent, refuses it with another list as already sent, and leaves the form's files as they were", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const first = await addedBy(ANA_OWN, pdfUnder(sendId));
      const second = await addedBy(ANA_OWN, pdfUnder(sendId));
      await expectStatus(
        forms.send(
          ANA_OWN,
          forms.validSend({ sendId, attachments: [first.id] }),
        ),
        200,
      );

      // act
      const again = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId, attachments: [first.id] }),
      );
      const otherList = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId, attachments: [second.id, randomUUID()] }),
      );

      // assert
      expect([again.status, otherList.status]).toEqual([200, 409]);
      expect([await again.json(), await otherList.json()]).toEqual([
        { status: "sent" },
        {
          status: "already-sent",
          nextSend: { kind: "plan-week", day: "2026-12-11" },
        },
      ]);
      expect(await forms.sentRowsOf(clientId)).toHaveLength(1);
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id }) => id),
      ).toEqual([first.id]);
      expect(
        (await forms.attachmentRowsOf(clientId)).map(({ id }) => id),
      ).toEqual([first.id]);
    });

    it("refuses removing a sent file and adding under a stored form's send identity", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const sent = await sentWithOnePdf(sendId);

      // act
      const removed = await forms.removeAttachment(ANA_OWN, sent.id);
      const addedAfter = await forms.addAttachment(ANA_OWN, pdfUnder(sendId));

      // assert
      expect([removed.status, addedAfter.status]).toEqual([409, 409]);
      expect([await removed.json(), await addedAfter.json()]).toEqual([
        { status: "sent" },
        { status: "refused", refusal: "already-sent" },
      ]);
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id }) => id),
      ).toEqual([sent.id]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(1);
    });

    it("still serves her a sent file a year later", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sent = await sentWithOnePdf(await forms.formSendIdOf(ANA_OWN));
      await rig.holdClock(A_YEAR_AFTER_DECEMBER_8);

      // act
      const response = await forms.openAttachment(ANA_OWN, sent.id);

      // assert
      expect(response.status).toBe(200);
      expect(Buffer.from(await response.arrayBuffer())).toEqual(SMALL_PDF);
    });

    it("answers another client 404 for a sent file, for opening and for removing", async () => {
      // arrange
      const { anasClientId } = await anaAndMariaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const sent = await sentWithOnePdf(sendId);

      // act
      const answers = await Promise.all([
        forms.openAttachment(MARIA_OWN, sent.id),
        forms.removeAttachment(MARIA_OWN, sent.id),
      ]);

      // assert
      expect(answers.map(({ status }) => status)).toEqual([404, 404]);
      expect(await Promise.all(answers.map((answer) => answer.text()))).toEqual(
        ["Not Found", NOT_FOUND_REMOVAL],
      );
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id }) => id),
      ).toEqual([sent.id]);
      expect(await forms.storedAttachmentFileCountOf(anasClientId)).toBe(1);
    });

    it("opens a sent file for the coach and answers her 404 for removing it", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const sent = await sentWithOnePdf(sendId);

      // act
      const removed = await forms.removeAttachment(COACH_SESSION, sent.id);
      const opened = await forms.openAttachment(COACH_SESSION, sent.id);

      // assert
      expect([removed.status, opened.status]).toEqual([404, 200]);
      expect(await removed.text()).toBe(NOT_FOUND_REMOVAL);
      expect(Buffer.from(await opened.arrayBuffer())).toEqual(SMALL_PDF);
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id }) => id),
      ).toEqual([sent.id]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(1);
    });

    it("serves the coach a sent photo to look at and a sent PDF to download under its own name, neither ever cached", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const page = await addedBy(ANA_OWN, {
        sendId,
        name: "page-1.jpg",
        type: "image/jpeg",
        bytes: await cameraJpegWithOrientationAndLocation(),
      });
      const log = await addedBy(ANA_OWN, {
        sendId,
        name: 'jurnal săptămâna "10".pdf',
        type: "application/pdf",
        bytes: SMALL_PDF,
      });
      await expectStatus(
        forms.send(
          ANA_OWN,
          forms.validSend({ sendId, attachments: [page.id, log.id] }),
        ),
        200,
      );

      // act
      const photo = await forms.openAttachment(COACH_SESSION, page.id);
      const pdf = await forms.openAttachment(COACH_SESSION, log.id);

      // assert
      expect([photo.status, pdf.status]).toEqual([200, 200]);
      expect(photo.headers.get("content-type")).toBe("image/jpeg");
      expect(photo.headers.get("content-disposition") ?? "inline").toMatch(
        /^inline/,
      );
      expect(photo.headers.get("cache-control")).toBe("private, no-store");
      expect(pdf.headers.get("content-type")).toBe("application/pdf");
      expect(pdf.headers.get("cache-control")).toBe("private, no-store");
      const disposition = pdf.headers.get("content-disposition") ?? "";
      expect(disposition).toMatch(/^attachment;/);
      expect(disposition).toContain(
        "filename*=UTF-8''jurnal%20s%C4%83pt%C4%83m%C3%A2na%20%2210%22.pdf",
      );
      expect(
        await imageFactsOf(new Uint8Array(await photo.arrayBuffer())),
      ).toMatchObject({ format: "jpeg", hasExif: false });
      expect(Buffer.from(await pdf.arrayBuffer())).toEqual(SMALL_PDF);
    });

    it("still opens a sent file for the coach after coaching ended", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sent = await sentWithOnePdf(await forms.formSendIdOf(ANA_OWN));
      await endAnasCoaching();

      // act
      const response = await forms.openAttachment(COACH_SESSION, sent.id);

      // assert
      expect(response.status).toBe(200);
      expect(Buffer.from(await response.arrayBuffer())).toEqual(SMALL_PDF);
    });

    it("ties nothing another place on the same form adds after she sent: its add is refused as already sent", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await addedBy(ANA_OWN, pdfUnder(sendId));
      await expectStatus(forms.send(ANA_OWN, forms.validSend({ sendId })), 200);

      // act
      const addedAfter = await forms.addAttachment(ANA_OWN, pdfUnder(sendId));

      // assert
      expect(addedAfter.status).toBe(409);
      expect(await addedAfter.json()).toEqual({
        status: "refused",
        refusal: "already-sent",
      });
      expect(await forms.sentRowsOf(clientId)).toHaveLength(1);
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
    });

    it("holds no file name and no file content in the application's output, and records a refused access by role and attachment id", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const page = await addedBy(ANA_OWN, {
        sendId,
        name: "page-1.jpg",
        type: "image/jpeg",
        bytes: await cameraJpegWithOrientationAndLocation(),
      });
      const log = await addedBy(ANA_OWN, {
        sendId,
        name: "week-3-log.pdf",
        type: "application/pdf",
        bytes: LOG_PAGE_PDF,
      });
      await expectStatus(
        forms.addAttachment(ANA_OWN, {
          sendId,
          name: "notes.docx",
          type: WORD_TYPE,
          bytes: WORD_DOCUMENT,
        }),
        422,
      );
      await expectStatus(
        forms.send(
          ANA_OWN,
          forms.validSend({ sendId, attachments: [log.id, randomUUID()] }),
        ),
        422,
      );
      await expectStatus(forms.openAttachment(COACH_SESSION, log.id), 404);
      await expectStatus(
        forms.send(
          ANA_OWN,
          forms.validSend({ sendId, attachments: [page.id, log.id] }),
        ),
        200,
      );

      // act
      await expectStatus(forms.openAttachment(COACH_SESSION, log.id), 200);

      // assert
      const refusedAccess = new RegExp(
        `check_in_form_attachment_access_refused',\\s+attachmentId: '${log.id}',\\s+requesterRole: 'COACH'`,
      );
      await vi.waitFor(() =>
        expect(suite.serverOutput()).toMatch(refusedAccess),
      );
      const output = suite.serverOutput();
      for (const leaked of [
        "page-1.jpg",
        "week-3-log.pdf",
        "notes.docx",
        LOG_PAGE_TEXT,
        "word/document.xml",
      ]) {
        expect(output).not.toContain(leaked);
      }
    });
  });

  describe("opening and removing a file", () => {
    it("serves her photo as a private JPEG that is never cached, sniffed or used across origins", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const added = await addedBy(ANA_OWN, {
        sendId: await forms.formSendIdOf(ANA_OWN),
        name: "page-1.jpg",
        type: "image/jpeg",
        bytes: await cameraJpegWithOrientationAndLocation(),
      });

      // act
      const response = await forms.openAttachment(ANA_OWN, added.id);

      // assert
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/jpeg");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("cross-origin-resource-policy")).toBe(
        "same-origin",
      );
      expect(response.headers.get("content-security-policy")).toBe(
        "sandbox; default-src 'none'",
      );
      expect(
        await imageFactsOf(new Uint8Array(await response.arrayBuffer())),
      ).toEqual({ format: "jpeg", width: 1800, height: 2400, hasExif: false });
    });

    it("serves her PDF as a sandboxed download under the name she gave it, also a name with ă and spaces", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const added = await addedBy(ANA_OWN, {
        sendId: await forms.formSendIdOf(ANA_OWN),
        name: "săptămâna 3.pdf",
        type: "application/pdf",
        bytes: SMALL_PDF,
      });

      // act
      const response = await forms.openAttachment(ANA_OWN, added.id);

      // assert
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      const disposition = response.headers.get("content-disposition") ?? "";
      expect(
        disposition.startsWith('attachment; filename="s_pt_m_na 3.pdf"'),
      ).toBe(true);
      expect(disposition).toContain(
        "filename*=UTF-8''s%C4%83pt%C4%83m%C3%A2na%203.pdf",
      );
      expect(response.headers.get("content-security-policy")).toBe(
        "sandbox; default-src 'none'",
      );
      expect(Buffer.from(await response.arrayBuffer())).toEqual(SMALL_PDF);
    });

    it("answers another client, the coach and an unknown id with the same 404 for opening and for removing", async () => {
      // arrange
      const { anasClientId } = await anaAndMariaPublished();
      await rig.holdClock(DECEMBER_8);
      const added = await addedBy(
        ANA_OWN,
        pdfUnder(await forms.formSendIdOf(ANA_OWN)),
      );
      const unknownId = randomUUID();

      // act
      const answers = await Promise.all(
        [
          [MARIA_OWN, added.id],
          [COACH_SESSION, added.id],
          [ANA_OWN, unknownId],
        ].flatMap(([requester, id]) => [
          forms.openAttachment(requester as AccountSession, id as string),
          forms.removeAttachment(requester as AccountSession, id as string),
        ]),
      );

      // assert
      expect(answers.map(({ status }) => status)).toEqual([
        404, 404, 404, 404, 404, 404,
      ]);
      expect(await Promise.all(answers.map((answer) => answer.text()))).toEqual(
        Array(3).fill(["Not Found", NOT_FOUND_REMOVAL]).flat(),
      );
      expect(await forms.attachmentRowsOf(anasClientId)).toHaveLength(1);
      expect(await forms.storedAttachmentFileCountOf(anasClientId)).toBe(1);
    });

    it("refuses a signed-out visitor for opening and removing the way her other requests do, with no file in the answer", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const added = await addedBy(
        ANA_OWN,
        pdfUnder(await forms.formSendIdOf(ANA_OWN)),
      );

      // act
      const opened = await forms.openAttachment(SIGNED_OUT, added.id);
      const removed = await forms.removeAttachment(SIGNED_OUT, added.id);

      // assert
      for (const answer of [opened, removed]) {
        expect(answer.status).toBe(401);
        expect(await answer.text()).not.toContain("%PDF");
      }
      expect(await forms.attachmentRowsOf(clientId)).toHaveLength(1);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(1);
    });

    it("removes her unsent file at once, record and bytes, and answers 404 for it afterwards", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const added = await addedBy(
        ANA_OWN,
        pdfUnder(await forms.formSendIdOf(ANA_OWN)),
      );

      // act
      const removed = await forms.removeAttachment(ANA_OWN, added.id);

      // assert
      expect(removed.status).toBe(204);
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(0);
      expect((await forms.openAttachment(ANA_OWN, added.id)).status).toBe(404);
      const removedAgain = await forms.removeAttachment(ANA_OWN, added.id);
      expect(removedAgain.status).toBe(404);
      expect(await removedAgain.json()).toEqual({ status: "not-found" });
    });

    it("still opens a file no unfinished form holds at 23:59 after she added it and answers 404 from 24:00", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(new Date("2026-12-07T10:00:00.000Z"));
      const added = await addedBy(
        ANA_OWN,
        pdfUnder(await forms.formSendIdOf(ANA_OWN)),
      );
      await forms.moveAttachmentsUnder({
        attachmentIds: [added.id],
        sendId: randomUUID(),
      });

      // act
      await rig.holdClock(new Date("2026-12-08T09:59:00.000Z"));
      const before = await forms.openAttachment(ANA_OWN, added.id);
      await rig.holdClock(new Date("2026-12-08T10:00:00.000Z"));
      const opened = await forms.openAttachment(ANA_OWN, added.id);
      const removed = await forms.removeAttachment(ANA_OWN, added.id);

      // assert
      expect(before.status).toBe(200);
      expect([opened.status, removed.status]).toEqual([404, 404]);
    });
  });

  describe("keeping her files with her unfinished form", () => {
    it("starts an unfinished form with no answers when her first file is added, and her form's page lists the file", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);

      // act
      const added = await addedBy(ANA_OWN, pdfUnder(sendId));

      // assert
      expect(await forms.unfinishedFormRowOf(clientId)).toEqual({
        clientId,
        sendId,
        answers: NO_ANSWERS,
        changedAt: DECEMBER_8,
      });
      expect((await forms.formPageOf(ANA_OWN)).unfinished).toEqual({
        answers: NO_ANSWERS,
        files: [
          {
            id: added.id,
            kind: "pdf",
            name: "log.pdf",
            sizeBytes: SMALL_PDF.byteLength,
          },
        ],
      });
    });

    it("keeps her file past 24 hours: her page lists it, it opens and it is sent", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const added = await addedBy(ANA_OWN, pdfUnder(sendId));
      await rig.holdClock(TWENTY_FIVE_HOURS_AFTER_DECEMBER_8);

      // act
      const listed = (await forms.formPageOf(ANA_OWN)).unfinished?.files;
      const opened = await forms.openAttachment(ANA_OWN, added.id);
      const sent = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId, attachments: [added.id] }),
      );

      // assert
      expect(listed?.map(({ id }) => id)).toEqual([added.id]);
      expect(opened.status).toBe(200);
      expect(Buffer.from(await opened.arrayBuffer())).toEqual(SMALL_PDF);
      expect(sent.status).toBe(200);
      expect(
        (await forms.attachmentsOfForm(sendId)).map(({ id }) => id),
      ).toEqual([added.id]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(1);
    });

    it("no longer opens her file or shows her unfinished form 30 days after its last change, before anything is deleted, and does one millisecond earlier", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const added = await addedBy(
        ANA_OWN,
        pdfUnder(await forms.formSendIdOf(ANA_OWN)),
      );

      // act
      await rig.holdClock(new Date(THIRTY_DAYS_AFTER_DECEMBER_8.getTime() - 1));
      const openedJustBefore = await forms.openAttachment(ANA_OWN, added.id);
      const pageJustBefore = await forms.formPageOf(ANA_OWN);
      await rig.holdClock(THIRTY_DAYS_AFTER_DECEMBER_8);
      const opened = await forms.openAttachment(ANA_OWN, added.id);
      const page = await forms.formPageOf(ANA_OWN);

      // assert
      expect(openedJustBefore.status).toBe(200);
      expect(pageJustBefore.unfinished?.files).toHaveLength(1);
      expect(opened.status).toBe(404);
      expect(page.unfinished).toBeNull();
      expect(await forms.unfinishedFormRowOf(clientId)).not.toBeNull();
      expect(await forms.attachmentRowsOf(clientId)).toHaveLength(1);
    });

    it.each<
      [string, (form: { sendId: string; otherId: string }) => Promise<Response>]
    >([
      [
        "a save of her answers",
        ({ sendId }) =>
          forms.keepUnfinished(ANA_OWN, { sendId, answers: VALID_ANSWERS }),
      ],
      [
        "the removal of another of her files",
        ({ otherId }) => forms.removeAttachment(ANA_OWN, otherId),
      ],
    ])("restarts the 30 days of her files with %s", async (_change, change) => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const kept = await addedBy(ANA_OWN, pdfUnder(sendId));
      const other = await addedBy(ANA_OWN, pdfUnder(sendId));
      await rig.holdClock(TWENTY_DAYS_AFTER_DECEMBER_8);

      // act
      const changed = await change({ sendId, otherId: other.id });
      await rig.holdClock(THIRTY_DAYS_AFTER_DECEMBER_8);
      const openedAfterThirtyDays = await forms.openAttachment(
        ANA_OWN,
        kept.id,
      );
      await rig.holdClock(
        new Date(TWENTY_DAYS_AFTER_DECEMBER_8.getTime() + THIRTY_DAYS_MS),
      );
      const openedThirtyDaysAfterTheChange = await forms.openAttachment(
        ANA_OWN,
        kept.id,
      );

      // assert
      expect(changed.status).toBe(204);
      expect(openedAfterThirtyDays.status).toBe(200);
      expect(openedThirtyDaysAfterTheChange.status).toBe(404);
    });

    it("starts an empty form with only her new file when she adds one after the 30 days, before any clean-up, and deletes the old file", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      const old = await addedBy(ANA_OWN, pdfUnder(sendId));
      await expectStatus(
        forms.keepUnfinished(ANA_OWN, { sendId, answers: VALID_ANSWERS }),
        204,
      );
      await rig.holdClock(THIRTY_DAYS_AFTER_DECEMBER_8);

      // act
      const added = await addedBy(ANA_OWN, pdfUnder(sendId));
      const page = await forms.formPageOf(ANA_OWN);

      // assert
      expect(page.unfinished).toEqual({
        answers: NO_ANSWERS,
        files: [expect.objectContaining({ id: added.id })],
      });
      expect((await forms.openAttachment(ANA_OWN, old.id)).status).toBe(404);
      expect(
        (await forms.attachmentRowsOf(clientId)).map(({ id }) => id),
      ).toEqual([added.id]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(1);
    });

    it("keeps none of her old files when she saves answers after the 30 days, before any clean-up", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await addedBy(ANA_OWN, pdfUnder(sendId));
      await rig.holdClock(THIRTY_DAYS_AFTER_DECEMBER_8);

      // act
      const saved = await forms.keepUnfinished(ANA_OWN, {
        sendId,
        answers: VALID_ANSWERS,
      });
      const page = await forms.formPageOf(ANA_OWN);

      // assert
      expect(saved.status).toBe(204);
      expect(page.unfinished?.files).toEqual([]);
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(clientId)).toBe(0);
    });

    it("lists the files two of her sessions added, each under the send identity its own page gave, in both sessions", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const fromFirst = await addedBy(
        ANA_OWN,
        pdfUnder(await forms.formSendIdOf(ANA_OWN)),
      );
      await rig.holdClock(minutesAfterDecember8(1));
      const fromSecond = await addedBy(
        ANA_SECOND,
        pdfUnder(await forms.formSendIdOf(ANA_SECOND)),
      );

      // act
      const pages = await Promise.all([
        forms.formPageOf(ANA_OWN),
        forms.formPageOf(ANA_SECOND),
      ]);

      // assert
      expect(
        pages.map((page) => page.unfinished?.files.map(({ id }) => id)),
      ).toEqual([
        [fromFirst.id, fromSecond.id],
        [fromFirst.id, fromSecond.id],
      ]);
    });
  });
});

/** Ana's beginner plan published at 12:00 UTC on 4 December 2026, the clock held there. */
function anaPublished(): Promise<string> {
  return programs.beginnerPlanPublishedOn(PUBLISHED_AT);
}

async function addedBy(
  requester: AccountSession,
  upload: AttachmentUpload,
): Promise<{ id: string }> {
  const response = await forms.addAttachment(requester, upload);

  if (response.status !== 201) {
    throw new Error(`Adding answered ${response.status}.`);
  }

  return (await response.json()).attachment;
}

async function anaAndMariaPublished(): Promise<{
  anasClientId: string;
  mariasClientId: string;
}> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const anasClientId = await programs.beginnerPlanPublishedOn(
    PUBLISHED_AT,
    beginnerPlan(squat.id),
  );
  const mariasClientId = await programs.publishedReadingClient(
    MARIA_OWN,
    beginnerPlan(squat.id),
    { visitor: MARIA, purchase: SECOND_PURCHASE },
  );

  return { anasClientId, mariasClientId };
}

function pdfUnder(sendId: string): AttachmentUpload {
  return { sendId, name: "log.pdf", type: "application/pdf", bytes: SMALL_PDF };
}

function oversized(signature: Buffer): Buffer {
  const bytes = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1);
  signature.copy(bytes);

  return bytes;
}

function minutesAfterDecember8(minutes: number): Date {
  return new Date(DECEMBER_8.getTime() + minutes * 60_000);
}

/** Adds PDFs one minute apart from the given minute after noon on 8 December, answering the next free minute. */
async function addPdfs(adding: {
  sendId: string;
  count: number;
  fromMinute?: number;
}): Promise<number> {
  const from = adding.fromMinute ?? 0;
  for (let index = 0; index < adding.count; index += 1) {
    await rig.holdClock(minutesAfterDecember8(from + index));
    await expectStatus(
      forms.addAttachment(ANA_OWN, pdfUnder(adding.sendId)),
      201,
    );
  }

  return from + adding.count;
}

async function endAnasCoaching(): Promise<void> {
  await expectStatus(
    lifecycle.deliverEvent({
      id: "evt_check_in_form_attachments_coaching_ended",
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

type ListedFiles =
  | { listed: string[]; gone: string[]; expired?: string[] }
  | { listed: string[]; problem: "repeated" | "too-many" };

/** Adds one PDF under the send identity and sends the form carrying it. */
async function sentWithOnePdf(sendId: string): Promise<{ id: string }> {
  const added = await addedBy(ANA_OWN, pdfUnder(sendId));
  await expectStatus(
    forms.send(ANA_OWN, forms.validSend({ sendId, attachments: [added.id] })),
    200,
  );

  return added;
}
