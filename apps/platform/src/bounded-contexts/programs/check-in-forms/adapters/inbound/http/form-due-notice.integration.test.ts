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
  MARIA_OWN,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import { NotificationsJourney } from "~integration-test-config/notifications-journey";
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
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";
import {
  resendAccepts,
  resendFailsWithoutVerdict,
  resendRejects,
} from "~integration-test-config/wire-mock/expectations/resend-emails";
import type { WireMockStub } from "~integration-test-config/wire-mock/wire-mock-container";

import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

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

const DUE_EMAIL_SUBJECT = "Your check-in form is due";
const DUE_BELL_KIND = "check-in-form.due";
const DUE_EMAIL_KEYS = "check-in-form-due:";

/** Day 1 for both clients; their first form is due on 18 December. */
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const BUCHAREST_0759_ON_THE_DUE_DAY = new Date("2026-12-18T05:59:00.000Z");
const BUCHAREST_0800_ON_THE_DUE_DAY = new Date("2026-12-18T06:00:00.000Z");
const LONDON_0759_ON_THE_DUE_DAY = new Date("2026-12-18T07:59:00.000Z");
const LONDON_0800_ON_THE_DUE_DAY = new Date("2026-12-18T08:00:00.000Z");
const FIVE_MINUTES_LATER = new Date("2026-12-18T08:05:00.000Z");
const TEN_MINUTES_LATER = new Date("2026-12-18T08:10:00.000Z");
const TWENTY_NINE_MINUTES_LATER = new Date("2026-12-18T08:29:00.000Z");
const THIRTY_MINUTES_LATER = new Date("2026-12-18T08:30:00.000Z");
const NOON_ON_THE_DUE_DAY = new Date("2026-12-18T12:00:00.000Z");
const LATE_ON_THE_DUE_DAY = new Date("2026-12-18T23:30:00.000Z");
const ONE_MINUTE_BEFORE_23_HOURS = new Date("2026-12-19T06:59:00.000Z");
const AT_23_HOURS = new Date("2026-12-19T07:00:00.000Z");
const THE_NEXT_MORNING = new Date("2026-12-19T09:00:00.000Z");
const THREE_DAYS_LATE = new Date("2026-12-21T10:00:00.000Z");
const THE_CHECK_AFTER_THAT = new Date("2026-12-21T10:05:00.000Z");
const DECEMBER_31_NOON = new Date("2026-12-31T12:00:00.000Z");
const LONDON_0759_ON_1_JANUARY = new Date("2027-01-01T07:59:00.000Z");
const LONDON_0800_ON_1_JANUARY = new Date("2027-01-01T08:00:00.000Z");

/** The operator's queries for the check and its notices, character for character as in docs/PROD_OPERATIONS.md. */
const SCHEDULED_WORK_QUERY = `select work, last_started_at, last_finished_at, last_outcome,
  last_error_class, last_error_code, last_succeeded_at, last_items_failed,
  now() - last_finished_at as since_last_finish,
  last_finished_at is null or last_started_at > last_finished_at as running_or_stopped
from app.scheduled_work_runs
order by work
limit 20;`;
const DUE_NOTICES_QUERY = `select id, client_id, noticed_at, email_attempts,
  email_last_attempt_at, email_last_failure
from app.check_in_form_due_notices
where email_status = 'waiting'
order by noticed_at
limit 100;`;
const FAILED_NOTICES_QUERY = `select id, client_id, noticed_at, email_attempts,
  email_last_attempt_at, email_last_failure
from app.check_in_form_due_notices
where email_status = 'failed'
order by email_last_attempt_at desc
limit 100;`;

const SCHEDULED_WORK_COLUMNS = [
  "work",
  "last_started_at",
  "last_finished_at",
  "last_outcome",
  "last_error_class",
  "last_error_code",
  "last_succeeded_at",
  "last_items_failed",
  "since_last_finish",
  "running_or_stopped",
];
const NOTICE_COLUMNS = [
  "id",
  "client_id",
  "noticed_at",
  "email_attempts",
  "email_last_attempt_at",
  "email_last_failure",
];

type NoticeRow = {
  id: string;
  lastFormId: string | null;
  emailStatus: string;
  emailAttempts: number;
  emailLastFailure: string | null;
};

