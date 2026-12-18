import type { DatabaseClient } from "~/shared/database";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { PostgresCheckInsRepository } from "./postgres-check-ins-repository.server";

const PENDING_ROW = {
  id: "6f2b9c1e-4d3a-4e8b-9a7c-1d2e3f4a5b6c",
  seriesId: null,
  clientId: "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02",
  startsAt: new Date("2026-10-22T14:00:00.000Z"),
  clientTimeZone: "Europe/London",
  coachTimeZone: "Europe/Bucharest",
  kind: "ad_hoc",
  status: "pending",
  initiatedBy: "client",
  proposedBy: "client",
  note: "Can we talk about my knees?",
  requestedAt: new Date("2026-10-19T08:00:00.000Z"),
  answeredAt: null,
  earlierStartsAt: null,
  moves: 0,
  newTimeNote: null,
};

const CLASH_ROW = {
  ...PENDING_ROW,
  id: "5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d1c",
  seriesId: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
  startsAt: new Date("2026-10-15T14:00:00.000Z"),
  kind: "recurring",
  status: "clash",
  initiatedBy: "coach",
  proposedBy: "coach",
  note: null,
};

const dialect = new PgDialect();

const APPROVED_ROW = {
  ...PENDING_ROW,
  id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  startsAt: new Date("2026-10-23T14:00:00.000Z"),
  status: "approved",
  note: null,
  answeredAt: new Date("2026-10-19T09:00:00.000Z"),
};

describe("PostgresCheckInsRepository#find", () => {
  it("maps a stored row into the check-in the domain reads", async () => {
    // arrange
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseReturning([PENDING_ROW]),
    );

    // act
    const checkIn = await postgresCheckInsRepository.find(PENDING_ROW.id);

    // assert
    expect(checkIn?.toSnapshot()).toEqual({
      id: "6f2b9c1e-4d3a-4e8b-9a7c-1d2e3f4a5b6c",
      seriesId: null,
      clientId: "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02",
      startsAt: new Date("2026-10-22T14:00:00.000Z"),
      endsAt: new Date("2026-10-22T15:00:00.000Z"),
      joinEmphasisFrom: new Date("2026-10-22T13:50:00.000Z"),
      clientTimeZone: "Europe/London",
      coachTimeZone: "Europe/Bucharest",
      kind: "ad_hoc",
      recordedStatus: "pending",
      initiatedBy: "client",
      proposedBy: "client",
      note: "Can we talk about my knees?",
      requestedAt: new Date("2026-10-19T08:00:00.000Z"),
      answeredAt: null,
      earlierStartsAt: null,
      moves: 0,
      newTimeNote: null,
    });
  });

  it("maps a moved row's earlier time, move count and new-time note", async () => {
    // arrange
    const movedRow = {
      ...PENDING_ROW,
      proposedBy: "coach",
      earlierStartsAt: new Date("2026-10-21T14:00:00.000Z"),
      moves: 1,
      newTimeNote: "Does Thursday work instead?",
    };
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseReturning([movedRow]),
    );

    // act
    const checkIn = await postgresCheckInsRepository.find(PENDING_ROW.id);

    // assert
    expect(checkIn?.toSnapshot()).toMatchObject({
      proposedBy: "coach",
      earlierStartsAt: new Date("2026-10-21T14:00:00.000Z"),
      moves: 1,
      newTimeNote: "Does Thursday work instead?",
    });
  });

  it("maps a weekly row's series, kind and clash status", async () => {
    // arrange
    const weeklyRow = {
      ...APPROVED_ROW,
      seriesId: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
      kind: "recurring",
      status: "clash",
      initiatedBy: "coach",
      proposedBy: "coach",
    };
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseReturning([weeklyRow]),
    );

    // act
    const checkIn = await postgresCheckInsRepository.find(weeklyRow.id);

    // assert
    expect(checkIn?.toSnapshot()).toMatchObject({
      seriesId: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
      kind: "recurring",
      recordedStatus: "clash",
    });
  });

  it("finds no check-in for an identifier that matches no row", async () => {
    // arrange
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseReturning([]),
    );

    // act
    const checkIn = await postgresCheckInsRepository.find(PENDING_ROW.id);

    // assert
    expect(checkIn).toBeNull();
  });
});

