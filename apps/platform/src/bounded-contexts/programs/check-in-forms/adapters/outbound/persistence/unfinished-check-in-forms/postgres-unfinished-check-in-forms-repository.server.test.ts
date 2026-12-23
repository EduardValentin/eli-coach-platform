import type { DatabaseClient } from "~/shared/database";
import {
  EMPTY_CHECK_IN_FORM_DRAFT,
  UnfinishedCheckInForm,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { SQL } from "drizzle-orm";
import { PgDialect, type PgColumn } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { PostgresUnfinishedCheckInFormsRepository } from "./postgres-unfinished-check-in-forms-repository.server";

const dialect = new PgDialect();

const CLIENT_ID = "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02";
const SEND_ID = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const CHANGED_AT = new Date("2026-12-11T09:30:00.000Z");

const PAINFUL_ANSWERS = {
  ...EMPTY_CHECK_IN_FORM_DRAFT,
  overallFeeling: 4,
  wentWell: "Hit every squat.",
  wasHard: "Early mornings.",
  pain: true,
  painWhere: "Left knee",
  painWhen: "Going downstairs",
};

const ROW = {
  clientId: CLIENT_ID,
  sendId: SEND_ID,
  answers: PAINFUL_ANSWERS,
  changedAt: CHANGED_AT,
};

describe("PostgresUnfinishedCheckInFormsRepository#findOf", () => {
  it("finds her unfinished form by her client id, and nothing when she has none", async () => {
    // arrange
    const holding = createDatabaseSelecting([ROW]);
    const empty = createDatabaseSelecting([]);

    // act
    const found = await new PostgresUnfinishedCheckInFormsRepository(
      holding.client,
    ).findOf(CLIENT_ID);
    const missing = await new PostgresUnfinishedCheckInFormsRepository(
      empty.client,
    ).findOf(CLIENT_ID);

    // assert
    expect(found?.toSnapshot()).toEqual(ROW);
    expect(dialect.sqlToQuery(holding.filterOf())).toMatchObject({
      sql: '"app"."unfinished_check_in_forms"."client_id" = $1',
      params: [CLIENT_ID],
    });
    expect(missing).toBeNull();
  });
});

describe("PostgresUnfinishedCheckInFormsRepository#keep", () => {
  it("replaces her unfinished form whole with one upsert on her client id", async () => {
    // arrange
    const database = createDatabaseUpserting(() => Promise.resolve());
    const postgresUnfinishedCheckInFormsRepository =
      new PostgresUnfinishedCheckInFormsRepository(database.client);

    // act
    await postgresUnfinishedCheckInFormsRepository.keep(
      UnfinishedCheckInForm.kept(ROW),
    );

    // assert
    expect(database.insert).toHaveBeenCalledTimes(1);
    expect(database.insertedRow()).toEqual(ROW);
    expect(database.conflictOf().target.name).toBe("client_id");
    expect(database.conflictOf().set).toEqual({
      sendId: SEND_ID,
      answers: PAINFUL_ANSWERS,
      changedAt: CHANGED_AT,
    });
  });

  it("rejects with a fixed message that holds none of her answers when the write fails", async () => {
    // arrange
    const failedQuery = new Error(
      'Failed query: insert into "app"."unfinished_check_in_forms" ... params: {"wentWell":"Hit every squat.","wasHard":"Early mornings.","painWhere":"Left knee","painWhen":"Going downstairs"}',
      { cause: new Error("unsupported Unicode escape sequence") },
    );
    const database = createDatabaseUpserting(() => Promise.reject(failedQuery));
    const postgresUnfinishedCheckInFormsRepository =
      new PostgresUnfinishedCheckInFormsRepository(database.client);

    // act
    const thrown: unknown = await postgresUnfinishedCheckInFormsRepository
      .keep(UnfinishedCheckInForm.kept(ROW))
      .then(
        () => null,
        (error: unknown) => error,
      );

    // assert
    expect(thrown).toBeInstanceOf(Error);
    const error = thrown as Error;
    expect(error.message).toBe(
      "The unfinished check-in form could not be stored.",
    );
    expect(error.cause).toBeUndefined();
    const printed = [String(error), JSON.stringify(error), error.stack ?? ""];
    for (const answer of Object.values(PAINFUL_ANSWERS)) {
      if (typeof answer === "string" && answer !== "") {
        expect(printed.join("\n")).not.toContain(answer);
      }
    }
  });
});

describe("PostgresUnfinishedCheckInFormsRepository#noteChange", () => {
  it("starts an empty unfinished form when she has none, and otherwise restarts the 30 days under the send identity", async () => {
    // arrange
    const database = createDatabaseUpserting(() => Promise.resolve());
    const postgresUnfinishedCheckInFormsRepository =
      new PostgresUnfinishedCheckInFormsRepository(database.client);

    // act
    await postgresUnfinishedCheckInFormsRepository.noteChange({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      at: CHANGED_AT,
    });

    // assert
    expect(database.insert).toHaveBeenCalledTimes(1);
    expect(database.insertedRow()).toEqual({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      answers: EMPTY_CHECK_IN_FORM_DRAFT,
      changedAt: CHANGED_AT,
    });
    expect(database.conflictOf().target.name).toBe("client_id");
    expect(database.conflictOf().set).toEqual({
      sendId: SEND_ID,
      changedAt: CHANGED_AT,
    });
  });

  it("rejects with the fixed message when the write fails", async () => {
    // arrange
    const database = createDatabaseUpserting(() =>
      Promise.reject(new Error(`Failed query: ... params: ${CLIENT_ID}`)),
    );
    const postgresUnfinishedCheckInFormsRepository =
      new PostgresUnfinishedCheckInFormsRepository(database.client);

    // act
    const noting = postgresUnfinishedCheckInFormsRepository.noteChange({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      at: CHANGED_AT,
    });

    // assert
    await expect(noting).rejects.toThrow(
      new Error("The unfinished check-in form could not be stored."),
    );
  });
});

describe("PostgresUnfinishedCheckInFormsRepository#removeOf", () => {
  it("deletes the unfinished form of her client id", async () => {
    // arrange
    const database = createDatabaseDeleting();
    const postgresUnfinishedCheckInFormsRepository =
      new PostgresUnfinishedCheckInFormsRepository(database.client);

    // act
    await postgresUnfinishedCheckInFormsRepository.removeOf(CLIENT_ID);

    // assert
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '"app"."unfinished_check_in_forms"."client_id" = $1',
      params: [CLIENT_ID],
    });
  });
});

