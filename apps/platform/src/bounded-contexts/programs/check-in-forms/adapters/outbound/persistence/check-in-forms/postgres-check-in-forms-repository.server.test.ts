import type { DatabaseClient } from "~/shared/database";
import {
  CalendarDay,
  CheckInForm,
  CheckInFormAnswers,
  FormTurn,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { SQL } from "drizzle-orm";
import { PgDialect, type PgColumn } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { PostgresCheckInFormsRepository } from "./postgres-check-in-forms-repository.server";

const dialect = new PgDialect();

const CLIENT_ID = "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02";

const SENT_ROW = {
  id: "3a4b5c6d-7e8f-4a9b-8c0d-1e2f3a4b5c6d",
  sendId: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  weeklyCallId: "6f2b9c1e-4d3a-4e8b-9a7c-1d2e3f4a5b6c",
  planWeek: 2,
  sentAt: new Date("2026-12-11T09:30:00.000Z"),
};

const PAINFUL_ANSWERS = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: 3,
  wentWell: "Hit every squat.",
  wasHard: "Early mornings.",
  pain: true,
  painWhere: "Left knee",
  painWhen: "Going downstairs",
  nutritionEase: 2,
  nutritionComment: "Too much bread.",
  anythingElse: "Away next week.",
};

function painfulForm(): CheckInForm {
  const outcome = CheckInFormAnswers.from(PAINFUL_ANSWERS);
  if (outcome.status === "invalid") {
    throw new Error("expected valid answers");
  }

  return CheckInForm.sent({
    id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    clientId: CLIENT_ID,
    programId: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
    sendId: SENT_ROW.sendId,
    sentAt: new Date("2026-12-11T09:30:00.000Z"),
    turn: FormTurn.at({
      nextWeeklyCall: {
        id: SENT_ROW.weeklyCallId,
        startsAt: new Date("2026-12-14T08:00:00.000Z"),
      },
      dayOne: CalendarDay.of(2026, 12, 4),
      today: CalendarDay.of(2026, 12, 11),
    }),
    answers: outcome.answers,
  });
}

describe("PostgresCheckInFormsRepository#listSent", () => {
  it("lists what her sent forms counted for, and none of her answers", async () => {
    // arrange
    const database = createDatabaseSelecting([SENT_ROW]);
    const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
      database.client,
    );

    // act
    const sentForms = await postgresCheckInFormsRepository.listSent(CLIENT_ID);

    // assert
    expect(sentForms).toEqual([SENT_ROW]);
    expect(columnNamesOf(database.selectionOf())).toEqual([
      "id",
      "send_id",
      "weekly_call_id",
      "plan_week",
      "sent_at",
    ]);
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '"app"."check_in_forms"."client_id" = $1',
      params: [CLIENT_ID],
    });
  });
});

describe("PostgresCheckInFormsRepository#listSentLocked", () => {
  it("takes her send lock before listing under the lock", async () => {
    // arrange
    const database = createDatabaseSelecting([SENT_ROW]);
    const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
      database.client,
    );

    // act
    const sentForms =
      await postgresCheckInFormsRepository.listSentLocked(CLIENT_ID);

    // assert
    expect(sentForms).toEqual([SENT_ROW]);
    expect(dialect.sqlToQuery(database.executedOf())).toMatchObject({
      sql: "select pg_advisory_xact_lock(hashtext($1))",
      params: [`check-in-form-send:${CLIENT_ID}`],
    });
    expect(database.execute.mock.invocationCallOrder[0]).toBeLessThan(
      database.select.mock.invocationCallOrder[0],
    );
    expect(columnNamesOf(database.selectionOf())).toEqual([
      "id",
      "send_id",
      "weekly_call_id",
      "plan_week",
      "sent_at",
    ]);
    expect(dialect.sqlToQuery(database.filterOf()).params).toEqual([CLIENT_ID]);
  });
});

