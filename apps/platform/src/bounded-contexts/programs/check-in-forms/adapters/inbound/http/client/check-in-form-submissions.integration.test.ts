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
  type SentEmail,
} from "~integration-test-config/api-integration-test-suite";
import { CheckInsJourney } from "~integration-test-config/check-ins-journey";
import {
  type AttachmentUpload,
  CheckInFormsJourney,
  VALID_ANSWERS,
  type CheckInFormAnswersBody,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import { NotificationsJourney } from "~integration-test-config/notifications-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  stripeInvoiceObject,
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
import {
  resendFailsWithoutVerdict,
  resendRejects,
} from "~integration-test-config/wire-mock/expectations/resend-emails";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const COACH_EMAIL = "eli@evoa.fit";
const PRODUCT_EMAIL_REPLY_TO = "replies@evoa.fit";

const suite = new ApiIntegrationTestSuite({
  environment: {
    ASSESSMENT_CALL_COACH_EMAIL: COACH_EMAIL,
    PRODUCT_EMAIL_REPLY_TO,
  },
});
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const checkIns = new CheckInsJourney(rig);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const notifications = new NotificationsJourney(rig);
const forms = new CheckInFormsJourney(rig);

const ANA_OWN = clientSessionOf(ANA);

const MARIA: Visitor = {
  email: "maria.check-in-forms@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const MARIA_OWN = clientSessionOf(MARIA);

const ASSESSMENT_VISITOR: Visitor = {
  email: "ioana.check-in-forms@example.com",
  firstName: "Ioana",
  gender: "female",
  lastName: "Vlad",
};

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_5 = new Date("2026-12-05T12:00:00.000Z");
const DECEMBER_6 = new Date("2026-12-06T12:00:00.000Z");
const BEFORE_THE_7_DECEMBER_CALL = new Date("2026-12-07T07:59:00.000Z");
const THE_7_DECEMBER_CALL = new Date("2026-12-07T08:00:00.000Z");
const DECEMBER_7_NOON = new Date("2026-12-07T12:00:00.000Z");
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");
const DECEMBER_9 = new Date("2026-12-09T12:00:00.000Z");
const DECEMBER_10 = new Date("2026-12-10T12:00:00.000Z");
const LATE_ON_10_DECEMBER = new Date("2026-12-10T22:30:00.000Z");
const DECEMBER_11 = new Date("2026-12-11T12:00:00.000Z");
const DECEMBER_13 = new Date("2026-12-13T12:00:00.000Z");
const THE_14_DECEMBER_CALL = new Date("2026-12-14T08:00:00.000Z");
const DECEMBER_15 = new Date("2026-12-15T12:00:00.000Z");
const BEFORE_THE_NEW_TIME = new Date("2026-12-16T07:59:00.000Z");
const THE_NEW_TIME = new Date("2026-12-16T08:00:00.000Z");
const THE_21_DECEMBER_CALL = new Date("2026-12-21T08:00:00.000Z");
const BEFORE_THE_LAST_CALL = new Date("2027-02-27T12:00:00.000Z");
const THE_LAST_CALL = new Date("2027-03-01T08:00:00.000Z");
const AFTER_THE_LAST_CALL = new Date("2027-03-02T12:00:00.000Z");
const MARCH_5 = new Date("2027-03-05T12:00:00.000Z");
const MARCH_10 = new Date("2027-03-10T12:00:00.000Z");
const MARCH_11 = new Date("2027-03-11T12:00:00.000Z");
const MARCH_12 = new Date("2027-03-12T12:00:00.000Z");
const THE_FIRST_RENEWED_CALL = new Date("2027-03-08T08:00:00.000Z");
const RENEWED_THROUGH = new Date("2027-06-04T12:00:00.000Z");

const MONDAY_MORNINGS = { weekday: "monday", hour: 10 } as const;
const THURSDAY_MORNINGS = { weekday: "thursday", hour: 10 } as const;

const COACH_SETTINGS_API = "/api/coach-schedule/settings";

const COACH_MORNINGS_AND_EVENINGS = {
  timeZone: "Europe/Bucharest",
  weekdays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  startHour: 9,
  endHour: 20,
  meetingLink: "https://meet.example/eli-check-in-forms",
};

const SENT = { status: "sent" };

const FORM_SENT_BELL_KIND = "check-in-form.sent";
const FORM_SENT_EMAIL_KEYS = "check-in-form-sent:";

const DISTINCTIVE_ANSWERS = {
  wentWell: "Zebra-striped deadlifts felt light.",
  wasHard: "Quokka-level tiredness on Thursday.",
  nutritionComment: "Marzipan before every session.",
  anythingElse: "Xylophone practice ran late.",
};

const LOG_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);

describe("check-in form submissions integration", () => {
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

  describe("sending a check-in form", () => {
    it("stores one form with her twelve trimmed answers, her program, the server's moment and what it counts for", async () => {
      // arrange
      const clientId = await anaPublished();
      const [program] = await programs.programRowsOf(clientId);
      const send = forms.validSend({
        answers: {
          overallFeeling: 4,
          energy: 3,
          sleep: 5,
          sessionsDone: 3,
          wentWell: "  Kept every session.  ",
          wasHard: " Sleep on Tuesday. ",
          pain: true,
          painWhere: "  Left knee ",
          painWhen: " On the stairs ",
          nutritionEase: 2,
          nutritionComment: "  Too much rice. ",
          anythingElse: "   ",
        },
      });
      await rig.holdClock(DECEMBER_8);

      // act
      const response = await forms.send(ANA_OWN, send);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(SENT);
      expect(await forms.sentRowsOf(clientId)).toEqual([
        {
          clientId,
          programId: program?.id,
          sendId: send.sendId,
          sentAt: DECEMBER_8,
          planWeek: 1,
          weeklyCallId: null,
          overallFeeling: 4,
          energy: 3,
          sleep: 5,
          sessionsDone: 3,
          wentWell: "Kept every session.",
          wasHard: "Sleep on Tuesday.",
          pain: true,
          painWhere: "Left knee",
          painWhen: "On the stairs",
          nutritionEase: 2,
          nutritionComment: "Too much rice.",
          anythingElse: null,
        },
      ]);
    });

    it("stores neither where nor when when pain is no, also when the request carried them", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);

      // act
      const response = await forms.send(
        ANA_OWN,
        sendOf({ pain: false, painWhere: "Left knee", painWhen: "Mornings" }),
      );

      // assert
      expect(response.status).toBe(200);
      expect(await forms.sentRowsOf(clientId)).toEqual([
        expect.objectContaining({
          pain: false,
          painWhere: null,
          painWhen: null,
        }),
      ]);
    });

    it("refuses a client whose program is not published and stores nothing", async () => {
      // arrange
      const clientId = await programs.clientWithPublishableDraft({
        visitor: ANA,
        purchase: FIRST_PURCHASE,
      });

      // act
      const response = await forms.send(ANA_OWN, forms.validSend());

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ status: "no-form" });
      expect(await forms.sentRowsOf(clientId)).toEqual([]);
    });

    it("refuses a client whose coaching has ended and stores nothing", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      await endAnasCoaching();

      // act
      const response = await forms.send(ANA_OWN, forms.validSend());

      // assert
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ status: "refused" });
      expect(await forms.sentRowsOf(clientId)).toEqual([]);
    });

    it("refuses a signed-out request and a coach's, and stores nothing", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);

      // act
      const signedOut = await forms.send(SIGNED_OUT, forms.validSend());
      const coach = await forms.send(COACH_SESSION, forms.validSend());

      // assert
      expect(signedOut.status).toBe(302);
      expect(signedOut.headers.get("location")).toContain("/sign-in");
      expect(coach.status).toBe(403);
      expect(await forms.sentRowsOf(clientId)).toEqual([]);
    });

    it.each<[string, Partial<CheckInFormAnswersBody>, string[]]>([
      ["a rating of 0", { overallFeeling: 0 }, ["overallFeeling"]],
      ["a rating of 6", { energy: 6 }, ["energy"]],
      ["sessions done of -1", { sessionsDone: -1 }, ["sessionsDone"]],
      ["sessions done of 100", { sessionsDone: 100 }, ["sessionsDone"]],
      ["sessions done of 2.5", { sessionsDone: 2.5 }, ["sessionsDone"]],
      [
        "a text of 2,001 characters",
        { wasHard: "a".repeat(2001) },
        ["wasHard"],
      ],
      ["a missing required answer", { sleep: undefined }, ["sleep"]],
      [
        "a text holding a null character",
        { anythingElse: "Knee\u0000 sore." },
        ["anythingElse"],
      ],
      [
        "pain yes without where and when",
        { pain: true, painWhere: "", painWhen: "" },
        ["painWhere", "painWhen"],
      ],
    ])(
      "refuses %s with the problem at its field and stores nothing",
      async (_case, answers, fields) => {
        // arrange
        const clientId = await anaPublished();
        await rig.holdClock(DECEMBER_8);

        // act
        const response = await forms.send(ANA_OWN, sendOf(answers));

        // assert
        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({
          status: "invalid",
          problems: fields.map((field) => ({
            field,
            message: expect.any(String),
          })),
          attachmentsProblem: null,
        });
        expect(await forms.sentRowsOf(clientId)).toEqual([]);
      },
    );

    it("answers the same send twice as sent and stores one form", async () => {
      // arrange
      const clientId = await anaPublished();
      const send = forms.validSend();
      await rig.holdClock(DECEMBER_8);

      // act
      const first = await forms.send(ANA_OWN, send);
      const repeat = await forms.send(ANA_OWN, send);

      // assert
      expect([first.status, repeat.status]).toEqual([200, 200]);
      expect([await first.json(), await repeat.json()]).toEqual([SENT, SENT]);
      expect(await forms.sentRowsOf(clientId)).toHaveLength(1);
    });

    it("refuses a stored send's identity with different answers once her turn has moved on, naming no next send, and leaves the stored form as it was", async () => {
      // arrange
      const clientId = await anaPublished();
      const send = forms.validSend();
      await rig.holdClock(DECEMBER_8);
      await expectSent(forms.send(ANA_OWN, send));
      const stored = await forms.sentRowsOf(clientId);
      await rig.holdClock(DECEMBER_11);

      // act
      const response = await forms.send(ANA_OWN, {
        ...send,
        answers: { ...VALID_ANSWERS, wentWell: "Something else entirely." },
      });

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        status: "already-sent",
        nextSend: null,
      });
      expect(await forms.sentRowsOf(clientId)).toEqual(stored);
    });

    it("ends her unfinished form when she sends: its row and the file she left out go, and her next turn opens empty under a new send identity", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await expectStatus(
        forms.keepUnfinished(ANA_OWN, { sendId, answers: VALID_ANSWERS }),
        204,
      );
      const sentFile = await forms.addedAttachmentId(ANA_OWN, pdfUnder(sendId));
      const leftOut = await forms.addedAttachmentId(ANA_OWN, pdfUnder(sendId));
      const leftOutRow = (await forms.attachmentRowsOf(clientId)).find(
        ({ id }) => id === leftOut,
      );

      // act
      const response = await forms.send(
        ANA_OWN,
        forms.validSend({ sendId, attachments: [sentFile] }),
      );

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(SENT);
      expect(await forms.unfinishedFormRowOf(clientId)).toBeNull();
      expect(await forms.attachmentRowsOf(clientId)).toEqual([
        expect.objectContaining({ id: sentFile, formId: expect.any(String) }),
      ]);
      expect(leftOutRow).toBeDefined();
      expect(
        leftOutRow && (await forms.storedAttachmentFileOf(leftOutRow)),
      ).toBeNull();
      await rig.holdClock(DECEMBER_11);
      const nextTurn = await forms.formPageOf(ANA_OWN);
      expect(nextTurn.unfinished).toBeNull();
      expect(nextTurn.sendId).not.toBeNull();
      expect(nextTurn.sendId).not.toBe(sendId);
    });

    it("refuses the send of a second session with different answers once the first has sent, keeps the first's answers, and still answers the first's repeat as sent", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const firstSessionsSendId = await forms.formSendIdOf(ANA_OWN);
      const secondSessionsSendId = await forms.formSendIdOf(ANA_OWN);
      const firstSessionsSend = forms.validSend({
        sendId: firstSessionsSendId,
      });
      await expectSent(forms.send(ANA_OWN, firstSessionsSend));

      // act
      const stale = await forms.send(
        ANA_OWN,
        forms.validSend({
          sendId: secondSessionsSendId,
          answers: { ...VALID_ANSWERS, wentWell: "From the other phone." },
        }),
      );
      const retry = await forms.send(ANA_OWN, firstSessionsSend);

      // assert
      expect(secondSessionsSendId).toBe(firstSessionsSendId);
      expect(stale.status).toBe(409);
      expect(await stale.json()).toEqual(alreadySentUntilDay("2026-12-11"));
      expect(retry.status).toBe(200);
      expect(await retry.json()).toEqual(SENT);
      expect(await forms.sentRowsOf(clientId)).toEqual([
        expect.objectContaining({
          sendId: firstSessionsSendId,
          wentWell: VALID_ANSWERS.wentWell,
        }),
      ]);
    });

    it("stores each client's form for herself, and one client's send identity neither changes nor uses up the other's", async () => {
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
      const sendId = randomUUID();
      await rig.holdClock(DECEMBER_8);

      // act
      const marias = await forms.send(
        MARIA_OWN,
        sendOf({ wentWell: "Maria's week." }, { sendId }),
      );
      const anas = await forms.send(
        ANA_OWN,
        sendOf({ wentWell: "Ana's week." }, { sendId }),
      );

      // assert
      expect([marias.status, anas.status]).toEqual([200, 200]);
      expect(await forms.sentRowsOf(mariasClientId)).toEqual([
        expect.objectContaining({
          clientId: mariasClientId,
          sendId,
          wentWell: "Maria's week.",
        }),
      ]);
      expect(await forms.sentRowsOf(anasClientId)).toEqual([
        expect.objectContaining({
          clientId: anasClientId,
          sendId,
          wentWell: "Ana's week.",
        }),
      ]);
    });

    it("ignores a client, a moment, a plan week and a weekly call named in the request", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await rig.holdClock(DECEMBER_8);

      // act
      const response = await forms.send(
        ANA_OWN,
        forms.validSend({
          clientId: randomUUID(),
          programId: randomUUID(),
          sentAt: "2026-12-01T00:00:00.000Z",
          planWeek: 9,
          weeklyCallId: weeks.idAt(THE_21_DECEMBER_CALL),
        }),
      );

      // assert
      expect(response.status).toBe(200);
      expect(await forms.sentRowsOf(clientId)).toEqual([
        expect.objectContaining({
          clientId,
          sentAt: DECEMBER_8,
          planWeek: 1,
          weeklyCallId: weeks.idAt(THE_14_DECEMBER_CALL),
        }),
      ]);
    });

    it.each<[string, unknown]>([
      ["an unknown time zone", "Nowhere/Zone"],
      ["no time zone", undefined],
      ["a time zone that is not text", 42],
      ["a time zone longer than any", "Europe/".padEnd(200, "x")],
    ])(
      "stores a form sent with %s, counting her day in UTC",
      async (_case, timeZone) => {
        // arrange
        const clientId = await anaPublished();
        await rig.holdClock(LATE_ON_10_DECEMBER);

        // act
        const response = await forms.send(
          ANA_OWN,
          forms.validSend({ timeZone }),
        );

        // assert
        expect(response.status).toBe(200);
        expect(await forms.sentRowsOf(clientId)).toEqual([
          expect.objectContaining({ planWeek: 1 }),
        ]);
      },
    );

    it("refuses a body that is not JSON and one over 64 kB, and stores nothing", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);

      // act
      const notJson = await forms.send(ANA_OWN, "{ not json");
      const tooLarge = await forms.send(
        ANA_OWN,
        sendOf({ anythingElse: "a".repeat(64 * 1024) }),
      );

      // assert
      expect([notJson.status, tooLarge.status]).toEqual([400, 400]);
      expect([await notJson.json(), await tooLarge.json()]).toEqual([
        { status: "malformed" },
        { status: "malformed" },
      ]);
      expect(await forms.sentRowsOf(clientId)).toEqual([]);
    });

    it("creates and changes no check-in call and tells the client nothing", async () => {
      // arrange
      const clientId = await anaPublished();
      await mondayCallsOf(clientId);
      await rig.holdClock(DECEMBER_8);
      const callsBefore = await checkIns.checkInRowsOf(clientId);
      const herEmailsBefore = await emailsTo(ANA.email);
      const herBellBefore = await notifications.entriesOf(ANA_OWN);

      // act
      const response = await forms.send(
        ANA_OWN,
        sendOf({ pain: true, painWhere: "Left knee", painWhen: "Mornings" }),
      );

      // assert
      expect(response.status).toBe(200);
      expect(await checkIns.checkInRowsOf(clientId)).toEqual(callsBefore);
      expect(await emailsTo(ANA.email)).toEqual(herEmailsBefore);
      expect(await notifications.entriesOf(ANA_OWN)).toEqual(herBellBefore);
    });
  });

  describe("telling the coach a form was sent", () => {
    it("tells the coach in her bell and by email when a form is sent", async () => {
      // arrange
      const clientId = await anaPublished();
      await openCoachMornings();
      await rig.holdClock(LATE_ON_10_DECEMBER);
      const bellBefore = await formSentBellEntries();
      const emailsBefore = await formSentEmails();

      // act
      const response = await forms.send(ANA_OWN, sendOf({ pain: false }));

      // assert
      const formId = await onlyFormIdOf(clientId);
      const formPage = `/coach/clients/${clientId}/check-in-forms/${formId}`;
      const [email, ...otherEmails] = await formSentEmails();
      expect(response.status).toBe(200);
      expect([bellBefore, emailsBefore]).toEqual([[], []]);
      expect(await formSentBellEntries()).toEqual([
        {
          id: expect.any(String),
          kind: FORM_SENT_BELL_KIND,
          facts: {
            formId,
            clientId,
            clientName: "Ana Popescu",
            pain: "none",
          },
          arrivedAt: LATE_ON_10_DECEMBER.toISOString(),
          unread: true,
        },
      ]);
      expect(otherEmails).toEqual([]);
      expect(email).toMatchObject({
        to: COACH_EMAIL,
        subject: "Ana Popescu sent her check-in form",
        replyTo: PRODUCT_EMAIL_REPLY_TO,
      });
      expect(email?.html).toContain(formPage);
      expect(email?.text).toContain(formPage);
      expect(email?.html).toContain("Friday, 11 December 2026");
      expect(email?.text).toContain("Friday, 11 December 2026");
    });

    it("says she reported pain and repeats none of her answers", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(DECEMBER_8);
      const answers = {
        ...DISTINCTIVE_ANSWERS,
        pain: true,
        painWhere: "Left knee",
        painWhen: "Mornings",
      };

      // act
      const response = await forms.send(ANA_OWN, sendOf(answers));

      // assert
      const [email] = await formSentEmails();
      const [bellEntry] = await formSentBellEntries();
      expect(response.status).toBe(200);
      expect(email?.html).toContain("She reported pain or discomfort.");
      expect(email?.text).toContain("She reported pain or discomfort.");
      expect(email?.subject).not.toMatch(/pain/i);
      for (const answer of [
        "Left knee",
        "Mornings",
        ...Object.values(DISTINCTIVE_ANSWERS),
      ]) {
        expect(email?.subject).not.toContain(answer);
        expect(email?.html).not.toContain(answer);
        expect(email?.text).not.toContain(answer);
      }
      expect(bellEntry?.facts).toEqual({
        formId: await onlyFormIdOf(clientId),
        clientId,
        clientName: "Ana Popescu",
        pain: "reported",
      });
    });

    it("mentions no pain when she reported none", async () => {
      // arrange
      await anaPublished();
      await rig.holdClock(DECEMBER_8);

      // act
      const response = await forms.send(ANA_OWN, sendOf({ pain: false }));

      // assert
      const [email] = await formSentEmails();
      expect(response.status).toBe(200);
      expect(email?.subject).toBe("Ana Popescu sent her check-in form");
      expect(email?.html).not.toMatch(/pain/i);
      expect(email?.text).not.toMatch(/pain/i);
    });

    it.each([
      ["the email is refused", resendRejects],
      ["the provider gives no verdict", resendFailsWithoutVerdict],
    ])(
      "keeps the form and the bell notification when %s",
      async (_case, emailFailure) => {
        // arrange
        const clientId = await anaPublished();
        await rig.holdClock(DECEMBER_8);
        await suite.wireMock.stub(emailFailure(FORM_SENT_EMAIL_KEYS));

        // act
        const response = await forms.send(ANA_OWN, forms.validSend());

        // assert
        const formId = await onlyFormIdOf(clientId);
        const coachOpens = await forms.openClientsForm(COACH_SESSION, {
          clientId,
          formId,
        });
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual(SENT);
        expect(coachOpens.status).toBe(200);
        expect(await formSentBellEntries()).toEqual([
          expect.objectContaining({
            facts: expect.objectContaining({ formId }),
            unread: true,
          }),
        ]);
        expect(await formSentEmails()).toHaveLength(1);
      },
    );

    it("tells the coach once for a repeated send", async () => {
      // arrange
      const clientId = await anaPublished();
      const send = forms.validSend();
      await rig.holdClock(DECEMBER_8);

      // act
      const first = await forms.send(ANA_OWN, send);
      await rig.holdClock(DECEMBER_9);
      const repeat = await forms.send(ANA_OWN, send);

      // assert
      expect([first.status, repeat.status]).toEqual([200, 200]);
      expect(await forms.sentRowsOf(clientId)).toHaveLength(1);
      expect(await formSentBellEntries()).toHaveLength(1);
      expect(await formSentEmails()).toHaveLength(1);
    });
  });

  describe("one form per turn with weekly calls", () => {
    it("stores a form before 08:00 UTC on 7 December for that call and refuses a second one", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(DECEMBER_6));
      await rig.holdClock(BEFORE_THE_7_DECEMBER_CALL);

      // act
      const second = await forms.send(ANA_OWN, forms.validSend());

      // assert
      expect(second.status).toBe(409);
      expect(await second.json()).toEqual(
        alreadySentUntilCall(THE_7_DECEMBER_CALL),
      );
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_7_DECEMBER_CALL), planWeek: 1 },
      ]);
    });

    it("lets her send from 08:00 UTC on 7 December for the 14 December call", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(DECEMBER_6));

      // act
      const response = await sendAt(THE_7_DECEMBER_CALL);

      // assert
      expect(response.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_7_DECEMBER_CALL), planWeek: 1 },
        { weeklyCallId: weeks.idAt(THE_14_DECEMBER_CALL), planWeek: 1 },
      ]);
    });

    it("keeps counting a form for the 14 December call after the coach cancels it, and opens her next turn at 08:00 UTC on 14 December", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(DECEMBER_8));
      await rig.holdClock(DECEMBER_9);
      await expectStatus(
        checkIns.cancel(COACH_SESSION, weeks.idAt(THE_14_DECEMBER_CALL)),
        200,
      );

      // act
      const beforeItsTime = await sendAt(DECEMBER_13);
      const atItsTime = await sendAt(THE_14_DECEMBER_CALL);

      // assert
      expect(beforeItsTime.status).toBe(409);
      expect(await beforeItsTime.json()).toEqual(
        alreadySentUntilCall(THE_14_DECEMBER_CALL),
      );
      expect(atItsTime.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_14_DECEMBER_CALL), planWeek: 1 },
        { weeklyCallId: weeks.idAt(THE_21_DECEMBER_CALL), planWeek: 2 },
      ]);
    });

    it("treats a clash week as a cancelled one, at the time it could not hold", async () => {
      // arrange
      const clientId = await anaPublished();
      await openCoachMornings();
      await sales.bookCallAt(
        ASSESSMENT_VISITOR,
        THE_14_DECEMBER_CALL.toISOString(),
      );
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(DECEMBER_8));

      // act
      const beforeItsTime = await sendAt(DECEMBER_13);
      const atItsTime = await sendAt(THE_14_DECEMBER_CALL);

      // assert
      expect(weeks.statusAt(THE_14_DECEMBER_CALL)).toBe("clash");
      expect(beforeItsTime.status).toBe(409);
      expect(await beforeItsTime.json()).toEqual(
        alreadySentUntilCall(THE_14_DECEMBER_CALL),
      );
      expect(atItsTime.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_14_DECEMBER_CALL), planWeek: 1 },
        { weeklyCallId: weeks.idAt(THE_21_DECEMBER_CALL), planWeek: 2 },
      ]);
    });

    it("runs her turn to 08:00 UTC on Wednesday 16 December from the moment she proposes that time", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      const movedCallId = weeks.idAt(THE_14_DECEMBER_CALL);
      await rig.holdClock(DECEMBER_8);
      await checkIns.proposedNewTime(ANA_OWN, movedCallId, {
        startsAt: THE_NEW_TIME.toISOString(),
      });

      // act
      const first = await sendAt(DECEMBER_15);
      const second = await sendAt(BEFORE_THE_NEW_TIME);

      // assert
      expect(first.status).toBe(200);
      expect(second.status).toBe(409);
      expect(await second.json()).toEqual(alreadySentUntilCall(THE_NEW_TIME));
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: movedCallId, planWeek: 2 },
      ]);
    });

    it("still counts the call at 08:00 UTC on 16 December after the coach declines the new time", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      const movedCallId = weeks.idAt(THE_14_DECEMBER_CALL);
      await rig.holdClock(DECEMBER_8);
      await checkIns.proposedNewTime(ANA_OWN, movedCallId, {
        startsAt: THE_NEW_TIME.toISOString(),
      });
      await rig.holdClock(DECEMBER_9);
      await expectStatus(checkIns.decline(movedCallId), 200);

      // act
      const first = await sendAt(DECEMBER_15);
      const second = await sendAt(BEFORE_THE_NEW_TIME);
      const atTheNewTime = await sendAt(THE_NEW_TIME);

      // assert
      expect(await checkIns.movedRowOf(movedCallId)).toMatchObject({
        status: "cancelled",
        startsAt: THE_NEW_TIME,
      });
      expect([first.status, second.status, atTheNewTime.status]).toEqual([
        200, 409, 200,
      ]);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: movedCallId, planWeek: 2 },
        { weeklyCallId: weeks.idAt(THE_21_DECEMBER_CALL), planWeek: 2 },
      ]);
    });

    it("changes nothing for an ad-hoc call, pending, approved or cancelled", async () => {
      // arrange
      const clientId = await anaPublished();
      await openCoachMornings();
      const approvedId = await checkIns.requested(ANA_OWN, {
        startsAt: "2026-12-08T08:00:00.000Z",
      });
      await checkIns.approved(approvedId);
      const cancelledId = await checkIns.requested(ANA_OWN, {
        startsAt: "2026-12-09T08:00:00.000Z",
      });
      await checkIns.approved(cancelledId);
      await expectStatus(checkIns.cancel(ANA_OWN, cancelledId), 200);
      await checkIns.requested(ANA_OWN, {
        startsAt: "2026-12-10T08:00:00.000Z",
      });
      await expectSent(sendAt(DECEMBER_7_NOON));

      // act
      const second = await sendAt(DECEMBER_9);

      // assert
      expect(second.status).toBe(409);
      expect(await second.json()).toEqual(alreadySentUntilDay("2026-12-11"));
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: null, planWeek: 1 },
      ]);
    });

    it("stores exactly one of two different sends made at the same moment", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await rig.holdClock(DECEMBER_8);

      // act
      const responses = await Promise.all([
        forms.send(ANA_OWN, forms.validSend()),
        forms.send(ANA_OWN, forms.validSend()),
      ]);

      // assert
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_14_DECEMBER_CALL), planWeek: 1 },
      ]);
    });
  });

  describe("one form per turn without weekly calls", () => {
    it("stores a form on 10 December for plan week 1, refuses a second one, and stores one on 11 December for plan week 2", async () => {
      // arrange
      const clientId = await anaPublished();
      await expectSent(sendAt(DECEMBER_10));

      // act
      const second = await sendAt(LATE_ON_10_DECEMBER);
      const nextWeek = await sendAt(DECEMBER_11);

      // assert
      expect(second.status).toBe(409);
      expect(await second.json()).toEqual(alreadySentUntilDay("2026-12-11"));
      expect(nextWeek.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: null, planWeek: 1 },
        { weeklyCallId: null, planWeek: 2 },
      ]);
    });

    it("counts 22:30 UTC on 10 December for plan week 2 when her time zone is Europe/Bucharest", async () => {
      // arrange
      const clientId = await anaPublished();
      await expectSent(sendAt(DECEMBER_10));
      await rig.holdClock(LATE_ON_10_DECEMBER);

      // act
      const response = await forms.send(
        ANA_OWN,
        forms.validSend({ timeZone: "Europe/Bucharest" }),
      );

      // assert
      expect(response.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: null, planWeek: 1 },
        { weeklyCallId: null, planWeek: 2 },
      ]);
    });

    it("still gives her one form per plan week after her plan's last week", async () => {
      // arrange
      const clientId = await anaPublished();
      await expectSent(sendAt(MARCH_10));

      // act
      const second = await sendAt(MARCH_11);
      const nextWeek = await sendAt(MARCH_12);

      // assert
      expect(second.status).toBe(409);
      expect(await second.json()).toEqual(alreadySentUntilDay("2027-03-12"));
      expect(nextWeek.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: null, planWeek: 14 },
        { weeklyCallId: null, planWeek: 15 },
      ]);
    });
  });

  describe("switching between weekly calls and plan weeks", () => {
    it("refuses her on 9 and 10 December after she sent on 8 December and the coach stopped her calls on 9 December, and lets her send on 11 December", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(DECEMBER_8));
      await rig.holdClock(DECEMBER_9);
      await expectStatus(
        checkIns.stopSeries(COACH_SESSION, weeks.seriesId),
        200,
      );

      // act
      const ninth = await sendAt(DECEMBER_9);
      const tenth = await sendAt(LATE_ON_10_DECEMBER);
      const eleventh = await sendAt(DECEMBER_11);

      // assert
      expect([ninth.status, tenth.status, eleventh.status]).toEqual([
        409, 409, 200,
      ]);
      expect(await ninth.json()).toEqual(alreadySentUntilDay("2026-12-11"));
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_14_DECEMBER_CALL), planWeek: 1 },
        { weeklyCallId: null, planWeek: 2 },
      ]);
    });

    it("follows the new weeks after the coach changes the weekday, and does not count the replaced ones", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(DECEMBER_8));
      await rig.holdClock(DECEMBER_9);
      await expectStatus(
        checkIns.changeSeries(COACH_SESSION, weeks.seriesId, THURSDAY_MORNINGS),
        200,
      );
      const firstThursday = await firstCallAfter(weeks.seriesId, DECEMBER_9);

      // act
      const first = await sendAt(DECEMBER_9);
      const second = await sendAt(DECEMBER_9);

      // assert
      expect(first.status).toBe(200);
      expect(second.status).toBe(409);
      expect(await second.json()).toEqual(
        alreadySentUntilCall(firstThursday.startsAt),
      );
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_14_DECEMBER_CALL), planWeek: 1 },
        { weeklyCallId: firstThursday.id, planWeek: 1 },
      ]);
    });

    it("lets her send for her first weekly call although she sent this plan week's form", async () => {
      // arrange
      const clientId = await anaPublished();
      await expectSent(sendAt(DECEMBER_5));
      const weeks = await mondayCallsOf(clientId);
      const firstCall = await firstCallAfter(weeks.seriesId, DECEMBER_6);

      // act
      const response = await sendAt(DECEMBER_6);

      // assert
      expect(response.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: null, planWeek: 1 },
        { weeklyCallId: firstCall.id, planWeek: 1 },
      ]);
    });

    it("counts a form sent for the series' last call against the plan week once no week is ahead", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(BEFORE_THE_LAST_CALL));

      // act
      const afterTheLastCall = await sendAt(AFTER_THE_LAST_CALL);
      const nextPlanWeek = await sendAt(MARCH_5);

      // assert
      expect(afterTheLastCall.status).toBe(409);
      expect(await afterTheLastCall.json()).toEqual(
        alreadySentUntilDay("2027-03-05"),
      );
      expect(nextPlanWeek.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_LAST_CALL), planWeek: 13 },
        { weeklyCallId: null, planWeek: 14 },
      ]);
    });

    it("follows the calls again once a renewal adds weeks, and lets her send for her next weekly call", async () => {
      // arrange
      const clientId = await anaPublished();
      const weeks = await mondayCallsOf(clientId);
      await expectSent(sendAt(BEFORE_THE_LAST_CALL));
      await expectStatus(sendAt(AFTER_THE_LAST_CALL), 409);
      await renewAnasCoaching();
      const renewed = await callsOfSeries(weeks.seriesId);

      // act
      const response = await sendAt(AFTER_THE_LAST_CALL);

      // assert
      expect(response.status).toBe(200);
      expect(await countedFor(clientId)).toEqual([
        { weeklyCallId: weeks.idAt(THE_LAST_CALL), planWeek: 13 },
        { weeklyCallId: renewed.idAt(THE_FIRST_RENEWED_CALL), planWeek: 13 },
      ]);
    });
  });
});