describe("PostgresUnfinishedCheckInFormsRepository#removeChangedUntil", () => {
  it("deletes every unfinished form last changed at or before the moment", async () => {
    // arrange
    const database = createDatabaseDeleting();
    const postgresUnfinishedCheckInFormsRepository =
      new PostgresUnfinishedCheckInFormsRepository(database.client);

    // act
    await postgresUnfinishedCheckInFormsRepository.removeChangedUntil(
      CHANGED_AT,
    );

    // assert
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '"app"."unfinished_check_in_forms"."changed_at" <= $1',
      params: [CHANGED_AT.toISOString()],
    });
  });
});

function createDatabaseSelecting(rows: readonly unknown[]) {
  const where = vi
    .fn<(condition: SQL) => Promise<readonly unknown[]>>()
    .mockResolvedValue(rows);
  const select = vi.fn().mockReturnValue({ from: () => ({ where }) });

  return {
    client: { select } as unknown as DatabaseClient,
    filterOf: () => where.mock.calls[0][0],
  };
}

function createDatabaseUpserting(outcome: () => Promise<void>) {
  const onConflictDoUpdate = vi
    .fn<
      (config: {
        target: PgColumn;
        set: Record<string, unknown>;
      }) => Promise<void>
    >()
    .mockImplementation(outcome);
  const values = vi
    .fn<(row: Record<string, unknown>) => unknown>()
    .mockReturnValue({ onConflictDoUpdate });
  const insert = vi.fn().mockReturnValue({ values });

  return {
    client: { insert } as unknown as DatabaseClient,
    insert,
    insertedRow: () => values.mock.calls[0][0],
    conflictOf: () => onConflictDoUpdate.mock.calls[0][0],
  };
}

function createDatabaseDeleting() {
  const where = vi.fn<(condition: SQL) => Promise<void>>().mockResolvedValue();
  const remove = vi.fn().mockReturnValue({ where });

  return {
    client: { delete: remove } as unknown as DatabaseClient,
    filterOf: () => where.mock.calls[0][0],
  };
}
