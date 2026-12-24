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

import { PostgresFormDueNoticesRepository } from "./postgres-form-due-notices-repository.server";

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
const NOTICED_LATER_AT = new Date("2026-12-29T06:00:00.000Z");
const FIRST_TRIED_AT = new Date("2026-12-29T06:01:00.000Z");
const TRIED_AGAIN_AT = new Date("2026-12-29T06:31:00.000Z");

type NoticeRow = {
  clientId: string;
  lastFormId: string | null;
  noticedAt: Date;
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

describe("PostgresFormDueNoticesRepository", () => {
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

  it("saves one notice of two saved at the same moment for a client who has sent no form", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const notice = { clientId, lastFormId: null, noticedAt: NOTICED_AT };

    // act
    const outcomes = await saveInTwoUnitsOfWorkAtOnce(notice);

    // assert
    expect(outcomes).toEqual(["already-saved", "saved"]);
    expect(await noticeRowsOf(clientId)).toEqual([
      { ...notice, ...NOT_YET_TRIED },
    ]);
  });

  it("saves one notice of two saved at the same moment for the same client and last form", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const [lastFormId] = await formsSentOn(clientId, [DECEMBER_8]);
    const notice = { clientId, lastFormId, noticedAt: NOTICED_AT };

    // act
    const outcomes = await saveInTwoUnitsOfWorkAtOnce(notice);

    // assert
    expect(outcomes).toEqual(["already-saved", "saved"]);
    expect(await noticeRowsOf(clientId)).toEqual([
      { ...notice, ...NOT_YET_TRIED },
    ]);
  });

  it("saves a notice of its own after no form and after each form she sent, and none of them twice", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const [firstFormId, secondFormId] = await formsSentOn(clientId, [
      DECEMBER_8,
      DECEMBER_15,
    ]);
    const repository = new PostgresFormDueNoticesRepository(
      suite.postgres.applicationDatabase(),
    );
    const afterNoForm = { clientId, lastFormId: null, noticedAt: NOTICED_AT };
    const afterFirstForm = { ...afterNoForm, lastFormId: firstFormId };
    const afterSecondForm = { ...afterNoForm, lastFormId: secondFormId };

    // act
    const outcomes = [
      await repository.save(afterNoForm),
      await repository.save(afterFirstForm),
      await repository.save(afterSecondForm),
      await repository.save({ ...afterNoForm, noticedAt: NOTICED_LATER_AT }),
      await repository.save({ ...afterFirstForm, noticedAt: NOTICED_LATER_AT }),
    ];

    // assert
    expect(outcomes).toEqual([
      "saved",
      "saved",
      "saved",
      "already-saved",
      "already-saved",
    ]);
    expect(await noticeRowsOf(clientId)).toEqual([
      { ...afterFirstForm, ...NOT_YET_TRIED },
      { ...afterSecondForm, ...NOT_YET_TRIED },
      { ...afterNoForm, ...NOT_YET_TRIED },
    ]);
  });

  it("finds the notice saved for a client after her last form, and after none", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const [lastFormId] = await formsSentOn(clientId, [DECEMBER_8]);
    const afterNoFormId = await savedNotice({
      clientId,
      lastFormId: null,
      noticedAt: NOTICED_AT,
    });
    const afterFormId = await savedNotice({
      clientId,
      lastFormId: lastFormId!,
      noticedAt: NOTICED_LATER_AT,
    });
    const repository = noticesRepository();

    // act
    const found = [
      await repository.findFor({ clientId, lastFormId: null }),
      await repository.findFor({ clientId, lastFormId: lastFormId! }),
    ];

    // assert
    expect(found).toEqual([
      { id: afterNoFormId, noticedAt: NOTICED_AT },
      { id: afterFormId, noticedAt: NOTICED_LATER_AT },
    ]);
  });

  it("finds no notice for a due form that has none saved", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const [firstFormId, secondFormId] = await formsSentOn(clientId, [
      DECEMBER_8,
      DECEMBER_15,
    ]);
    await savedNotice({
      clientId,
      lastFormId: firstFormId!,
      noticedAt: NOTICED_AT,
    });
    const repository = noticesRepository();

    // act
    const found = [
      await repository.findFor({ clientId, lastFormId: null }),
      await repository.findFor({ clientId, lastFormId: secondFormId! }),
    ];

    // assert
    expect(found).toEqual([null, null]);
  });

  it("lists waiting notices never tried or last tried by the given moment, oldest first", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const [firstFormId, secondFormId, thirdFormId] = await formsSentOn(
      clientId,
      [DECEMBER_8, DECEMBER_15, DECEMBER_22],
    );
    const repository = noticesRepository();
    const triedThenId = await savedNotice({
      clientId,
      lastFormId: secondFormId!,
      noticedAt: NOTICED_LATER_AT,
    });
    const neverTriedId = await savedNotice({
      clientId,
      lastFormId: null,
      noticedAt: NOTICED_AT,
    });
    const triedSinceId = await savedNotice({
      clientId,
      lastFormId: firstFormId!,
      noticedAt: NOTICED_AT,
    });
    const closedId = await savedNotice({
      clientId,
      lastFormId: thirdFormId!,
      noticedAt: NOTICED_AT,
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
        clientId,
        lastFormId: null,
        noticedAt: NOTICED_AT,
        emailAttempts: 0,
        emailFirstAttemptAt: null,
      },
      {
        id: triedThenId,
        clientId,
        lastFormId: secondFormId,
        noticedAt: NOTICED_LATER_AT,
        emailAttempts: 1,
        emailFirstAttemptAt: FIRST_TRIED_AT,
      },
    ]);
  });

  it.each([
    ["first attempt", null],
    ["retry", FIRST_TRIED_AT],
  ])(
    "gives a %s to one of two claims made at the same moment",
    async (_label, triedAt) => {
      // arrange
      const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
      const noticeId = await savedNotice({
        clientId,
        lastFormId: null,
        noticedAt: NOTICED_AT,
      });
      const repository = noticesRepository();
      if (triedAt) {
        await repository.claimAttempt({
          id: noticeId,
          lastAttemptUntil: triedAt,
          at: triedAt,
        });
      }
      const claim = {
        id: noticeId,
        lastAttemptUntil: FIRST_TRIED_AT,
        at: TRIED_AGAIN_AT,
      };

      // act
      const outcomes = await Promise.all([
        repository.claimAttempt(claim),
        repository.claimAttempt(claim),
      ]);

      // assert
      expect(outcomes.sort()).toEqual(["claimed", "taken"]);
      expect(await noticeRowsOf(clientId)).toMatchObject([
        { emailAttempts: triedAt ? 2 : 1 },
      ]);
    },
  );

  it("sets the first attempt time once and counts the attempts", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const noticeId = await savedNotice({
      clientId,
      lastFormId: null,
      noticedAt: NOTICED_AT,
    });
    const repository = noticesRepository();

    // act
    await repository.claimAttempt({
      id: noticeId,
      lastAttemptUntil: NOTICED_AT,
      at: FIRST_TRIED_AT,
    });
    await repository.claimAttempt({
      id: noticeId,
      lastAttemptUntil: FIRST_TRIED_AT,
      at: TRIED_AGAIN_AT,
    });

    // assert
    expect(await noticeRowsOf(clientId)).toMatchObject([
      {
        emailStatus: "waiting",
        emailAttempts: 2,
        emailFirstAttemptAt: FIRST_TRIED_AT,
        emailLastAttemptAt: TRIED_AGAIN_AT,
      },
    ]);
  });

  it("keeps a failed attempt waiting with the kind of its failure", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const noticeId = await savedNotice({
      clientId,
      lastFormId: null,
      noticedAt: NOTICED_AT,
    });

    // act
    await noticesRepository().recordAttemptFailure({
      id: noticeId,
      failure: "timed-out",
    });

    // assert
    expect(await noticeRowsOf(clientId)).toMatchObject([
      { emailStatus: "waiting", emailLastFailure: "timed-out" },
    ]);
  });

  it("records a notice as sent even after it was closed", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const noticeId = await savedNotice({
      clientId,
      lastFormId: null,
      noticedAt: NOTICED_AT,
    });
    const repository = noticesRepository();
    await repository.close({ id: noticeId, status: "failed" });

    // act
    await repository.recordSent(noticeId);

    // assert
    expect(await noticeRowsOf(clientId)).toMatchObject([
      { emailStatus: "sent" },
    ]);
  });

  it("leaves a sent notice as sent when it is closed, claimed or recorded as failed afterwards", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(PUBLISHED_AT);
    const noticeId = await savedNotice({
      clientId,
      lastFormId: null,
      noticedAt: NOTICED_AT,
    });
    const repository = noticesRepository();
    await repository.recordSent(noticeId);

    // act
    await repository.close({ id: noticeId, status: "not-needed" });
    await repository.recordAttemptFailure({
      id: noticeId,
      failure: "rejected",
    });
    const claim = await repository.claimAttempt({
      id: noticeId,
      lastAttemptUntil: FIRST_TRIED_AT,
      at: FIRST_TRIED_AT,
    });

    // assert
    expect(claim).toBe("taken");
    expect(await noticeRowsOf(clientId)).toMatchObject([
      { ...NOT_YET_TRIED, emailStatus: "sent" },
    ]);
  });
});

