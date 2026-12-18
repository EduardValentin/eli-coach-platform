import type { DatabaseClient } from "~/shared/database";
import {
  CheckInSeries,
  type CheckInSeriesSnapshot,
} from "~/bounded-contexts/clients/check-ins/domain/check-in";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import {
  checkInConstraints,
  checkInsTable,
} from "~/bounded-contexts/clients/check-ins/adapters/outbound/persistence/schema.server";

import { PostgresCheckInSeriesRepository } from "./postgres-check-in-series-repository.server";

const CLIENT_ID = "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02";
const SET_UP_AT = new Date("2026-10-13T08:00:00.000Z");

const SERIES_ROW: CheckInSeriesSnapshot = {
  id: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
  clientId: CLIENT_ID,
  weekday: "wednesday",
  hour: 18,
  timeZone: "Europe/Bucharest",
  coversFrom: new Date("2026-10-14T08:00:00.000Z"),
  coversUntil: new Date("2027-01-13T08:00:00.000Z"),
  setUpAt: SET_UP_AT,
  changedAt: null,
  stoppedAt: null,
};

const dialect = new PgDialect();

const WEEK_ROW = {
  id: "6f2b9c1e-4d3a-4e8b-9a7c-1d2e3f4a5b6c",
  seriesId: SERIES_ROW.id,
  clientId: CLIENT_ID,
  startsAt: new Date("2026-10-14T15:00:00.000Z"),
  clientTimeZone: "Europe/London",
  coachTimeZone: "Europe/Bucharest",
  kind: "recurring",
  status: "approved",
  initiatedBy: "coach",
  proposedBy: "coach",
  note: null,
  requestedAt: SET_UP_AT,
  answeredAt: SET_UP_AT,
  earlierStartsAt: null,
  moves: 0,
  newTimeNote: null,
};

describe("PostgresCheckInSeriesRepository#find", () => {
  it("maps a stored row into the series the domain reads", async () => {
    // arrange
    const postgresCheckInSeriesRepository = seriesOver(
      createDatabaseReturning([SERIES_ROW]),
    );

    // act
    const series = await postgresCheckInSeriesRepository.find(SERIES_ROW.id);

    // assert
    expect(series?.toSnapshot()).toEqual(SERIES_ROW);
  });

  it("finds no series for an identifier that matches no row", async () => {
    // arrange
    const postgresCheckInSeriesRepository = seriesOver(
      createDatabaseReturning([]),
    );

    // act
    const series = await postgresCheckInSeriesRepository.find(SERIES_ROW.id);

    // assert
    expect(series).toBeNull();
  });
});

describe("PostgresCheckInSeriesRepository#findActiveForClient", () => {
  it("maps the client's series that is not stopped", async () => {
    // arrange
    const postgresCheckInSeriesRepository = seriesOver(
      createDatabaseReturning([SERIES_ROW]),
    );

    // act
    const series =
      await postgresCheckInSeriesRepository.findActiveForClient(CLIENT_ID);

    // assert
    expect(series?.id).toBe(SERIES_ROW.id);
    expect(series?.isStopped()).toBe(false);
  });
});

describe("PostgresCheckInSeriesRepository#listOccurrences", () => {
  it("maps every week of the series into the check-ins the domain reads", async () => {
    // arrange
    const postgresCheckInSeriesRepository = seriesOver(
      createDatabaseReturning([WEEK_ROW]),
    );

    // act
    const weeks = await postgresCheckInSeriesRepository.listOccurrences(
      SERIES_ROW.id,
    );

    // assert
    expect(weeks.map((week) => week.toSnapshot())).toEqual([
      expect.objectContaining({
        id: WEEK_ROW.id,
        seriesId: SERIES_ROW.id,
        kind: "recurring",
        recordedStatus: "approved",
      }),
    ]);
  });
});

describe("PostgresCheckInSeriesRepository#start", () => {
  it("answers that a series exists when the one-active-series index refuses the insert", async () => {
    // arrange
    const postgresCheckInSeriesRepository = seriesOver(
      createDatabaseFailingTransactions(
        Object.assign(new Error("duplicate key value"), {
          cause: {
            code: "23505",
            constraint: checkInConstraints.activeSeriesPerClient,
          },
        }),
      ),
    );

    // act
    const result = await postgresCheckInSeriesRepository.start(
      CheckInSeries.reconstitute(SERIES_ROW),
    );

    // assert
    expect(result).toBe("series_exists");
  });

  it("rethrows any other failure of the set-up transaction", async () => {
    // arrange
    const failure = new Error("connection reset");
    const postgresCheckInSeriesRepository = seriesOver(
      createDatabaseFailingTransactions(failure),
    );

    // act
    const start = postgresCheckInSeriesRepository.start(
      CheckInSeries.reconstitute(SERIES_ROW),
    );

    // assert
    await expect(start).rejects.toBe(failure);
  });
});

