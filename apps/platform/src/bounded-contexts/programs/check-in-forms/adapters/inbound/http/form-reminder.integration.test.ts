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
import {
  anaAndMariaPublished,
  CheckInFormsJourney,
  endAnasCoaching,
  expectStatus,
  MARIA,
  VALID_ANSWERS,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import { NotificationsJourney } from "~integration-test-config/notifications-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import {
  ANA,
  type Purchase,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  beginnerPlan,
  clientSessionOf,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";
import {
  resendAccepts,
  resendRejects,
} from "~integration-test-config/wire-mock/expectations/resend-emails";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";
import type { WireMockStub } from "~integration-test-config/wire-mock/wire-mock-container";

import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { describeCheckInFormNotification } from "~/bounded-contexts/programs/check-in-forms/ui/shared/bell/check-in-form-bell-copy";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const notifications = new NotificationsJourney(rig);
const forms = new CheckInFormsJourney(rig);

const ANA_OWN = clientSessionOf(ANA);

const ELENA: Visitor = {
  email: "elena.check-in-forms@example.com",
  firstName: "Elena",
  gender: "female",
  lastName: "Marin",
};

const THIRD_PURCHASE: Purchase = {
  bundleId: "6-months",
  checkout: { requestIndex: 2, sessionId: "cs_test_integrationthird" },
  eventId: "evt_integration_third_paid",
  startChoice: "immediate",
  subscriptionId: "sub_integration_third",
};

const DUE_EMAIL_SUBJECT = "Your check-in form is due";
const REMINDER_EMAIL_SUBJECT = "Your check-in form is still due";
const REMINDER_BELL_KIND = "check-in-form.reminder";
const REMINDER_EMAIL_KEYS = "check-in-form-reminder:";

/** Day 1; the first form is due on 18 December. */
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const FOURTEEN_DAYS_BEFORE_THE_REMINDER_DAY = new Date(
  "2026-12-06T12:00:00.000Z",
);
const TOLD_AT = new Date("2026-12-18T08:00:00.000Z");
const TOLD_LATE_AT = new Date("2026-12-18T15:00:00.000Z");
const THE_DAY_BETWEEN = new Date("2026-12-19T12:00:00.000Z");
const LONDON_0759_ON_THE_REMINDER_DAY = new Date("2026-12-20T07:59:00.000Z");
const LONDON_0800_ON_THE_REMINDER_DAY = new Date("2026-12-20T08:00:00.000Z");
const FIVE_MINUTES_LATER = new Date("2026-12-20T08:05:00.000Z");
const TEN_MINUTES_LATER = new Date("2026-12-20T08:10:00.000Z");
const TWENTY_NINE_MINUTES_LATER = new Date("2026-12-20T08:29:00.000Z");
const THIRTY_MINUTES_LATER = new Date("2026-12-20T08:30:00.000Z");
const LATE_ON_THE_REMINDER_DAY = new Date("2026-12-20T23:30:00.000Z");
const ONE_MINUTE_BEFORE_23_HOURS = new Date("2026-12-21T06:59:00.000Z");
const AT_23_HOURS = new Date("2026-12-21T07:00:00.000Z");
const THE_NEXT_MORNING = new Date("2026-12-21T09:00:00.000Z");
const THE_DAY_AFTER_THE_REMINDER = new Date("2026-12-21T12:00:00.000Z");
const FIVE_DAYS_AFTER_TOLD = new Date("2026-12-23T10:00:00.000Z");
const THE_CHECK_AFTER_THAT = new Date("2026-12-23T10:05:00.000Z");
const LONDON_0759_ON_4_JANUARY = new Date("2027-01-04T07:59:00.000Z");
const LONDON_0800_ON_4_JANUARY = new Date("2027-01-04T08:00:00.000Z");
const LONDON_0759_ON_6_JANUARY = new Date("2027-01-06T07:59:00.000Z");
const LONDON_0800_ON_6_JANUARY = new Date("2027-01-06T08:00:00.000Z");
const ACCESS_RUNS_UNTIL = new Date("2027-01-21T08:00:00.000Z");

/** The operator's queries for reminders, character for character as in docs/PROD_OPERATIONS.md. */
const DUE_REMINDERS_QUERY = `select reminder.id, notice.client_id, reminder.reminded_at,
  reminder.email_attempts, reminder.email_last_attempt_at,
  reminder.email_last_failure
from app.check_in_form_reminders reminder
join app.check_in_form_due_notices notice on notice.id = reminder.notice_id
where reminder.email_status = 'waiting'
order by reminder.reminded_at
limit 100;`;
const FAILED_REMINDERS_QUERY = `select reminder.id, notice.client_id, reminder.reminded_at,
  reminder.email_attempts, reminder.email_last_attempt_at,
  reminder.email_last_failure
from app.check_in_form_reminders reminder
join app.check_in_form_due_notices notice on notice.id = reminder.notice_id
where reminder.email_status = 'failed'
order by reminder.email_last_attempt_at desc
limit 100;`;

type ReminderRow = {
  id: string;
  lastFormId: string | null;
  emailStatus: string;
  emailAttempts: number;
  emailLastFailure: string | null;
};

describe("form reminder integration", () => {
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

  describe("two days after she was told", () => {
    it("reminds her of nothing at 07:59 her time, and sends one email and one bell notification at 08:00", async () => {
      // arrange
      await anaTold();
      await checkAt(LONDON_0759_ON_THE_REMINDER_DAY);
      const emailsBefore = await reminderEmails();
      const bellBefore = await reminderBellArrivals();

      // act
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);

      // assert
      expect([emailsBefore, bellBefore]).toEqual([[], []]);
      expect(await reminderEmailAddressees()).toEqual([ANA.email]);
      expect(
        await notifications.entriesOf(ANA_OWN, REMINDER_BELL_KIND),
      ).toEqual([
        {
          id: expect.any(String),
          kind: REMINDER_BELL_KIND,
          facts: {},
          arrivedAt: LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
          unread: true,
        },
      ]);
    });

    it("opens her check-in form from the email and from the bell notification", async () => {
      // arrange
      await anaTold();
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      const [email] = await reminderEmails();
      const [entry] = await notifications.entriesOf(
        ANA_OWN,
        REMINDER_BELL_KIND,
      );

      // act
      const formPages = linksIn(email?.html ?? "").filter((link) =>
        link.pathname.endsWith(CLIENT_CHECK_IN_FORM_PATH),
      );
      const page = await rig.requestAs(
        ANA_OWN,
        formPages[0]?.pathname ?? "/no-link-to-her-form",
      );

      // assert
      expect(formPages).toHaveLength(1);
      expect(email?.text).toContain(formPages[0]?.href);
      expect(page.status).toBe(200);
      expect(
        describeCheckInFormNotification(
          { kind: entry?.kind ?? "", facts: entry?.facts ?? {} },
          { party: "client" },
        )?.href,
      ).toBe(CLIENT_CHECK_IN_FORM_PATH);
    });

    it("reminds her at 08:00 also when she was told at 15:00", async () => {
      // arrange
      await anaPublished();
      await checkAt(TOLD_LATE_AT);

      // act
      await checkAt(LONDON_0759_ON_THE_REMINDER_DAY);
      const remindedBeforeEight = await reminderEmailAddressees();
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);

      // assert
      expect(remindedBeforeEight).toEqual([]);
      expect(await reminderEmailAddressees()).toEqual([ANA.email]);
      expect(await reminderBellArrivals()).toEqual([
        LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
      ]);
    });
  });

  describe("when she has worked on her form since she was told", () => {
    it("reminds her of nothing once she has sent a form", async () => {
      // arrange
      const clientId = await anaTold();
      await anaSendsHerFormAt(THE_DAY_BETWEEN);

      // act
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      await checkAt(FIVE_MINUTES_LATER);

      // assert
      expect(await reminderEmails()).toEqual([]);
      expect(await reminderBellArrivals()).toEqual([]);
      expect(await remindersOf(clientId)).toEqual([]);
    });

    it("reminds her when she has only an unfinished form", async () => {
      // arrange
      const clientId = await anaTold();
      await rig.holdClock(THE_DAY_BETWEEN);
      const kept = await forms.keepUnfinished(ANA_OWN, {
        sendId: await forms.formSendIdOf(ANA_OWN),
        answers: VALID_ANSWERS,
      });

      // act
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);

      // assert
      expect(kept.ok).toBe(true);
      expect(await forms.unfinishedFormRowOf(clientId)).not.toBeNull();
      expect(await reminderEmailAddressees()).toEqual([ANA.email]);
      expect(await reminderBellArrivals()).toEqual([
        LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
      ]);
    });
  });

  describe("once per due form", () => {
    it("sends nothing more on two more checks, nor on a check by another copy of the app", async () => {
      // arrange
      const clientId = await anaTold();
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);

      // act
      await checkAt(FIVE_MINUTES_LATER);
      await checkAt(TEN_MINUTES_LATER);
      const startedLater = await suite.startAnotherServer();
      try {
        await startedLater.runScheduledWork();
      } finally {
        await startedLater.stop();
      }

      // assert
      await expectOneSentReminder(clientId);
    });

    it("sends one email and records one bell notification when two copies of the app check at the same moment", async () => {
      // arrange
      const clientId = await anaTold();
      const otherCopy = await suite.startAnotherServer();

      // act
      try {
        await rig.holdClock(LONDON_0800_ON_THE_REMINDER_DAY);
        await Promise.all([
          suite.runScheduledWork(),
          otherCopy.runScheduledWork(),
        ]);
      } finally {
        await otherCopy.stop();
      }

      // assert
      await expectOneSentReminder(clientId);
    });

    it("tells her of the next due form 14 days after the one she sent, and reminds her of it two days later", async () => {
      // arrange
      const clientId = await anaTold();
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      await anaSendsHerFormAt(THE_DAY_AFTER_THE_REMINDER);
      const [sentFormId] = await forms.sentFormIdsNewestFirstOf(clientId);

      // act
      await checkAt(LONDON_0759_ON_4_JANUARY);
      const toldBefore4January = await dueEmailAddressees();
      await checkAt(LONDON_0800_ON_4_JANUARY);
      const toldOn4January = await dueEmailAddressees();
      await checkAt(LONDON_0759_ON_6_JANUARY);
      const remindedBefore6January = await reminderEmailAddressees();
      await checkAt(LONDON_0800_ON_6_JANUARY);

      // assert
      expect(toldBefore4January).toEqual([ANA.email]);
      expect(toldOn4January).toEqual([ANA.email, ANA.email]);
      expect(remindedBefore6January).toEqual([ANA.email]);
      expect(await reminderEmailAddressees()).toEqual([ANA.email, ANA.email]);
      expect(await reminderBellArrivals()).toEqual([
        LONDON_0800_ON_6_JANUARY.toISOString(),
        LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
      ]);
      expect(
        (await remindersOf(clientId)).map(({ lastFormId }) => lastFormId),
      ).toEqual([null, sentFormId]);
    });
  });

  describe("a check that comes late", () => {
    it("sends one reminder when no check came for three days after it was due", async () => {
      // arrange
      const clientId = await anaTold();

      // act
      await checkAt(FIVE_DAYS_AFTER_TOLD);
      await checkAt(THE_CHECK_AFTER_THAT);

      // assert
      expect(await reminderEmailAddressees()).toEqual([ANA.email]);
      expect(await reminderBellArrivals()).toEqual([
        FIVE_DAYS_AFTER_TOLD.toISOString(),
      ]);
      expect(await remindersOf(clientId)).toHaveLength(1);
    });
  });

  describe("when her coaching ends", () => {
    it("reminds her of nothing once it has ended", async () => {
      // arrange
      const clientId = await anaTold();
      await rig.holdClock(THE_DAY_BETWEEN);
      await endAnasCoaching(rig, lifecycle);

      // act
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      await checkAt(FIVE_MINUTES_LATER);

      // assert
      expect(await reminderEmails()).toEqual([]);
      expect(await remindersOf(clientId)).toEqual([]);
      expect(await reminderBellArrivals()).toEqual([]);
    });

    it("stops trying a rejected email again once it has ended", async () => {
      // arrange
      const clientId = await anaTold();
      await suite.wireMock.stub(resendRejects(REMINDER_EMAIL_KEYS));
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      await rig.holdClock(TEN_MINUTES_LATER);
      await endAnasCoaching(rig, lifecycle);

      // act
      await checkAt(THIRTY_MINUTES_LATER);
      await checkAt(THE_NEXT_MORNING);

      // assert
      expect(await reminderEmailAddressees()).toEqual([ANA.email]);
      expect(await remindersOf(clientId)).toEqual([
        expect.objectContaining({
          emailStatus: "not-needed",
          emailAttempts: 1,
        }),
      ]);
    });

    it("reminds a client who cancelled while her access still runs", async () => {
      // arrange
      await anaTold();
      await rig.holdClock(THE_DAY_BETWEEN);
      await cancelAnasSubscription();
      const { accessEndsAt } = await lifecycle.subscriptionRow();

      // act
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);

      // assert
      expect(accessEndsAt).toEqual(ACCESS_RUNS_UNTIL);
      expect(await reminderEmailAddressees()).toEqual([ANA.email]);
      expect(await reminderBellArrivals()).toEqual([
        LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
      ]);
    });
  });

  describe("when the email cannot be sent", () => {
    it("does not try again once she has sent her form", async () => {
      // arrange
      const clientId = await anaTold();
      await suite.wireMock.stub(resendRejects(REMINDER_EMAIL_KEYS));
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      await anaSendsHerFormAt(TEN_MINUTES_LATER);

      // act
      await checkAt(THIRTY_MINUTES_LATER);
      await checkAt(THE_NEXT_MORNING);

      // assert
      expect(await reminderEmailAddressees()).toEqual([ANA.email]);
      expect(await remindersOf(clientId)).toEqual([
        expect.objectContaining({
          emailStatus: "not-needed",
          emailAttempts: 1,
        }),
      ]);
    });

    it("tries again 30 minutes later with the same key, and records the email as sent once it is accepted", async () => {
      // arrange
      const clientId = await anaTold();
      await suite.wireMock.stub(resendRejects(REMINDER_EMAIL_KEYS));
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      const remindersAfterTheFailure = await remindersOf(clientId);
      const bellAfterTheFailure = await reminderBellArrivals();
      await suite.wireMock.stub(resendAccepts(REMINDER_EMAIL_KEYS));

      // act
      await checkAt(TWENTY_NINE_MINUTES_LATER);
      const triesBefore30Minutes = await reminderEmails();
      await checkAt(THIRTY_MINUTES_LATER);

      // assert
      const [reminder] = remindersAfterTheFailure;
      const tries = await reminderEmails();
      expect(remindersAfterTheFailure).toEqual([
        expect.objectContaining({
          emailStatus: "waiting",
          emailAttempts: 1,
          emailLastFailure: "rejected",
        }),
      ]);
      expect(bellAfterTheFailure).toEqual([
        LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
      ]);
      expect(triesBefore30Minutes).toHaveLength(1);
      expect(tries).toHaveLength(2);
      expect(tries[0]?.idempotencyKey).toContain(
        `${REMINDER_EMAIL_KEYS}${reminder?.id}`,
      );
      expect(tries[1]?.idempotencyKey).toBe(tries[0]?.idempotencyKey);
      expect(await remindersOf(clientId)).toEqual([
        expect.objectContaining({ emailStatus: "sent", emailAttempts: 2 }),
      ]);
    });

    it("records an email that keeps failing as failed at 23 hours, sends no request after that, and leaves her the bell notification", async () => {
      // arrange
      const clientId = await anaTold();
      await suite.wireMock.stub(resendRejects(REMINDER_EMAIL_KEYS));
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      await checkAt(THIRTY_MINUTES_LATER);
      await checkAt(LATE_ON_THE_REMINDER_DAY);
      await checkAt(ONE_MINUTE_BEFORE_23_HOURS);
      const remindersBefore23Hours = await remindersOf(clientId);

      // act
      await checkAt(AT_23_HOURS);
      const remindersAt23Hours = await remindersOf(clientId);
      await checkAt(THE_NEXT_MORNING);

      // assert
      const tries = await reminderEmails();
      expect(remindersBefore23Hours).toEqual([
        expect.objectContaining({
          emailStatus: "waiting",
          emailAttempts: 3,
          emailLastFailure: "rejected",
        }),
      ]);
      expect(remindersAt23Hours).toEqual([
        expect.objectContaining({ emailStatus: "failed", emailAttempts: 3 }),
      ]);
      expect(tries).toHaveLength(3);
      expect(
        new Set(tries.map(({ idempotencyKey }) => idempotencyKey)).size,
      ).toBe(1);
      expect(await remindersOf(clientId)).toEqual(remindersAt23Hours);
      expect(await reminderBellArrivals()).toEqual([
        LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
      ]);
    });

    it("the operator's listing shows a waiting reminder as due and a given-up reminder as failed", async () => {
      // arrange
      const clientId = await anaTold();
      await suite.wireMock.stub(resendRejects(REMINDER_EMAIL_KEYS));

      // act
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      const dueAfterOneAttempt = await listed(DUE_REMINDERS_QUERY);
      const failedAfterOneAttempt = await listed(FAILED_REMINDERS_QUERY);
      await checkAt(LATE_ON_THE_REMINDER_DAY);
      await checkAt(AT_23_HOURS);
      const dueAfterGivingUp = await listed(DUE_REMINDERS_QUERY);
      const failedAfterGivingUp = await listed(FAILED_REMINDERS_QUERY);

      // assert
      expect(dueAfterOneAttempt).toEqual([
        {
          id: expect.any(String),
          client_id: clientId,
          reminded_at: LONDON_0800_ON_THE_REMINDER_DAY,
          email_attempts: 1,
          email_last_attempt_at: LONDON_0800_ON_THE_REMINDER_DAY,
          email_last_failure: "rejected",
        },
      ]);
      expect(failedAfterOneAttempt).toEqual([]);
      expect(dueAfterGivingUp).toEqual([]);
      expect(failedAfterGivingUp).toEqual([
        {
          ...dueAfterOneAttempt[0],
          email_attempts: 2,
          email_last_attempt_at: LATE_ON_THE_REMINDER_DAY,
        },
      ]);
    });

    it("the operator's listing counts the reminder a run could not save, and Maria's is saved in that run", async () => {
      // arrange
      const { anasClientId, mariasClientId } = await anaAndMariaPublished(
        programs,
        library,
        PUBLISHED_AT,
      );
      await checkAt(TOLD_AT);
      await refuseRemindersOf(anasClientId);

      // act
      try {
        await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);
      } finally {
        await allowEveryReminder();
      }

      // assert
      expect(
        await listed(
          `select last_outcome, last_items_failed from app.scheduled_work_runs
            where work = 'check-in-form-due-notices'`,
        ),
      ).toEqual([{ last_outcome: "succeeded", last_items_failed: 1 }]);
      expect(await remindersOf(anasClientId)).toEqual([]);
      expect(await remindersOf(mariasClientId)).toHaveLength(1);
    });

    it("sends Maria's reminder and tells Elena of her due form in the run in which Ana's reminder is rejected", async () => {
      // arrange
      const { anasClientId, mariasClientId } = await anaAndMariaPublished(
        programs,
        library,
        PUBLISHED_AT,
      );
      await elenaSentHerFormAt(FOURTEEN_DAYS_BEFORE_THE_REMINDER_DAY);
      await checkAt(TOLD_AT);
      const toldFirst = await dueEmailAddressees();
      await suite.wireMock.stub(resendRejectsTheReminderTo(ANA.email));

      // act
      await checkAt(LONDON_0800_ON_THE_REMINDER_DAY);

      // assert
      expect([...toldFirst].sort()).toEqual([ANA.email, MARIA.email].sort());
      expect((await reminderEmailAddressees()).sort()).toEqual(
        [ANA.email, MARIA.email].sort(),
      );
      expect((await dueEmailAddressees()).slice(toldFirst.length)).toEqual([
        ELENA.email,
      ]);
      expect(await remindersOf(anasClientId)).toEqual([
        expect.objectContaining({
          emailStatus: "waiting",
          emailAttempts: 1,
          emailLastFailure: "rejected",
        }),
      ]);
      expect(await remindersOf(mariasClientId)).toEqual([
        expect.objectContaining({ emailStatus: "sent", emailAttempts: 1 }),
      ]);
    });
  });
});