describe("PostgresCheckInFormsRepository#listSentMomentsOf", () => {
  it("lists each of her forms by id and sent moment, newest first, with no answer and no limit", async () => {
    // arrange
    const rows = [
      {
        id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
        sentAt: new Date("2026-12-19T16:42:00.000Z"),
      },
      {
        id: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
        sentAt: new Date("2026-12-11T05:15:00.000Z"),
      },
    ];
    const database = createDatabaseSelecting(rows);
    const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
      database.client,
    );

    // act
    const moments =
      await postgresCheckInFormsRepository.listSentMomentsOf(CLIENT_ID);

    // assert
    expect(moments).toEqual(rows);
    expect(columnNamesOf(database.selectionOf())).toEqual(["id", "sent_at"]);
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '"app"."check_in_forms"."client_id" = $1',
      params: [CLIENT_ID],
    });
    expect(
      database.orderingOf().map((order) => dialect.sqlToQuery(order).sql),
    ).toEqual([
      '"app"."check_in_forms"."sent_at" desc',
      '"app"."check_in_forms"."id" desc',
    ]);
    expect(database.limit).not.toHaveBeenCalled();
  });
});

describe("PostgresCheckInFormsRepository#listSentForCoach", () => {
  it("lists each of her forms with its opening and its pain, newest first, and no other answer", async () => {
    // arrange
    const rows = [
      {
        id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
        sentAt: new Date("2026-12-19T16:42:00.000Z"),
        coachOpenedAt: null,
        pain: true,
      },
      {
        id: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
        sentAt: new Date("2026-12-11T05:15:00.000Z"),
        coachOpenedAt: null,
        pain: false,
      },
    ];
    const database = createDatabaseSelecting(rows);
    const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
      database.client,
    );

    // act
    const forms =
      await postgresCheckInFormsRepository.listSentForCoach(CLIENT_ID);

    // assert
    expect(forms).toEqual(rows);
    expect(Object.keys(database.selectionOf())).toEqual([
      "id",
      "sentAt",
      "coachOpenedAt",
      "pain",
    ]);
    expect(columnNamesOf(database.selectionOf())).toEqual([
      "id",
      "sent_at",
      "coach_opened_at",
      "pain",
    ]);
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '"app"."check_in_forms"."client_id" = $1',
      params: [CLIENT_ID],
    });
    expect(
      database.orderingOf().map((order) => dialect.sqlToQuery(order).sql),
    ).toEqual([
      '"app"."check_in_forms"."sent_at" desc',
      '"app"."check_in_forms"."id" desc',
    ]);
    expect(database.limit).not.toHaveBeenCalled();
  });
});

describe("PostgresCheckInFormsRepository#recordCoachOpening", () => {
  it("sets the opening of that form only while it has none, so a later one leaves the first", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
      database.client,
    );
    const at = new Date("2026-12-20T07:00:00.000Z");

    // act
    await postgresCheckInFormsRepository.recordCoachOpening({
      formId: SENT_ROW.id,
      at,
    });

    // assert
    expect(database.changesOf()).toEqual({ coachOpenedAt: at });
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '("app"."check_in_forms"."id" = $1 and "app"."check_in_forms"."coach_opened_at" is null)',
      params: [SENT_ROW.id],
    });
  });
});

describe("PostgresCheckInFormsRepository#findById", () => {
  it("finds a form the coach opened by id with only her answers, and nothing for an id it does not hold", async () => {
    // arrange
    const formRow = {
      id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      clientId: CLIENT_ID,
      programId: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
      sendId: SENT_ROW.sendId,
      sentAt: new Date("2026-12-19T16:42:00.000Z"),
      planWeek: SENT_ROW.planWeek,
      weeklyCallId: SENT_ROW.weeklyCallId,
      coachOpenedAt: new Date("2026-12-20T07:00:00.000Z"),
      ...PAINFUL_ANSWERS,
    };
    const holding = createDatabaseSelecting([formRow]);
    const empty = createDatabaseSelecting([]);

    // act
    const found = await new PostgresCheckInFormsRepository(
      holding.client,
    ).findById(formRow.id);
    const missing = await new PostgresCheckInFormsRepository(
      empty.client,
    ).findById(formRow.id);

    // assert
    expect(found?.toSnapshot()).toEqual({
      id: formRow.id,
      clientId: CLIENT_ID,
      programId: formRow.programId,
      sendId: SENT_ROW.sendId,
      sentAt: formRow.sentAt,
      planWeek: SENT_ROW.planWeek,
      weeklyCallId: SENT_ROW.weeklyCallId,
      answers: PAINFUL_ANSWERS,
    });
    expect(dialect.sqlToQuery(holding.filterOf())).toMatchObject({
      sql: '"app"."check_in_forms"."id" = $1',
      params: [formRow.id],
    });
    expect(missing).toBeNull();
  });
});

