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

import {
  ApiIntegrationTestSuite,
  CLIENT_MEDIA_KEY_ID,
} from "~integration-test-config/api-integration-test-suite";
import {
  type AttachmentUpload,
  CheckInFormsJourney,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  cameraJpegWithOrientationAndLocation,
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

const MARIA: Visitor = {
  email: "maria.check-in-form-attachments@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const MARIA_OWN = clientSessionOf(MARIA);

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const PDF_SIGNATURE = Buffer.from("%PDF");
const SMALL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);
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
      const sendId = randomUUID();
      const cameraJpeg = await cameraJpegWithOrientationAndLocation();
      await rig.holdClock(DECEMBER_8);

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
      const sendId = randomUUID();
      await rig.holdClock(DECEMBER_8);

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
      const sendId = randomUUID();
      await rig.holdClock(DECEMBER_8);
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
      const sendId = randomUUID();
      await rig.holdClock(DECEMBER_8);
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
      const sentId = randomUUID();
      await rig.holdClock(DECEMBER_8);
      await expectStatus(
        forms.send(ANA_OWN, forms.validSend({ sendId: sentId })),
        200,
      );

      // act
      const alreadySent = await forms.addAttachment(ANA_OWN, pdfUnder(sentId));
      await endAnasCoaching();
      const ended = await forms.addAttachment(ANA_OWN, pdfUnder(randomUUID()));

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

    it("answers a request that is not multipart, has no file or names no send identity as malformed", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const withoutFile = new FormData();
      withoutFile.set("sendId", randomUUID());
      const withoutSendId = new FormData();
      withoutSendId.set("file", new File([SMALL_PDF], "log.pdf"));
      const withBadSendId = new FormData();
      withBadSendId.set("sendId", "not-a-send-identity");
      withBadSendId.set("file", new File([SMALL_PDF], "log.pdf"));

      // act
      const responses = await Promise.all([
        forms.postToAttachments(ANA_OWN, {
          body: JSON.stringify({ sendId: randomUUID() }),
          headers: { "Content-Type": "application/json" },
        }),
        forms.postToAttachments(ANA_OWN, { body: withoutFile }),
        forms.postToAttachments(ANA_OWN, { body: withoutSendId }),
        forms.postToAttachments(ANA_OWN, { body: withBadSendId }),
      ]);

      // assert
      expect(responses.map(({ status }) => status)).toEqual([
        400, 400, 400, 400,
      ]);
      expect(
        await Promise.all(responses.map((response) => response.json())),
      ).toEqual([
        { status: "malformed" },
        { status: "malformed" },
        { status: "malformed" },
        { status: "malformed" },
      ]);
      expect(await forms.attachmentRowsOf(clientId)).toEqual([]);
    });

    it("keeps her at 30 unsent files by dropping the oldest of her other send identities", async () => {
      // arrange
      const clientId = await anaPublished();
      const earlierPages = [randomUUID(), randomUUID(), randomUUID()];
      const fourthPage = randomUUID();
      let minute = 0;
      for (const sendId of earlierPages) {
        minute = await addPdfs({ sendId, count: 10, fromMinute: minute });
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
      const anasSendId = randomUUID();
      await rig.holdClock(DECEMBER_8);
      await expectStatus(
        forms.send(ANA_OWN, forms.validSend({ sendId: anasSendId })),
        200,
      );

      // act
      const response = await forms.addAttachment(
        MARIA_OWN,
        pdfUnder(anasSendId),
      );

      // assert
      expect(response.status).toBe(201);
      expect(await forms.attachmentRowsOf(mariasClientId)).toEqual([
        expect.objectContaining({
          clientId: mariasClientId,
          sendId: anasSendId,
        }),
      ]);
      expect(await forms.attachmentRowsOf(anasClientId)).toEqual([]);
      expect(await forms.storedAttachmentFileCountOf(anasClientId)).toBe(0);
    });
  });
});

/** Ana's beginner plan published at 12:00 UTC on 4 December 2026, the clock held there. */
function anaPublished(): Promise<string> {
  return programs.beginnerPlanPublishedOn(PUBLISHED_AT);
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