/** Ana's beginner plan published at 12:00 UTC on 4 December 2026; her stored time zone is Europe/London. */
function anaPublished(): Promise<string> {
  return programs.beginnerPlanPublishedOn(PUBLISHED_AT);
}

/** Ana told of her first due form at 08:00 on 18 December. */
async function anaTold(): Promise<string> {
  const clientId = await anaPublished();
  await checkAt(TOLD_AT);

  return clientId;
}

async function anaSendsHerFormAt(instant: Date): Promise<void> {
  await rig.holdClock(instant);
  await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);
}

/** Elena's plan published, which leaves the clock in October, and her form sent at the instant. */
async function elenaSentHerFormAt(instant: Date): Promise<void> {
  const squat = await library.createAccepted(COACH_SESSION, {
    ...BACK_SQUAT,
    name: "Front squat",
  });
  await programs.publishedReadingClient(
    clientSessionOf(ELENA),
    beginnerPlan(squat.id),
    { visitor: ELENA, purchase: THIRD_PURCHASE },
  );
  await rig.holdClock(instant);
  await expectStatus(
    forms.send(clientSessionOf(ELENA), forms.validSend()),
    200,
  );
}

/** She cancels and keeps the access she has paid for. */
async function cancelAnasSubscription(): Promise<void> {
  await expectStatus(
    lifecycle.deliverEvent({
      id: "evt_form_reminder_coaching_cancelled",
      type: "customer.subscription.updated",
      object: stripeSubscriptionObject({
        cancel_at: toUnixSeconds(ACCESS_RUNS_UNTIL),
      }),
      previousAttributes: { cancel_at: null },
    }),
    200,
  );
}