type SeriesCalls = {
  seriesId: string;
  idAt(startsAt: Date): string;
  statusAt(startsAt: Date): string;
};

/** Ana's beginner plan published at 12:00 UTC on 4 December 2026, the clock held there. */
function anaPublished(): Promise<string> {
  return programs.beginnerPlanPublishedOn(PUBLISHED_AT);
}

/** The coach's hours opened to weekday mornings, then her weekly calls set up on Mondays at 08:00 UTC. */
async function mondayCallsOf(clientId: string): Promise<SeriesCalls> {
  await openCoachMornings();
  const seriesId = await checkIns.seriesSetUp({
    clientId,
    ...MONDAY_MORNINGS,
  });

  return callsOfSeries(seriesId);
}

async function callsOfSeries(seriesId: string): Promise<SeriesCalls> {
  const weeks = await checkIns.seriesWeekRowsOf(seriesId);
  const weekAt = (startsAt: Date) => {
    const week = weeks.find(
      (found) => found.startsAt.getTime() === startsAt.getTime(),
    );

    if (!week) {
      throw new Error(`Her series holds no week at ${startsAt.toISOString()}.`);
    }

    return week;
  };

  return {
    seriesId,
    idAt: (startsAt) => weekAt(startsAt).id,
    statusAt: (startsAt) => weekAt(startsAt).status,
  };
}