describe("form-due notice integration", () => {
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

  describe("on the day her form becomes due", () => {
    it("tells her nothing at 07:59 her time, and sends one email and one bell notification at 08:00", async () => {
      // arrange
      await anaPublished();
      await checkAt(LONDON_0759_ON_THE_DUE_DAY);
      const emailsBefore = await dueEmails();
      const bellBefore = await notifications.entriesOf(ANA_OWN, DUE_BELL_KIND);

      // act
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);

      // assert
      expect([emailsBefore, bellBefore]).toEqual([[], []]);
      expect(await dueEmailAddressees()).toEqual([ANA.email]);
      expect(await notifications.entriesOf(ANA_OWN, DUE_BELL_KIND)).toEqual([
        {
          id: expect.any(String),
          kind: DUE_BELL_KIND,
          facts: {},
          arrivedAt: LONDON_0800_ON_THE_DUE_DAY.toISOString(),
          unread: true,
        },
      ]);
    });

    it("sends an email whose button opens her check-in form page", async () => {
      // arrange
      await anaPublished();
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      const [email] = await dueEmails();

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
    });

    it("tells a client in Bucharest at 06:00 UTC and one in London at 08:00 UTC", async () => {
      // arrange
      const { mariasClientId } = await anaAndMariaPublished(
        programs,
        library,
        PUBLISHED_AT,
      );
      await moveToBucharest(mariasClientId);

      // act
      await checkAt(BUCHAREST_0759_ON_THE_DUE_DAY);
      const toldBeforeBucharestsEight = await dueEmailAddressees();
      await checkAt(BUCHAREST_0800_ON_THE_DUE_DAY);
      const toldAtBucharestsEight = await dueEmailAddressees();
      await checkAt(LONDON_0759_ON_THE_DUE_DAY);
      const toldBeforeLondonsEight = await dueEmailAddressees();
      const anasBellBeforeLondonsEight = await dueBellArrivalsOf(ANA_OWN);
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);

      // assert
      expect([
        toldBeforeBucharestsEight,
        toldAtBucharestsEight,
        toldBeforeLondonsEight,
        await dueEmailAddressees(),
      ]).toEqual([[], [MARIA.email], [MARIA.email], [MARIA.email, ANA.email]]);
      expect(anasBellBeforeLondonsEight).toEqual([]);
      expect([
        await dueBellArrivalsOf(MARIA_OWN),
        await dueBellArrivalsOf(ANA_OWN),
      ]).toEqual([
        [BUCHAREST_0800_ON_THE_DUE_DAY.toISOString()],
        [LONDON_0800_ON_THE_DUE_DAY.toISOString()],
      ]);
    });
  });

  describe("once per due form", () => {
    it("sends nothing more on three more checks, nor on a check by another copy of the app", async () => {
      // arrange
      const clientId = await anaPublished();
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);

      // act
      await checkAt(FIVE_MINUTES_LATER);
      await checkAt(THIRTY_MINUTES_LATER);
      await checkAt(THE_NEXT_MORNING);
      const startedLater = await suite.startAnotherServer();
      try {
        await startedLater.runScheduledWork();
      } finally {
        await startedLater.stop();
      }

      // assert
      expect(await dueEmailAddressees()).toEqual([ANA.email]);
      expect(await dueBellArrivalsOf(ANA_OWN)).toEqual([
        LONDON_0800_ON_THE_DUE_DAY.toISOString(),
      ]);
      expect(await noticesOf(clientId)).toEqual([
        expect.objectContaining({ emailStatus: "sent", emailAttempts: 1 }),
      ]);
    });

    it("sends one email and records one bell notification when two copies of the app check at the same moment", async () => {
      // arrange
      const clientId = await anaPublished();
      const otherCopy = await suite.startAnotherServer();

      // act
      try {
        await rig.holdClock(LONDON_0800_ON_THE_DUE_DAY);
        await Promise.all([
          suite.runScheduledWork(),
          otherCopy.runScheduledWork(),
        ]);
      } finally {
        await otherCopy.stop();
      }

      // assert
      expect(await dueEmailAddressees()).toEqual([ANA.email]);
      expect(await dueBellArrivalsOf(ANA_OWN)).toEqual([
        LONDON_0800_ON_THE_DUE_DAY.toISOString(),
      ]);
      expect(await noticesOf(clientId)).toEqual([
        expect.objectContaining({ emailStatus: "sent", emailAttempts: 1 }),
      ]);
    });

    it("sends one new email 14 days after the form she sent on the due day", async () => {
      // arrange
      const clientId = await anaPublished();
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      await rig.holdClock(NOON_ON_THE_DUE_DAY);
      await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);
      const [sentFormId] = await forms.sentFormIdsNewestFirstOf(clientId);

      // act
      await checkAt(DECEMBER_31_NOON);
      await checkAt(LONDON_0759_ON_1_JANUARY);
      const toldBefore1January = await dueEmailAddressees();
      await checkAt(LONDON_0800_ON_1_JANUARY);

      // assert
      expect(toldBefore1January).toEqual([ANA.email]);
      expect(await dueEmailAddressees()).toEqual([ANA.email, ANA.email]);
      expect(await dueBellArrivalsOf(ANA_OWN)).toEqual([
        LONDON_0800_ON_1_JANUARY.toISOString(),
        LONDON_0800_ON_THE_DUE_DAY.toISOString(),
      ]);
      expect(
        (await noticesOf(clientId)).map(({ lastFormId }) => lastFormId),
      ).toEqual([null, sentFormId]);
    });
  });

  describe("a check that comes late", () => {
    it("sends one email when the first check comes three days late", async () => {
      // arrange
      await anaPublished();

      // act
      await checkAt(THREE_DAYS_LATE);
      await checkAt(THE_CHECK_AFTER_THAT);

      // assert
      expect(await dueEmailAddressees()).toEqual([ANA.email]);
      expect(await dueBellArrivalsOf(ANA_OWN)).toEqual([
        THREE_DAYS_LATE.toISOString(),
      ]);
    });

    it("sends nothing when she sent her form before the first check came", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(NOON_ON_THE_DUE_DAY);
      await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);

      // act
      await checkAt(THREE_DAYS_LATE);

      // assert
      expect(await dueEmails()).toEqual([]);
      expect(await dueBellArrivalsOf(ANA_OWN)).toEqual([]);
      expect(await noticesOf(clientId)).toEqual([]);
    });
  });

  describe("when her coaching has ended", () => {
    it("tells her nothing, also when it ended a minute before the notice", async () => {
      // arrange
      const clientId = await anaPublished();
      await rig.holdClock(LONDON_0759_ON_THE_DUE_DAY);
      await endAnasCoaching(rig, lifecycle);

      // act
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      await checkAt(THE_NEXT_MORNING);

      // assert
      expect(await dueEmails()).toEqual([]);
      expect(await noticesOf(clientId)).toEqual([]);
      expect(await dueBellArrivalsOf(ANA_OWN)).toEqual([]);
    });

    it("stops trying an email again once her coaching has ended", async () => {
      // arrange
      const clientId = await anaPublished();
      await suite.wireMock.stub(resendFailsWithoutVerdict(DUE_EMAIL_KEYS));
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      await rig.holdClock(TEN_MINUTES_LATER);
      await endAnasCoaching(rig, lifecycle);

      // act
      await checkAt(THIRTY_MINUTES_LATER);
      await checkAt(THE_NEXT_MORNING);

      // assert
      expect(await dueEmailAddressees()).toEqual([ANA.email]);
      expect(await noticesOf(clientId)).toEqual([
        expect.objectContaining({
          emailStatus: "not-needed",
          emailAttempts: 1,
        }),
      ]);
    });
  });

  describe("when the email cannot be sent", () => {
    it("tries again 30 minutes later with the same key, and records the email as sent once it is accepted", async () => {
      // arrange
      const clientId = await anaPublished();
      await suite.wireMock.stub(resendFailsWithoutVerdict(DUE_EMAIL_KEYS));
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      const noticesAfterTheFailure = await noticesOf(clientId);
      await suite.wireMock.stub(resendAccepts(DUE_EMAIL_KEYS));

      // act
      await checkAt(TWENTY_NINE_MINUTES_LATER);
      const triesBefore30Minutes = await dueEmails();
      await checkAt(THIRTY_MINUTES_LATER);

      // assert
      const [notice] = noticesAfterTheFailure;
      const tries = await dueEmails();
      expect(noticesAfterTheFailure).toEqual([
        expect.objectContaining({
          emailStatus: "waiting",
          emailAttempts: 1,
          emailLastFailure: "unconfirmed",
        }),
      ]);
      expect(triesBefore30Minutes).toHaveLength(1);
      expect(tries).toHaveLength(2);
      expect(tries[0]?.idempotencyKey).toContain(
        `${DUE_EMAIL_KEYS}${notice?.id}`,
      );
      expect(tries[1]?.idempotencyKey).toBe(tries[0]?.idempotencyKey);
      expect(await noticesOf(clientId)).toEqual([
        expect.objectContaining({ emailStatus: "sent", emailAttempts: 2 }),
      ]);
    });

    it("records an email that keeps failing as failed at 23 hours, sends no request after that, and leaves her the bell notification", async () => {
      // arrange
      const clientId = await anaPublished();
      await suite.wireMock.stub(resendRejects(DUE_EMAIL_KEYS));
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      await checkAt(THIRTY_MINUTES_LATER);
      await checkAt(LATE_ON_THE_DUE_DAY);
      await checkAt(ONE_MINUTE_BEFORE_23_HOURS);
      const noticesBefore23Hours = await noticesOf(clientId);

      // act
      await checkAt(AT_23_HOURS);
      await checkAt(THE_NEXT_MORNING);

      // assert
      const tries = await dueEmails();
      expect(noticesBefore23Hours).toEqual([
        expect.objectContaining({
          emailStatus: "waiting",
          emailAttempts: 3,
          emailLastFailure: "rejected",
        }),
      ]);
      expect(tries).toHaveLength(3);
      expect(
        new Set(tries.map(({ idempotencyKey }) => idempotencyKey)).size,
      ).toBe(1);
      expect(await noticesOf(clientId)).toEqual([
        expect.objectContaining({ emailStatus: "failed", emailAttempts: 3 }),
      ]);
      expect(await dueBellArrivalsOf(ANA_OWN)).toEqual([
        LONDON_0800_ON_THE_DUE_DAY.toISOString(),
      ]);
    });

    it("the operator's listing shows a waiting notice as due and a given-up notice as failed", async () => {
      // arrange
      const clientId = await anaPublished();
      await suite.wireMock.stub(resendRejects(DUE_EMAIL_KEYS));

      // act
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      const dueAfterOneAttempt = await listed(DUE_NOTICES_QUERY);
      const failedAfterOneAttempt = await listed(FAILED_NOTICES_QUERY);
      await checkAt(LATE_ON_THE_DUE_DAY);
      await checkAt(AT_23_HOURS);
      const dueAfterGivingUp = await listed(DUE_NOTICES_QUERY);
      const failedAfterGivingUp = await listed(FAILED_NOTICES_QUERY);
      const scheduledWork = await listed(SCHEDULED_WORK_QUERY);

      // assert
      expect(dueAfterOneAttempt).toEqual([
        {
          id: expect.any(String),
          client_id: clientId,
          noticed_at: LONDON_0800_ON_THE_DUE_DAY,
          email_attempts: 1,
          email_last_attempt_at: LONDON_0800_ON_THE_DUE_DAY,
          email_last_failure: "rejected",
        },
      ]);
      expect(failedAfterOneAttempt).toEqual([]);
      expect(dueAfterGivingUp).toEqual([]);
      expect(failedAfterGivingUp).toEqual([
        {
          ...dueAfterOneAttempt[0],
          email_attempts: 2,
          email_last_attempt_at: LATE_ON_THE_DUE_DAY,
        },
      ]);
      expect(scheduledWork).toContainEqual(
        expect.objectContaining({
          work: "check-in-form-due-notices",
          last_outcome: "succeeded",
          running_or_stopped: false,
        }),
      );
      expect(
        [dueAfterOneAttempt, failedAfterGivingUp, scheduledWork].map(([row]) =>
          Object.keys(row ?? {}),
        ),
      ).toEqual([NOTICE_COLUMNS, NOTICE_COLUMNS, SCHEDULED_WORK_COLUMNS]);
    });

    it("the operator's listing counts the notice a run could not save, and Maria's is saved in that run", async () => {
      // arrange
      const { anasClientId, mariasClientId } = await anaAndMariaPublished(
        programs,
        library,
        PUBLISHED_AT,
      );
      await refuseNoticesOf(anasClientId);

      // act
      try {
        await checkAt(LONDON_0800_ON_THE_DUE_DAY);
      } finally {
        await allowEveryNotice();
      }

      // assert
      expect(await listed(SCHEDULED_WORK_QUERY)).toContainEqual(
        expect.objectContaining({
          work: "check-in-form-due-notices",
          last_outcome: "succeeded",
          last_items_failed: 1,
        }),
      );
      expect(await noticesOf(anasClientId)).toEqual([]);
      expect(await noticesOf(mariasClientId)).toHaveLength(1);
    });

    it("sends Maria's email in the run in which Ana's is rejected before it", async () => {
      // arrange
      const { anasClientId, mariasClientId } = await anaAndMariaPublished(
        programs,
        library,
        PUBLISHED_AT,
      );
      await moveToBucharest(anasClientId);
      await suite.wireMock.stub(resendRejectsTheDueEmailTo(ANA.email));
      await checkAt(BUCHAREST_0800_ON_THE_DUE_DAY);
      const toldBeforeMariasEight = await dueEmailAddressees();

      // act
      await checkAt(LONDON_0800_ON_THE_DUE_DAY);

      // assert
      expect(toldBeforeMariasEight).toEqual([ANA.email]);
      expect(await dueEmailAddressees()).toEqual([
        ANA.email,
        ANA.email,
        MARIA.email,
      ]);
      expect(await noticesOf(anasClientId)).toEqual([
        expect.objectContaining({
          emailStatus: "waiting",
          emailAttempts: 2,
          emailLastFailure: "rejected",
        }),
      ]);
      expect(await noticesOf(mariasClientId)).toEqual([
        expect.objectContaining({ emailStatus: "sent", emailAttempts: 1 }),
      ]);
    });
  });
});