/** One check for due forms and reminders, as the app's timer makes it, at the instant. */
async function checkAt(instant: Date): Promise<void> {
  await rig.holdClock(instant);
  await suite.runScheduledWork();
}

async function expectOneSentReminder(clientId: string): Promise<void> {
  expect(await reminderEmailAddressees()).toEqual([ANA.email]);
  expect(await reminderBellArrivals()).toEqual([
    LONDON_0800_ON_THE_REMINDER_DAY.toISOString(),
  ]);
  expect(await remindersOf(clientId)).toEqual([
    expect.objectContaining({ emailStatus: "sent", emailAttempts: 1 }),
  ]);
}

async function emailsWithSubject(wanted: string): Promise<SentEmail[]> {
  const emails = await suite.sentEmails();

  return emails.filter(({ subject }) => subject === wanted);
}

function reminderEmails(): Promise<SentEmail[]> {
  return emailsWithSubject(REMINDER_EMAIL_SUBJECT);
}

/** Who each reminder email request went to, oldest first, accepted or not. */
async function reminderEmailAddressees(): Promise<string[]> {
  return (await reminderEmails()).map(({ to }) => to);
}

/** Who each form-due email request went to, oldest first. */
async function dueEmailAddressees(): Promise<string[]> {
  return (await emailsWithSubject(DUE_EMAIL_SUBJECT)).map(({ to }) => to);
}

