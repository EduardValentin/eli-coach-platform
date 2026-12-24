import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";

import { PostgresScheduledWorkRunsRepository } from "./postgres-scheduled-work-runs-repository.server";

const suite = new ApiIntegrationTestSuite();

const WORK = "some-scheduled-work";

const T1 = new Date("2026-12-18T08:00:00.000Z");
const T2 = new Date("2026-12-18T08:05:00.000Z");

const SUCCEEDED = { kind: "succeeded", itemsFailed: null } as const;
const FAILED = { kind: "failed", errorClass: "Boom", errorCode: null } as const;

type RunRow = {
  work: string;
  lastStartedAt: Date;
  lastFinishedAt: Date | null;
  lastOutcome: string | null;
  lastErrorClass: string | null;
  lastErrorCode: string | null;
  lastSucceededAt: Date | null;
  lastItemsFailed: number | null;
};

describe("PostgresScheduledWorkRunsRepository", () => {
  beforeAll(async () => {
    await suite.start();
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it("a failed run keeps the time of the last success", async () => {
    // arrange
    const repository = runsRepository();
    await repository.finished({ work: WORK, at: T1, outcome: SUCCEEDED });
    await repository.started({ work: WORK, at: T2 });

    // act
    await repository.finished({ work: WORK, at: T2, outcome: FAILED });

    // assert
    expect(await runRows()).toEqual([
      {
        work: WORK,
        lastStartedAt: T2,
        lastFinishedAt: T2,
        lastOutcome: "failed",
        lastErrorClass: "Boom",
        lastErrorCode: null,
        lastSucceededAt: T1,
        lastItemsFailed: null,
      },
    ]);
  });

  it("a failed run is recorded with its error's class and code", async () => {
    // arrange
    const repository = runsRepository();

    // act
    await repository.finished({
      work: WORK,
      at: T1,
      outcome: { kind: "failed", errorClass: "Boom", errorCode: "23505" },
    });

    // assert
    expect(await runRows()).toMatchObject([
      { lastOutcome: "failed", lastErrorClass: "Boom", lastErrorCode: "23505" },
    ]);
  });

  it("a success clears the last error", async () => {
    // arrange
    const repository = runsRepository();
    await repository.finished({
      work: WORK,
      at: T1,
      outcome: { kind: "failed", errorClass: "Boom", errorCode: "23505" },
    });

    // act
    await repository.finished({
      work: WORK,
      at: T2,
      outcome: { kind: "succeeded", itemsFailed: 0 },
    });

    // assert
    expect(await runRows()).toMatchObject([
      {
        lastOutcome: "succeeded",
        lastErrorClass: null,
        lastErrorCode: null,
        lastSucceededAt: T2,
        lastItemsFailed: 0,
      },
    ]);
  });

  it("a failure clears the count of the last success", async () => {
    // arrange
    const repository = runsRepository();
    await repository.finished({
      work: WORK,
      at: T1,
      outcome: { kind: "succeeded", itemsFailed: 3 },
    });

    // act
    await repository.finished({ work: WORK, at: T2, outcome: FAILED });

    // assert
    expect(await runRows()).toMatchObject([
      { lastOutcome: "failed", lastSucceededAt: T1, lastItemsFailed: null },
    ]);
  });

  it("a run that started and has not finished shows a start later than its finish", async () => {
    // arrange
    const repository = runsRepository();
    await repository.finished({ work: WORK, at: T1, outcome: SUCCEEDED });

    // act
    await repository.started({ work: WORK, at: T2 });

    // assert
    expect(await runRows()).toMatchObject([
      {
        lastStartedAt: T2,
        lastFinishedAt: T1,
        lastOutcome: "succeeded",
        lastSucceededAt: T1,
      },
    ]);
  });

  it("a first run that started and has not finished has no finish and no outcome", async () => {
    // arrange
    const repository = runsRepository();

    // act
    await repository.started({ work: WORK, at: T1 });

    // assert
    expect(await runRows()).toEqual([
      {
        work: WORK,
        lastStartedAt: T1,
        lastFinishedAt: null,
        lastOutcome: null,
        lastErrorClass: null,
        lastErrorCode: null,
        lastSucceededAt: null,
        lastItemsFailed: null,
      },
    ]);
  });

  it("two copies recording the same work do not collide", async () => {
    // arrange
    const repository = runsRepository();
    const start = { work: WORK, at: T1 };
    const finish = { work: WORK, at: T2, outcome: SUCCEEDED };

    // act
    await Promise.all([repository.started(start), repository.started(start)]);
    await Promise.all([
      repository.finished(finish),
      repository.finished(finish),
    ]);

    // assert
    expect(await runRows()).toMatchObject([
      { work: WORK, lastStartedAt: T1, lastFinishedAt: T2 },
    ]);
  });

  it("a finish with no recorded start is still kept", async () => {
    // arrange
    const repository = runsRepository();

    // act
    await repository.finished({ work: WORK, at: T1, outcome: SUCCEEDED });

    // assert
    expect(await runRows()).toMatchObject([
      { work: WORK, lastStartedAt: T1, lastFinishedAt: T1 },
    ]);
  });

  it("each work keeps a record of its own", async () => {
    // arrange
    const repository = runsRepository();

    // act
    await repository.started({ work: WORK, at: T1 });
    await repository.started({ work: "other-scheduled-work", at: T2 });

    // assert
    expect(await runRows()).toMatchObject([
      { work: "other-scheduled-work", lastStartedAt: T2 },
      { work: WORK, lastStartedAt: T1 },
    ]);
  });
});

function runsRepository(): PostgresScheduledWorkRunsRepository {
  return new PostgresScheduledWorkRunsRepository(
    suite.postgres.applicationDatabase(),
  );
}

function runRows(): Promise<RunRow[]> {
  return suite.postgres.queryRows<RunRow>({
    sql: `select work,
        last_started_at as "lastStartedAt",
        last_finished_at as "lastFinishedAt",
        last_outcome as "lastOutcome",
        last_error_class as "lastErrorClass",
        last_error_code as "lastErrorCode",
        last_succeeded_at as "lastSucceededAt",
        last_items_failed as "lastItemsFailed"
      from app.scheduled_work_runs
      order by work`,
    values: [],
  });
}