async function firstCallAfter(
  seriesId: string,
  after: Date,
): Promise<{ id: string; startsAt: Date }> {
  const weeks = await checkIns.seriesWeekRowsOf(seriesId);
  const [first] = weeks.filter(
    ({ startsAt, withdrawnWithSeriesAt }) =>
      startsAt > after && withdrawnWithSeriesAt === null,
  );

  if (!first) {
    throw new Error("Her series holds no week ahead.");
  }

  return first;
}

async function openCoachMornings(): Promise<void> {
  await expectStatus(
    rig.requestAs(COACH_SESSION, COACH_SETTINGS_API, {
      body: JSON.stringify(COACH_MORNINGS_AND_EVENINGS),
      headers: { "Content-Type": "application/json" },
      method: "PUT",
    }),
    200,
  );
}

function pdfUnder(sendId: string): AttachmentUpload {
  return { sendId, name: "log.pdf", type: "application/pdf", bytes: LOG_PDF };
}

function sendOf(
  answers: Partial<CheckInFormAnswersBody>,
  overrides: { sendId?: string } = {},
) {
  return forms.validSend({
    ...overrides,
    answers: { ...VALID_ANSWERS, ...answers },
  });
}

async function sendAt(instant: Date): Promise<Response> {
  await rig.holdClock(instant);

  return forms.send(ANA_OWN, forms.validSend());
}