/** When each reminder in Ana's bell arrived, as her bell lists them. */
async function reminderBellArrivals(): Promise<string[]> {
  const entries = await notifications.entriesOf(ANA_OWN, REMINDER_BELL_KIND);

  return entries.map(({ arrivedAt }) => arrivedAt);
}

function remindersOf(clientId: string): Promise<ReminderRow[]> {
  return suite.postgres.queryRows<ReminderRow>({
    sql: `select reminder.id, notice.last_form_id as "lastFormId",
        reminder.email_status as "emailStatus",
        reminder.email_attempts as "emailAttempts",
        reminder.email_last_failure as "emailLastFailure"
      from app.check_in_form_reminders reminder
      join app.check_in_form_due_notices notice
        on notice.id = reminder.notice_id
      where notice.client_id = $1
      order by reminder.reminded_at`,
    values: [clientId],
  });
}

async function refuseRemindersOf(clientId: string): Promise<void> {
  const [notice] = await suite.postgres.queryRows<{ id: string }>({
    sql: `select id from app.check_in_form_due_notices where client_id = $1`,
    values: [clientId],
  });
  await suite.postgres.executeSql({
    sql: `alter table app.check_in_form_reminders
      add constraint check_in_form_reminders_refused
      check (notice_id <> '${notice?.id}') not valid`,
  });
}

async function allowEveryReminder(): Promise<void> {
  await suite.postgres.executeSql({
    sql: `alter table app.check_in_form_reminders
      drop constraint check_in_form_reminders_refused`,
  });
}

function listed(query: string): Promise<Record<string, unknown>[]> {
  return suite.postgres.queryRows({ sql: query, values: [] });
}

function resendRejectsTheReminderTo(address: string): WireMockStub {
  const rejection = resendRejects(REMINDER_EMAIL_KEYS);

  return {
    ...rejection,
    request: { ...rejection.request, bodyPatterns: [{ contains: address }] },
  };
}

function linksIn(html: string): URL[] {
  return [...html.matchAll(/href="(https?:[^"]+)"/g)].map(
    ([, address]) => new URL(address ?? ""),
  );
}
