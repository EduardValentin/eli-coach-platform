import { createUnitOfWork } from "~/shared/database/index.server";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  CheckInFormsJourney,
  expectStatus,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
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
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";

import { PostgresFormDueNoticesRepository } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/form-due-notices/postgres-form-due-notices-repository.server";

import { PostgresFormRemindersRepository } from "./postgres-form-reminders-repository.server";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const programs = new TrainingProgramsJourney(rig, onboarding);
const forms = new CheckInFormsJourney(rig);

const ANA_OWN = clientSessionOf(ANA);

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_8 = new Date("2026-12-08T12:00:00.000Z");
const DECEMBER_15 = new Date("2026-12-15T12:00:00.000Z");
const DECEMBER_22 = new Date("2026-12-22T12:00:00.000Z");
const NOTICED_AT = new Date("2026-12-22T06:00:00.000Z");
const REMINDED_AT = new Date("2026-12-24T06:00:00.000Z");
const REMINDED_LATER_AT = new Date("2026-12-25T06:00:00.000Z");
const FIRST_TRIED_AT = new Date("2026-12-25T06:01:00.000Z");
const TRIED_AGAIN_AT = new Date("2026-12-25T06:31:00.000Z");

type ReminderRow = {
  noticeId: string;
  remindedAt: Date;
  emailStatus: string;
  emailAttempts: number;
  emailFirstAttemptAt: Date | null;
  emailLastAttemptAt: Date | null;
  emailLastFailure: string | null;
};

const NOT_YET_TRIED = {
  emailStatus: "waiting",
  emailAttempts: 0,
  emailFirstAttemptAt: null,
  emailLastAttemptAt: null,
  emailLastFailure: null,
};

describe("PostgresFormRemindersRepository", () => {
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

  it("saves one reminder for a notice reminded twice", async () => {
    // arrange
    const noticeId = await noticeAfterNoForm();
    const repository = remindersRepository();

    // act
    const outcomes = [
      await repository.save({ noticeId, remindedAt: REMINDED_AT }),
      await repository.save({ noticeId, remindedAt: REMINDED_LATER_AT }),
    ];

    // assert
    expect(outcomes).toEqual(["saved", "already-saved"]);
    expect(await reminderRows()).toEqual([
      { noticeId, remindedAt: REMINDED_AT, ...NOT_YET_TRIED },
    ]);
  });

  it("saves one reminder of two saved at the same moment for a notice", async () => {
    // arrange
    const reminder = {
      noticeId: await noticeAfterNoForm(),
      remindedAt: REMINDED_AT,
    };
    const repository = remindersRepository();
    const unitOfWork = createUnitOfWork(suite.postgres.applicationDatabase());

    // act
    const outcomes = await Promise.all([
      unitOfWork(() => repository.save(reminder)),
      unitOfWork(() => repository.save(reminder)),
    ]);

    // assert
    expect(outcomes.sort()).toEqual(["already-saved", "saved"]);
    expect(await reminderRows()).toEqual([{ ...reminder, ...NOT_YET_TRIED }]);
  });

  it("lists waiting reminders never tried or last tried by the given moment, oldest first, with the client and last form of their notices", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const [firstFormId, secondFormId, thirdFormId] = await formsSentOn(
      clientId,
      [DECEMBER_8, DECEMBER_15, DECEMBER_22],
    );
    const repository = remindersRepository();
    const neverTriedNoticeId = await savedNotice({
      clientId,
      lastFormId: null,
    });
    const triedThenNoticeId = await savedNotice({
      clientId,
      lastFormId: secondFormId!,
    });
    const triedThenId = await savedReminder({
      noticeId: triedThenNoticeId,
      remindedAt: REMINDED_LATER_AT,
    });
    const neverTriedId = await savedReminder({
      noticeId: neverTriedNoticeId,
      remindedAt: REMINDED_AT,
    });
    const triedSinceId = await savedReminder({
      noticeId: await savedNotice({ clientId, lastFormId: firstFormId! }),
      remindedAt: REMINDED_AT,
    });
    const closedId = await savedReminder({
      noticeId: await savedNotice({ clientId, lastFormId: thirdFormId! }),
      remindedAt: REMINDED_AT,
    });
    await repository.claimAttempt({
      id: triedThenId,
      lastAttemptUntil: FIRST_TRIED_AT,
      at: FIRST_TRIED_AT,
    });
    await repository.claimAttempt({
      id: triedSinceId,
      lastAttemptUntil: FIRST_TRIED_AT,
      at: new Date(FIRST_TRIED_AT.getTime() + 1),
    });
    await repository.close({ id: closedId, status: "not-needed" });

    // act
    const waiting = await repository.listWaiting({
      lastAttemptUntil: FIRST_TRIED_AT,
    });

    // assert
    expect(waiting).toEqual([
      {
        id: neverTriedId,
        noticeId: neverTriedNoticeId,
        clientId,
        lastFormId: null,
        remindedAt: REMINDED_AT,
        emailAttempts: 0,
        emailFirstAttemptAt: null,
      },
      {
        id: triedThenId,
        noticeId: triedThenNoticeId,
        clientId,
        lastFormId: secondFormId,
        remindedAt: REMINDED_LATER_AT,
        emailAttempts: 1,
        emailFirstAttemptAt: FIRST_TRIED_AT,
      },
    ]);
  });

  it("gives an attempt to one of two claims made at the same moment", async () => {
    // arrange
    const id = await reminderAfterNoForm();
    const repository = remindersRepository();
    const claim = {
      id,
      lastAttemptUntil: REMINDED_AT,
      at: FIRST_TRIED_AT,
    };

    // act
    const outcomes = await Promise.all([
      repository.claimAttempt(claim),
      repository.claimAttempt(claim),
    ]);

    // assert
    expect(outcomes.sort()).toEqual(["claimed", "taken"]);
    expect(await reminderRows()).toMatchObject([{ emailAttempts: 1 }]);
  });

  it("sets the first attempt time once and counts the attempts", async () => {
    // arrange
    const id = await reminderAfterNoForm();
    const repository = remindersRepository();

    // act
    const outcomes = [
      await repository.claimAttempt({
        id,
        lastAttemptUntil: REMINDED_AT,
        at: FIRST_TRIED_AT,
      }),
      await repository.claimAttempt({
        id,
        lastAttemptUntil: FIRST_TRIED_AT,
        at: TRIED_AGAIN_AT,
      }),
    ];

    // assert
    expect(outcomes).toEqual(["claimed", "claimed"]);
    expect(await reminderRows()).toMatchObject([
      {
        emailStatus: "waiting",
        emailAttempts: 2,
        emailFirstAttemptAt: FIRST_TRIED_AT,
        emailLastAttemptAt: TRIED_AGAIN_AT,
      },
    ]);
  });

  it("keeps a failed attempt waiting with the kind of its failure until it is closed", async () => {
    // arrange
    const id = await reminderAfterNoForm();
    const repository = remindersRepository();

    // act
    await repository.recordAttemptFailure({ id, failure: "timed-out" });
    const afterFailure = await reminderRows();
    await repository.close({ id, status: "failed" });
    const afterClose = await reminderRows();

    // assert
    expect(afterFailure).toMatchObject([
      { emailStatus: "waiting", emailLastFailure: "timed-out" },
    ]);
    expect(afterClose).toMatchObject([
      { emailStatus: "failed", emailLastFailure: "timed-out" },
    ]);
  });

  it("records a reminder as sent even after it was closed", async () => {
    // arrange
    const id = await reminderAfterNoForm();
    const repository = remindersRepository();
    await repository.close({ id, status: "failed" });

    // act
    await repository.recordSent(id);

    // assert
    expect(await reminderRows()).toMatchObject([{ emailStatus: "sent" }]);
  });

  it("leaves a sent reminder as sent when it is closed, claimed or recorded as failed afterwards", async () => {
    // arrange
    const id = await reminderAfterNoForm();
    const repository = remindersRepository();
    await repository.recordSent(id);

    // act
    await repository.close({ id, status: "not-needed" });
    await repository.recordAttemptFailure({ id, failure: "rejected" });
    const claim = await repository.claimAttempt({
      id,
      lastAttemptUntil: FIRST_TRIED_AT,
      at: FIRST_TRIED_AT,
    });

    // assert
    expect(claim).toBe("taken");
    expect(await reminderRows()).toMatchObject([
      { ...NOT_YET_TRIED, emailStatus: "sent" },
    ]);
  });
});