describe("PostgresCheckInFormsRepository#add", () => {
  it("inserts the form with its twelve answers, its program, its moment and what it counts for", async () => {
    // arrange
    const database = createDatabaseInserting(() => Promise.resolve());
    const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
      database.client,
    );

    // act
    await postgresCheckInFormsRepository.add(painfulForm());

    // assert
    expect(database.insertedRow()).toEqual({
      id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      clientId: CLIENT_ID,
      programId: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
      sendId: SENT_ROW.sendId,
      sentAt: new Date("2026-12-11T09:30:00.000Z"),
      planWeek: 2,
      weeklyCallId: SENT_ROW.weeklyCallId,
      ...PAINFUL_ANSWERS,
    });
  });

  it("throws without her answers when the insert fails", async () => {
    // arrange
    const driverError = Object.assign(
      new Error("duplicate key value violates unique constraint"),
      { code: "23505", detail: "Key (pain_where)=(Left knee) exists." },
    );
    const failedQuery = new Error(
      'Failed query: insert into "app"."check_in_forms" ... params: 4,3,5,3,Hit every squat.,Early mornings.,true,Left knee,Going downstairs,2,Too much bread.,Away next week.',
      { cause: driverError },
    );
    const database = createDatabaseInserting(() => Promise.reject(failedQuery));
    const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
      database.client,
    );

    // act
    const thrown: unknown = await postgresCheckInFormsRepository
      .add(painfulForm())
      .then(
        () => null,
        (error: unknown) => error,
      );

    // assert
    expect(thrown).toBeInstanceOf(Error);
    const error = thrown as Error;
    expect(error.message).not.toContain("Left knee");
    expect(error.message).not.toContain("Failed query");
    expect(error.cause).toBeUndefined();
    const printed = [String(error), JSON.stringify(error), error.stack ?? ""];
    for (const answer of Object.values(PAINFUL_ANSWERS)) {
      if (typeof answer === "string") {
        expect(printed.join("\n")).not.toContain(answer);
      }
    }
  });
});

function columnNamesOf(selection: Record<string, PgColumn>): string[] {
  return Object.values(selection).map((column) => column.name);
}

function createDatabaseSelecting(rows: readonly unknown[]) {
  const where = vi.fn<(condition: SQL) => unknown>();
  const orderBy = vi.fn<(...orderings: SQL[]) => unknown>();
  const limit = vi.fn<(count: number) => unknown>();
  const chain = {
    from: () => chain,
    where,
    orderBy,
    limit,
    then: (onFulfilled: (value: readonly unknown[]) => unknown) =>
      Promise.resolve(rows).then(onFulfilled),
  };
  where.mockReturnValue(chain);
  orderBy.mockReturnValue(chain);
  limit.mockReturnValue(chain);
  const select = vi
    .fn<(selection: Record<string, PgColumn>) => unknown>()
    .mockReturnValue(chain);
  const execute = vi.fn<(query: SQL) => Promise<unknown>>();
  execute.mockResolvedValue({ rows: [] });

  return {
    client: { select, execute } as unknown as DatabaseClient,
    select,
    execute,
    selectionOf: () => select.mock.calls[0][0],
    filterOf: () => where.mock.calls[0][0],
    orderingOf: () => orderBy.mock.calls[0],
    limit,
    executedOf: () => execute.mock.calls[0][0],
  };
}

function createDatabaseUpdating() {
  const where = vi.fn<(condition: SQL) => Promise<void>>();
  where.mockResolvedValue();
  const set = vi
    .fn<(changes: Record<string, unknown>) => unknown>()
    .mockReturnValue({ where });
  const update = vi.fn().mockReturnValue({ set });

  return {
    client: { update } as unknown as DatabaseClient,
    changesOf: () => set.mock.calls[0][0],
    filterOf: () => where.mock.calls[0][0],
  };
}

function createDatabaseInserting(outcome: () => Promise<void>) {
  const values = vi
    .fn<(row: Record<string, unknown>) => Promise<void>>()
    .mockImplementation(outcome);
  const insert = vi.fn().mockReturnValue({ values });

  return {
    client: { insert } as unknown as DatabaseClient,
    insertedRow: () => values.mock.calls[0][0],
  };
}