describe("PostgresCheckInsRepository#listForClient", () => {
  it("maps every stored row of the client into the check-ins the domain reads", async () => {
    // arrange
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseReturning([PENDING_ROW, APPROVED_ROW]),
    );

    // act
    const listed = await postgresCheckInsRepository.listForClient(
      PENDING_ROW.clientId,
    );

    // assert
    expect(
      listed.map((checkIn) => {
        const { id, recordedStatus, note, answeredAt } = checkIn.toSnapshot();

        return { id, recordedStatus, note, answeredAt };
      }),
    ).toEqual([
      {
        id: PENDING_ROW.id,
        recordedStatus: "pending",
        note: "Can we talk about my knees?",
        answeredAt: null,
      },
      {
        id: APPROVED_ROW.id,
        recordedStatus: "approved",
        note: null,
        answeredAt: new Date("2026-10-19T09:00:00.000Z"),
      },
    ]);
  });
});

describe("PostgresCheckInsRepository#listAll", () => {
  it("lists nothing when no check-in is stored", async () => {
    // arrange
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseReturning([]),
    );

    // act
    const listed = await postgresCheckInsRepository.listAll();

    // assert
    expect(listed).toEqual([]);
  });

  it("maps every stored row into the check-ins the domain reads", async () => {
    // arrange
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseReturning([PENDING_ROW, APPROVED_ROW]),
    );

    // act
    const listed = await postgresCheckInsRepository.listAll();

    // assert
    expect(listed.map((checkIn) => checkIn.id)).toEqual([
      PENDING_ROW.id,
      APPROVED_ROW.id,
    ]);
  });
});

describe("PostgresCheckInsRepository#findNextWeekly", () => {
  const after = new Date("2026-10-19T08:00:00.000Z");

  it("finds her earliest weekly check-in after an instant, whatever its status", async () => {
    // arrange
    const database = createDatabaseFiltering([CLASH_ROW]);
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      database.client,
    );

    // act
    const next = await postgresCheckInsRepository.findNextWeekly({
      clientId: CLASH_ROW.clientId,
      after,
    });

    // assert
    expect(next?.toSnapshot()).toMatchObject({
      id: CLASH_ROW.id,
      kind: "recurring",
      recordedStatus: "clash",
    });
    const filter = dialect.sqlToQuery(database.filterOf());
    expect(filter.sql).toBe(
      `("app"."check_ins"."client_id" = $1 and "app"."check_ins"."kind" = $2 and "app"."check_ins"."starts_at" > $3 and "app"."check_ins"."withdrawn_with_series_at" is null)`,
    );
    expect(filter.params).toEqual([
      CLASH_ROW.clientId,
      "recurring",
      after.toISOString(),
    ]);
    expect(
      database
        .orderingsOf()
        .map((ordering) => dialect.sqlToQuery(ordering).sql),
    ).toEqual([`"app"."check_ins"."starts_at" asc`]);
    expect(database.limitOf()).toBe(1);
  });

  it("finds no weekly check-in when none is ahead", async () => {
    // arrange
    const postgresCheckInsRepository = new PostgresCheckInsRepository(
      createDatabaseFiltering([]).client,
    );

    // act
    const next = await postgresCheckInsRepository.findNextWeekly({
      clientId: CLASH_ROW.clientId,
      after,
    });

    // assert
    expect(next).toBeNull();
  });
});

function createDatabaseReturning(rows: readonly unknown[]): DatabaseClient {
  return {
    select: vi.fn().mockReturnValue(createQueryChain(rows)),
  } as unknown as DatabaseClient;
}

function createQueryChain(rows: readonly unknown[]) {
  const chain = {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: (onFulfilled: (value: readonly unknown[]) => unknown) =>
      Promise.resolve(rows).then(onFulfilled),
  };

  return chain;
}

function createDatabaseFiltering(rows: readonly unknown[]) {
  const where = vi.fn<(condition: SQL) => unknown>();
  const orderBy = vi.fn<(...orderings: SQL[]) => unknown>();
  const limit = vi.fn<(count: number) => unknown>();
  const chain = Object.assign(createQueryChain(rows), {
    where,
    orderBy,
    limit,
  });
  where.mockReturnValue(chain);
  orderBy.mockReturnValue(chain);
  limit.mockReturnValue(chain);

  return {
    client: {
      select: vi.fn().mockReturnValue(chain),
    } as unknown as DatabaseClient,
    filterOf: () => where.mock.calls[0][0],
    orderingsOf: () => orderBy.mock.calls[0],
    limitOf: () => limit.mock.calls[0][0],
  };
}
