import type { DatabaseClient } from "~/shared/database";
import { CheckInFormAttachment } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { PostgresCheckInFormAttachmentsRepository } from "./postgres-check-in-form-attachments-repository.server";

const dialect = new PgDialect();

const CLIENT_ID = "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02";
const FORM_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const UNSENT_ROW = {
  id: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e",
  clientId: CLIENT_ID,
  sendId: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  formId: null,
  position: null,
  kind: "pdf" as const,
  fileName: "log.pdf",
  sizeBytes: 2048,
  storedAt: new Date("2026-12-11T09:30:00.000Z"),
  storageKey: "private/abc",
  keyId: "key-1",
};

const UNFINISHED_FORM_CHANGED_AT = new Date("2026-12-12T08:00:00.000Z");
const READ_ROW = {
  ...UNSENT_ROW,
  unfinishedFormChangedAt: UNFINISHED_FORM_CHANGED_AT,
};

function unsentAttachment(): CheckInFormAttachment {
  return CheckInFormAttachment.added({
    id: UNSENT_ROW.id,
    clientId: UNSENT_ROW.clientId,
    sendId: UNSENT_ROW.sendId,
    kind: UNSENT_ROW.kind,
    fileName: UNSENT_ROW.fileName,
    sizeBytes: UNSENT_ROW.sizeBytes,
    storedAt: UNSENT_ROW.storedAt,
    reference: { storageKey: UNSENT_ROW.storageKey, keyId: UNSENT_ROW.keyId },
  });
}

describe("PostgresCheckInFormAttachmentsRepository#add", () => {
  it("inserts the eleven columns with no form and no place yet, and not the unfinished form's change", async () => {
    // arrange
    const database = createDatabase();
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    await repository.add(unsentAttachment());

    // assert
    expect(database.insertedRow()).toEqual(UNSENT_ROW);
  });
});

describe("PostgresCheckInFormAttachmentsRepository#findById", () => {
  it("selects by id and restores the attachment with its stored reference and its unfinished form's last change", async () => {
    // arrange
    const database = createDatabase({ rows: [READ_ROW] });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const attachment = await repository.findById(UNSENT_ROW.id);

    // assert
    expect(attachment?.toSnapshot()).toEqual({
      id: UNSENT_ROW.id,
      clientId: CLIENT_ID,
      sendId: UNSENT_ROW.sendId,
      formId: null,
      position: null,
      kind: "pdf",
      fileName: "log.pdf",
      sizeBytes: 2048,
      storedAt: UNSENT_ROW.storedAt,
      reference: { storageKey: "private/abc", keyId: "key-1" },
      unfinishedFormChangedAt: UNFINISHED_FORM_CHANGED_AT,
    });
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '"app"."check_in_form_attachments"."id" = $1',
      params: [UNSENT_ROW.id],
    });
  });

  it("joins the unfinished form of the same client and send identity", async () => {
    // arrange
    const database = createDatabase({
      rows: [{ ...UNSENT_ROW, unfinishedFormChangedAt: null }],
    });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const attachment = await repository.findById(UNSENT_ROW.id);

    // assert
    expect(attachment?.toSnapshot().unfinishedFormChangedAt).toBeNull();
    expect(dialect.sqlToQuery(database.joinOf()).sql).toBe(
      '("app"."unfinished_check_in_forms"."client_id" = "app"."check_in_form_attachments"."client_id" and "app"."unfinished_check_in_forms"."send_id" = "app"."check_in_form_attachments"."send_id")',
    );
  });

  it("answers null when no attachment has that id", async () => {
    // arrange
    const database = createDatabase({ rows: [] });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const attachment = await repository.findById(UNSENT_ROW.id);

    // assert
    expect(attachment).toBeNull();
  });
});

describe("PostgresCheckInFormAttachmentsRepository#listUnsentOf", () => {
  it("lists her unsent attachments, oldest first", async () => {
    // arrange
    const database = createDatabase({ rows: [READ_ROW] });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const attachments = await repository.listUnsentOf(CLIENT_ID);

    // assert
    expect(attachments.map((attachment) => attachment.toSnapshot().id)).toEqual(
      [UNSENT_ROW.id],
    );
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '("app"."check_in_form_attachments"."client_id" = $1 and "app"."check_in_form_attachments"."form_id" is null)',
      params: [CLIENT_ID],
    });
    expect(
      database.orderingOf().map((order) => dialect.sqlToQuery(order).sql),
    ).toEqual([
      '"app"."check_in_form_attachments"."stored_at" asc',
      '"app"."check_in_form_attachments"."id" asc',
    ]);
  });
});