function noticesRepository(): PostgresFormDueNoticesRepository {
  return new PostgresFormDueNoticesRepository(
    suite.postgres.applicationDatabase(),
  );
}

async function savedNotice(notice: {
  clientId: string;
  lastFormId: string | null;
  noticedAt: Date;
}): Promise<string> {
  await noticesRepository().save(notice);
  const [row] = await suite.postgres.queryRows<{ id: string }>({
    sql: `select id from app.check_in_form_due_notices
      where client_id = $1 and last_form_id is not distinct from $2`,
    values: [notice.clientId, notice.lastFormId],
  });

  return row!.id;
}

async function saveInTwoUnitsOfWorkAtOnce(notice: {
  clientId: string;
  lastFormId: string | null;
  noticedAt: Date;
}): Promise<string[]> {
  const database = suite.postgres.applicationDatabase();
  const repository = new PostgresFormDueNoticesRepository(database);
  const unitOfWork = createUnitOfWork(database);
  const outcomes = await Promise.all([
    unitOfWork(() => repository.save(notice)),
    unitOfWork(() => repository.save(notice)),
  ]);

  return outcomes.sort();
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

function noticeRowsOf(clientId: string): Promise<NoticeRow[]> {
  return suite.postgres.queryRows<NoticeRow>({
    sql: `select notice.client_id as "clientId",
        notice.last_form_id as "lastFormId",
        notice.noticed_at as "noticedAt",
        notice.email_status as "emailStatus",
        notice.email_attempts as "emailAttempts",
        notice.email_first_attempt_at as "emailFirstAttemptAt",
        notice.email_last_attempt_at as "emailLastAttemptAt",
        notice.email_last_failure as "emailLastFailure"
      from app.check_in_form_due_notices notice
      left join app.check_in_forms form on form.id = notice.last_form_id
      where notice.client_id = $1
      order by form.sent_at nulls last`,
    values: [clientId],
  });
}
