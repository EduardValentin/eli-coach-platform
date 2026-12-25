import pg from "pg";

import { createE2eTableOwnerPool } from "./database";

type TableRows = { table: string; rows: string };

type SequenceState = {
  sequence: string;
  lastValue: string | null;
  startValue: string;
};

type ReferenceState = {
  tables: string[];
  rows: TableRows[];
  sequences: SequenceState[];
};

const LIST_APP_TABLES = `
  select tablename from pg_tables
  where schemaname = 'app' and tablename <> '__drizzle_migrations'
  order by tablename
`;

const LIST_APP_SEQUENCES = `
  select sequencename as "sequence", last_value::text as "lastValue",
    start_value::text as "startValue"
  from pg_sequences
  where schemaname = 'app'
`;

function appTable(name: string): string {
  return `app.${pg.escapeIdentifier(name)}`;
}

// Restores the template's own rows rather than re-running the seeds, so the
// seeded rows keep the timestamps and sequence positions build-e2e-template.sh wrote.
export class SuiteDatabase {
  private readonly pool: pg.Pool;
  private reference: Promise<ReferenceState> | undefined;

  constructor(
    databaseName: string,
    private readonly templateDatabaseName: string,
  ) {
    this.pool = createE2eTableOwnerPool(databaseName);
  }

  async reset(): Promise<void> {
    this.reference ??= this.readTemplate();
    const { tables, rows, sequences } = await this.reference;
    const client = await this.pool.connect();

    try {
      await client.query("begin");
      await client.query(
        `truncate table ${tables.map(appTable).join(", ")} restart identity cascade`,
      );

      for (const { table, rows: tableRows } of rows) {
        await client.query(
          `insert into ${appTable(table)} overriding system value
           select * from json_populate_recordset(null::${appTable(table)}, $1::json)`,
          [tableRows],
        );
      }

      for (const { sequence, lastValue, startValue } of sequences) {
        await client.query("select setval($1::regclass, $2::bigint, $3)", [
          appTable(sequence),
          lastValue ?? startValue,
          lastValue !== null,
        ]);
      }

      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async readTemplate(): Promise<ReferenceState> {
    const template = createE2eTableOwnerPool(this.templateDatabaseName);

    try {
      const { rows: listed } = await template.query<{ tablename: string }>(
        LIST_APP_TABLES,
      );
      const tables = listed.map(({ tablename }) => tablename);
      const rows: TableRows[] = [];

      for (const table of tables) {
        const { rows: found } = await template.query<{ rows: string | null }>(
          `select json_agg(t)::text as rows from ${appTable(table)} t`,
        );
        const tableRows = found[0]?.rows;

        if (tableRows) rows.push({ table, rows: tableRows });
      }

      const { rows: sequences } =
        await template.query<SequenceState>(LIST_APP_SEQUENCES);

      return { tables, rows, sequences };
    } finally {
      await template.end();
    }
  }
}