function remindersRepository(): PostgresFormRemindersRepository {
  return new PostgresFormRemindersRepository(
    suite.postgres.applicationDatabase(),
  );
}

async function noticeAfterNoForm(): Promise<string> {
  const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);

  return savedNotice({ clientId, lastFormId: null });
}

async function reminderAfterNoForm(): Promise<string> {
  return savedReminder({
    noticeId: await noticeAfterNoForm(),
    remindedAt: REMINDED_AT,
  });
}

async function savedNotice(dueForm: {
  clientId: string;
  lastFormId: string | null;
}): Promise<string> {
  const repository = new PostgresFormDueNoticesRepository(
    suite.postgres.applicationDatabase(),
  );
  await repository.save({ ...dueForm, noticedAt: NOTICED_AT });

  return (await repository.findFor(dueForm))!.id;
}

async function savedReminder(reminder: {
  noticeId: string;
  remindedAt: Date;
}): Promise<string> {
  await remindersRepository().save(reminder);
  const [row] = await suite.postgres.queryRows<{ id: string }>({
    sql: "select id from app.check_in_form_reminders where notice_id = $1",
    values: [reminder.noticeId],
  });

  return row!.id;
}

/** The ids of the forms she sends, one on each day, oldest first. */
async function formsSentOn(
  clientId: string,
  days: readonly Date[],
): Promise<string[]> {
  for (const day of days) {
    await rig.holdClock(day);
    await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);
  }

  return (await forms.sentFormIdsNewestFirstOf(clientId)).reverse();
}

function reminderRows(): Promise<ReminderRow[]> {
  return suite.postgres.queryRows<ReminderRow>({
    sql: `select notice_id as "noticeId",
        reminded_at as "remindedAt",
        email_status as "emailStatus",
        email_attempts as "emailAttempts",
        email_first_attempt_at as "emailFirstAttemptAt",
        email_last_attempt_at as "emailLastAttemptAt",
        email_last_failure as "emailLastFailure"
      from app.check_in_form_reminders`,
    values: [],
  });
}
