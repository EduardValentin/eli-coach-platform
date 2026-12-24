import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";

const suite = new ApiIntegrationTestSuite();

const FORM_DUE_NOTICES = "check-in-form-due-notices";
const ATTACHMENTS_CLEAN_UP = "check-in-form-attachments-clean-up";

const EIGHT_O_CLOCK = new Date("2026-12-18T08:00:00.000Z");
const FIVE_MINUTES_LATER = new Date("2026-12-18T08:05:00.000Z");

/** The code Postgres gives a statement whose table is not there. */
const UNDEFINED_TABLE = "42P01";

type RunRow = {
  lastStartedAt: Date;
  lastFinishedAt: Date | null;
  lastOutcome: string | null;
  lastErrorClass: string | null;
  lastErrorCode: string | null;
  lastSucceededAt: Date | null;
  lastItemsFailed: number | null;
};

describe("scheduled work runs integration", () => {
  beforeAll(async () => {
    await suite.start();
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it("a run that succeeds is recorded with its start, finish and success", async () => {
    // arrange
    await suite.setServerClock(EIGHT_O_CLOCK);

    // act
    await suite.runScheduledWork();

    // assert
    expect(await runOf(FORM_DUE_NOTICES)).toMatchObject({
      lastStartedAt: EIGHT_O_CLOCK,
      lastFinishedAt: EIGHT_O_CLOCK,
      lastOutcome: "succeeded",
      lastErrorClass: null,
      lastErrorCode: null,
      lastSucceededAt: EIGHT_O_CLOCK,
      lastItemsFailed: 0,
    });
    expect(await runOf(ATTACHMENTS_CLEAN_UP)).toMatchObject({
      lastOutcome: "succeeded",
      lastItemsFailed: null,
    });
  });

  it("a later run replaces the record", async () => {
    // arrange
    await suite.setServerClock(EIGHT_O_CLOCK);
    await suite.runScheduledWork();
    await suite.setServerClock(FIVE_MINUTES_LATER);

    // act
    await suite.runScheduledWork();

    // assert
    expect(await runCount()).toBe(2);
    expect(await runOf(FORM_DUE_NOTICES)).toMatchObject({
      lastStartedAt: FIVE_MINUTES_LATER,
      lastFinishedAt: FIVE_MINUTES_LATER,
      lastSucceededAt: FIVE_MINUTES_LATER,
    });
  });

  it("a run that throws is recorded as failed and keeps the last success", async () => {
    // arrange
    await suite.setServerClock(EIGHT_O_CLOCK);
    await suite.runScheduledWork();
    await suite.setServerClock(FIVE_MINUTES_LATER);
    await makeNoticesUnreadable();

    // act
    try {
      await suite.runScheduledWork();
    } finally {
      await makeNoticesReadable();
    }

    // assert
    expect(await runOf(FORM_DUE_NOTICES)).toMatchObject({
      lastStartedAt: FIVE_MINUTES_LATER,
      lastFinishedAt: FIVE_MINUTES_LATER,
      lastOutcome: "failed",
      lastErrorClass: expect.any(String),
      lastErrorCode: UNDEFINED_TABLE,
      lastSucceededAt: EIGHT_O_CLOCK,
      lastItemsFailed: null,
    });
    expect(await runOf(ATTACHMENTS_CLEAN_UP)).toMatchObject({
      lastOutcome: "succeeded",
      lastSucceededAt: FIVE_MINUTES_LATER,
    });
  });
});

async function makeNoticesUnreadable(): Promise<void> {
  await suite.postgres.executeSql({
    sql: "alter table app.check_in_form_due_notices rename to check_in_form_due_notices_unreadable",
  });
}

async function makeNoticesReadable(): Promise<void> {
  await suite.postgres.executeSql({
    sql: "alter table app.check_in_form_due_notices_unreadable rename to check_in_form_due_notices",
  });
}

async function runOf(work: string): Promise<RunRow | undefined> {
  const [row] = await suite.postgres.queryRows<RunRow>({
    sql: `select last_started_at as "lastStartedAt",
        last_finished_at as "lastFinishedAt",
        last_outcome as "lastOutcome",
        last_error_class as "lastErrorClass",
        last_error_code as "lastErrorCode",
        last_succeeded_at as "lastSucceededAt",
        last_items_failed as "lastItemsFailed"
      from app.scheduled_work_runs
      where work = $1`,
    values: [work],
  });

  return row;
}

async function runCount(): Promise<number> {
  const [row] = await suite.postgres.queryRows<{ count: string }>({
    sql: "select count(*) from app.scheduled_work_runs",
    values: [],
  });

  return Number(row!.count);
}