async function countedFor(
  clientId: string,
): Promise<{ weeklyCallId: string | null; planWeek: number }[]> {
  const rows = await forms.sentRowsOf(clientId);

  return rows.map(({ weeklyCallId, planWeek }) => ({ weeklyCallId, planWeek }));
}

function alreadySentUntilCall(at: Date) {
  return {
    status: "already-sent",
    nextSend: { kind: "weekly-call", at: at.toISOString() },
  };
}

function alreadySentUntilDay(day: string) {
  return { status: "already-sent", nextSend: { kind: "plan-week", day } };
}

async function endAnasCoaching(): Promise<void> {
  await expectStatus(
    lifecycle.deliverEvent({
      id: "evt_check_in_forms_coaching_ended",
      type: "customer.subscription.deleted",
      object: stripeSubscriptionObject({
        status: "canceled",
        ended_at: toUnixSeconds(rig.now()),
      }),
    }),
    200,
  );
}

async function renewAnasCoaching(): Promise<void> {
  await expectStatus(
    lifecycle.deliverEvent({
      id: "evt_check_in_forms_renewed",
      type: "invoice.paid",
      object: stripeInvoiceObject("subscription_cycle", {
        periodEnd: RENEWED_THROUGH,
      }),
    }),
    200,
  );
}

/** The form-sent notifications in the coach's bell, as her bell lists them. */
function formSentBellEntries() {
  return notifications.entriesOf(COACH_SESSION, FORM_SENT_BELL_KIND);
}

/** Every form-sent email request the provider received, oldest first, accepted or not. */
async function formSentEmails(): Promise<SentEmail[]> {
  const emails = await suite.sentEmails();

  return emails.filter(({ idempotencyKey }) =>
    idempotencyKey?.includes(FORM_SENT_EMAIL_KEYS),
  );
}

async function emailsTo(address: string): Promise<SentEmail[]> {
  const emails = await suite.sentEmails();

  return emails.filter(({ to }) => to === address);
}

async function onlyFormIdOf(clientId: string): Promise<string> {
  const formIds = await forms.sentFormIdsNewestFirstOf(clientId);

  if (formIds.length !== 1 || formIds[0] === undefined) {
    throw new Error(`She has ${formIds.length} sent forms, not one.`);
  }

  return formIds[0];
}

function expectSent(pending: Promise<Response>): Promise<void> {
  return expectStatus(pending, 200);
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