describe("PostgresCheckInFormAttachmentsRepository#listOfForm", () => {
  it("lists the files of a form in the order she sent them", async () => {
    // arrange
    const rows = [
      {
        ...READ_ROW,
        id: "6c7d8e9f-0a1b-4c2d-9e3f-4a5b6c7d8e9f",
        formId: FORM_ID,
        position: 0,
        kind: "image" as const,
        fileName: "page-1.jpg",
      },
      { ...READ_ROW, formId: FORM_ID, position: 1 },
    ];
    const database = createDatabase({ rows });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const attachments = await repository.listOfForm(FORM_ID);

    // assert
    expect(attachments).toHaveLength(2);
    expect(attachments.map((attachment) => attachment.asAdded())).toEqual([
      {
        id: rows[0].id,
        kind: "image",
        name: "page-1.jpg",
        sizeBytes: UNSENT_ROW.sizeBytes,
      },
      {
        id: UNSENT_ROW.id,
        kind: "pdf",
        name: "log.pdf",
        sizeBytes: UNSENT_ROW.sizeBytes,
      },
    ]);
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '"app"."check_in_form_attachments"."form_id" = $1',
      params: [FORM_ID],
    });
    expect(
      database.orderingOf().map((order) => dialect.sqlToQuery(order).sql),
    ).toEqual(['"app"."check_in_form_attachments"."position" asc']);
  });
});

describe("PostgresCheckInFormAttachmentsRepository#listUnsentStoredUntil", () => {
  it("lists every client's unsent attachments stored at or before the moment", async () => {
    // arrange
    const moment = new Date("2026-12-12T09:30:00.000Z");
    const database = createDatabase({ rows: [READ_ROW] });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const attachments = await repository.listUnsentStoredUntil(moment);

    // assert
    expect(attachments).toHaveLength(1);
    expect(dialect.sqlToQuery(database.filterOf())).toMatchObject({
      sql: '("app"."check_in_form_attachments"."form_id" is null and "app"."check_in_form_attachments"."stored_at" <= $1)',
      params: [moment.toISOString()],
    });
  });
});

describe("PostgresCheckInFormAttachmentsRepository#tie", () => {
  it("ties each listed attachment to the form at its index and answers how many it tied", async () => {
    // arrange
    const ids = ["id-a", "id-b", "id-c"];
    const database = createDatabase({ rows: [{ id: "tied" }] });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const tied = await repository.tie({ formId: FORM_ID, attachmentIds: ids });

    // assert
    expect(tied).toBe(3);
    expect(database.updates()).toEqual([
      { set: { formId: FORM_ID, position: 0 } },
      { set: { formId: FORM_ID, position: 1 } },
      { set: { formId: FORM_ID, position: 2 } },
    ]);
    expect(
      database
        .updateFilters()
        .map((filter) => dialect.sqlToQuery(filter).params),
    ).toEqual([["id-a"], ["id-b"], ["id-c"]]);
    expect(dialect.sqlToQuery(database.updateFilters()[0]).sql).toBe(
      '("app"."check_in_form_attachments"."id" = $1 and "app"."check_in_form_attachments"."form_id" is null)',
    );
  });

  it("reports one fewer when a listed attachment is no longer unsent", async () => {
    // arrange
    const database = createDatabase({
      updateRowsPerCall: [[{ id: "a" }], [], [{ id: "c" }]],
    });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const tied = await repository.tie({
      formId: FORM_ID,
      attachmentIds: ["id-a", "id-b", "id-c"],
    });

    // assert
    expect(tied).toBe(2);
  });
});

describe("PostgresCheckInFormAttachmentsRepository#removeUnsent", () => {
  it("answers removed when the unsent attachment was deleted", async () => {
    // arrange
    const database = createDatabase({ rows: [{ id: UNSENT_ROW.id }] });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const outcome = await repository.removeUnsent(UNSENT_ROW.id);

    // assert
    expect(outcome).toBe("removed");
    expect(dialect.sqlToQuery(database.deleteFilterOf())).toMatchObject({
      sql: '("app"."check_in_form_attachments"."id" = $1 and "app"."check_in_form_attachments"."form_id" is null)',
      params: [UNSENT_ROW.id],
    });
  });

  it("answers missing when no unsent attachment matched", async () => {
    // arrange
    const database = createDatabase({ rows: [] });
    const repository = new PostgresCheckInFormAttachmentsRepository(
      database.client,
    );

    // act
    const outcome = await repository.removeUnsent(UNSENT_ROW.id);

    // assert
    expect(outcome).toBe("missing");
  });
});