/** Ana's beginner plan published at 12:00 UTC on 4 December 2026; her stored time zone is Europe/London. */
function anaPublished(): Promise<string> {
  return programs.beginnerPlanPublishedOn(PUBLISHED_AT);
}

/** One check for due forms, as the app's timer makes it, at the instant. */
async function checkAt(instant: Date): Promise<void> {
  await rig.holdClock(instant);
  await suite.runScheduledWork();
}

async function dueEmails(): Promise<SentEmail[]> {
  const emails = await suite.sentEmails();

  return emails.filter(({ subject }) => subject === DUE_EMAIL_SUBJECT);
}

/** Who each form-due email request went to, oldest first, accepted or not. */
async function dueEmailAddressees(): Promise<string[]> {
  const emails = await dueEmails();

  return emails.map(({ to }) => to);
}

/** When each form-due notification in her bell arrived, as her bell lists them. */
async function dueBellArrivalsOf(
  session: Parameters<NotificationsJourney["entriesOf"]>[0],
): Promise<string[]> {
  const entries = await notifications.entriesOf(session, DUE_BELL_KIND);

  return entries.map(({ arrivedAt }) => arrivedAt);
}

function noticesOf(clientId: string): Promise<NoticeRow[]> {
  return suite.postgres.queryRows<NoticeRow>({
    sql: `select id, last_form_id as "lastFormId",
        email_status as "emailStatus", email_attempts as "emailAttempts",
        email_last_failure as "emailLastFailure"
      from app.check_in_form_due_notices
      where client_id = $1
      order by noticed_at`,
    values: [clientId],
  });
}

async function refuseNoticesOf(clientId: string): Promise<void> {
  await suite.postgres.executeSql({
    sql: `alter table app.check_in_form_due_notices
      add constraint check_in_form_due_notices_refused
      check (client_id <> '${clientId}') not valid`,
  });
}

async function allowEveryNotice(): Promise<void> {
  await suite.postgres.executeSql({
    sql: `alter table app.check_in_form_due_notices
      drop constraint check_in_form_due_notices_refused`,
  });
}

function listed(query: string): Promise<Record<string, unknown>[]> {
  return suite.postgres.queryRows({ sql: query, values: [] });
}

/** Her client record's time zone, which no entry point changes. */
async function moveToBucharest(clientId: string): Promise<void> {
  await suite.postgres.executeSql({
    sql: "update app.clients set booking_time_zone = 'Europe/Bucharest' where id = $1",
    values: [clientId],
  });
}

function resendRejectsTheDueEmailTo(address: string): WireMockStub {
  const rejection = resendRejects(DUE_EMAIL_KEYS);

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