describe("PostgresCheckInSeriesRepository#stop", () => {
  it("stamps every week of the series from the stop on as withdrawn with its series, cancelled ones included", async () => {
    // arrange
    const at = new Date("2026-10-20T09:00:00.000Z");
    const database = createDatabaseRecordingUpdates([
      [{ clientId: CLIENT_ID }],
      [{ id: WEEK_ROW.id, reservationId: null }],
    ]);
    const postgresCheckInSeriesRepository = seriesOver(database.client);

    // act
    const result = await postgresCheckInSeriesRepository.stop({
      seriesId: SERIES_ROW.id,
      expected: { changedAt: null },
      at,
    });

    // assert
    expect(result).toEqual({
      status: "stopped",
      cancelledIds: [WEEK_ROW.id],
      freedReservationIds: [],
    });
    const stamp = database.stampsOfWithdrawnWeeks();
    expect(stamp).toHaveLength(1);
    expect(stamp[0]?.values).toEqual({ withdrawnWithSeriesAt: at });
    const filter = dialect.sqlToQuery(stamp[0]?.condition as SQL);
    expect(filter.sql).toBe(
      `("app"."check_ins"."series_id" = $1 and "app"."check_ins"."starts_at" >= $2 and "app"."check_ins"."withdrawn_with_series_at" is null)`,
    );
    expect(filter.params).toEqual([SERIES_ROW.id, at.toISOString()]);
  });
});

describe("PostgresCheckInSeriesRepository#change", () => {
  it("stamps the replaced weeks when the series is changed, from the change on", async () => {
    // arrange
    const at = new Date("2026-10-20T09:00:00.000Z");
    const startsFrom = new Date("2026-10-21T00:00:00.000Z");
    const database = createDatabaseRecordingUpdates([[]]);
    const postgresCheckInSeriesRepository = seriesOver(database.client);

    // act
    const result = await postgresCheckInSeriesRepository.change({
      series: CheckInSeries.reconstitute({
        ...SERIES_ROW,
        weekday: "friday",
        changedAt: at,
      }),
      expected: { weekday: "wednesday", hour: 18, changedAt: null },
      startsFrom,
      at,
    });

    // assert
    expect(result).toEqual({
      status: "changed",
      cancelledIds: [],
      freedReservationIds: [],
    });
    const stamp = database.stampsOfWithdrawnWeeks();
    expect(stamp).toHaveLength(1);
    expect(stamp[0]?.values).toEqual({ withdrawnWithSeriesAt: at });
    expect(dialect.sqlToQuery(stamp[0]?.condition as SQL).params).toEqual([
      SERIES_ROW.id,
      startsFrom.toISOString(),
    ]);
  });
});

function seriesOver(database: DatabaseClient) {
  return new PostgresCheckInSeriesRepository(database);
}

function createDatabaseReturning(rows: readonly unknown[]): DatabaseClient {
  const chain = {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: (onFulfilled: (value: readonly unknown[]) => unknown) =>
      Promise.resolve(rows).then(onFulfilled),
  };

  return {
    select: vi.fn().mockReturnValue(chain),
  } as unknown as DatabaseClient;
}

function createDatabaseFailingTransactions(failure: Error): DatabaseClient {
  return {
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn().mockRejectedValue(failure),
  } as unknown as DatabaseClient;
}

type RecordedUpdate = {
  table: unknown;
  values: Record<string, unknown>;
  condition: SQL | undefined;
};

function createDatabaseRecordingUpdates(selections: readonly unknown[][]) {
  const updates: RecordedUpdate[] = [];
  const select = vi.fn();

  for (const rows of selections) {
    select.mockReturnValueOnce(createLockingQueryChain(rows));
  }

  const update = vi.fn((table: unknown) => {
    const recorded: RecordedUpdate = {
      table,
      values: {},
      condition: undefined,
    };
    updates.push(recorded);
    const chain = {
      set: (values: Record<string, unknown>) => {
        recorded.values = values;

        return chain;
      },
      where: (condition: SQL) => {
        recorded.condition = condition;

        return chain;
      },
      returning: () => Promise.resolve([{ id: SERIES_ROW.id }]),
      then: (onFulfilled: (value: readonly unknown[]) => unknown) =>
        Promise.resolve([]).then(onFulfilled),
    };

    return chain;
  });

  return {
    client: {
      execute: vi.fn().mockResolvedValue(undefined),
      select,
      update,
    } as unknown as DatabaseClient,
    stampsOfWithdrawnWeeks: () =>
      updates.filter(
        ({ table, values }) =>
          table === checkInsTable && "withdrawnWithSeriesAt" in values,
      ),
  };
}

function createLockingQueryChain(rows: readonly unknown[]) {
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: () => chain,
    for: () => chain,
    then: (onFulfilled: (value: readonly unknown[]) => unknown) =>
      Promise.resolve(rows).then(onFulfilled),
  };

  return chain;
}