describe("PostgresCheckInFormAttachmentsRepository writes that fail", () => {
  const PRIVATE_NAME = "maria-private-log-7f3a.pdf";
  const failure = () =>
    Object.assign(
      new Error(
        `Failed query: insert into "app"."check_in_form_attachments"\nparams: ${PRIVATE_NAME}`,
      ),
      { cause: { detail: `Failing row contains (${PRIVATE_NAME}).` } },
    );
  const writes: [
    string,
    (repository: PostgresCheckInFormAttachmentsRepository) => Promise<unknown>,
  ][] = [
    ["add", (repository) => repository.add(unsentAttachment())],
    [
      "tie",
      (repository) =>
        repository.tie({ formId: FORM_ID, attachmentIds: [UNSENT_ROW.id] }),
    ],
    ["removeUnsent", (repository) => repository.removeUnsent(UNSENT_ROW.id)],
  ];

  it.each(writes)(
    "%s throws a fixed error that carries neither the file name nor the original error",
    async (_write, write) => {
      // arrange
      const database = createDatabase({ failure: failure() });
      const repository = new PostgresCheckInFormAttachmentsRepository(
        database.client,
      );

      // act
      const thrown = await write(repository).then(
        () => null,
        (error: unknown) => error,
      );

      // assert
      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).cause).toBeUndefined();
      expect(
        [(thrown as Error).message, (thrown as Error).stack].join("\n"),
      ).not.toContain(PRIVATE_NAME);
    },
  );
});

function createDatabase(
  options: {
    rows?: readonly unknown[];
    updateRowsPerCall?: readonly (readonly unknown[])[];
    failure?: Error;
  } = {},
) {
  const rows = options.rows ?? [];
  const answer = (value: readonly unknown[]) =>
    options.failure ? Promise.reject(options.failure) : Promise.resolve(value);
  const where = vi.fn<(condition: SQL) => unknown>();
  const orderBy = vi.fn<(...orders: SQL[]) => unknown>();
  const leftJoin = vi.fn<(table: unknown, condition: SQL) => unknown>();
  const settled = (value: readonly unknown[]) => ({
    then: (onFulfilled: (rows: readonly unknown[]) => unknown) =>
      Promise.resolve(value).then(onFulfilled),
  });
  const selectChain = {
    from: () => selectChain,
    leftJoin,
    where,
    orderBy,
    ...settled(rows),
  };
  where.mockReturnValue(selectChain);
  orderBy.mockReturnValue(selectChain);
  leftJoin.mockReturnValue(selectChain);
  const select = vi.fn().mockReturnValue(selectChain);

  const values = vi.fn<(row: Record<string, unknown>) => Promise<void>>();
  values.mockImplementation(() => answer([]).then(() => undefined));
  const insert = vi.fn().mockReturnValue({ values });

  const updateSets: Record<string, unknown>[] = [];
  const updateWheres: SQL[] = [];
  let updateCalls = 0;
  const update = vi.fn().mockImplementation(() => ({
    set: (set: Record<string, unknown>) => {
      updateSets.push(set);
      return {
        where: (condition: SQL) => {
          updateWheres.push(condition);
          const result = options.updateRowsPerCall?.[updateCalls] ?? rows;
          updateCalls += 1;
          return { returning: () => answer(result) };
        },
      };
    },
  }));

  const deleteWhere = vi.fn<(condition: SQL) => unknown>();
  deleteWhere.mockReturnValue({ returning: () => answer(rows) });
  const deleteFrom = vi.fn().mockReturnValue({ where: deleteWhere });

  return {
    client: {
      select,
      insert,
      update,
      delete: deleteFrom,
    } as unknown as DatabaseClient,
    insertedRow: () => values.mock.calls[0][0],
    filterOf: () => where.mock.calls[0][0],
    joinOf: () => leftJoin.mock.calls[0][1],
    orderingOf: () => orderBy.mock.calls[0],
    updates: () => updateSets.map((set) => ({ set })),
    updateFilters: () => updateWheres,
    deleteFilterOf: () => deleteWhere.mock.calls[0][0],
  };
}
