import { setTimeout as delay } from "node:timers/promises";

import pg from "pg";

import {
  selectLeftoverDatabases,
  type ListedDatabase,
} from "./leftover-databases";

export type TemplateRequest = {
  name: string;
  buildingName: string;
  build(buildingName: string): Promise<void>;
};

type AdvisoryLock = { key: string; mode: "shared" | "exclusive" };

const LOCK_FUNCTIONS = {
  shared: {
    take: "pg_advisory_lock_shared",
    release: "pg_advisory_unlock_shared",
  },
  exclusive: { take: "pg_advisory_lock", release: "pg_advisory_unlock" },
};

// A database counts as abandoned until it is stamped, so runs hold the shared
// lock until theirs is, and a sweep for leftovers holds the exclusive one.
const STAMPING: AdvisoryLock = { key: "e2e-database-stamps", mode: "shared" };
const SWEEPING: AdvisoryLock = { ...STAMPING, mode: "exclusive" };

const DATABASE_IN_USE = "55006";
const COPY_WAIT_MS = 30_000;
const COPY_RETRY_DELAY_MS = 500;

const LIST_DATABASES = `
  select datname as "name", shobj_description(oid, 'pg_database') as "comment"
  from pg_database
  where not datistemplate
  order by datname
`;

function stampFrom(comment: string | null): Date | undefined {
  const stampedAt = new Date(comment ?? "");

  return Number.isNaN(stampedAt.getTime()) ? undefined : stampedAt;
}

function isDatabaseInUse(error: unknown): boolean {
  return error instanceof pg.DatabaseError && error.code === DATABASE_IN_USE;
}

export class DatabaseServer {
  constructor(private readonly pool: pg.Pool) {}

  async checkConnection(): Promise<void> {
    await this.pool.query("select 1");
  }

  async ensureTemplate(template: TemplateRequest): Promise<"built" | "reused"> {
    if (await this.reuse(template.name)) {
      return "reused";
    }

    return this.whileHolding(
      { key: template.name, mode: "exclusive" },
      async () => {
        // Another run may have built it while this one waited for the lock.
        if (await this.reuse(template.name)) {
          return "reused";
        }

        await this.buildTemplate(template);

        return "built";
      },
    );
  }

  async copyTemplate(
    templateName: string,
    copies: readonly string[],
  ): Promise<void> {
    for (const copy of copies) {
      await this.createCopy(templateName, copy);
    }
  }

  async drop(names: readonly string[]): Promise<void> {
    const failures: { name: string; error: unknown }[] = [];

    for (const name of names) {
      try {
        await this.pool.query(
          `drop database if exists ${pg.escapeIdentifier(name)} with (force)`,
        );
      } catch (error) {
        failures.push({ name, error });
      }
    }

    if (failures.length > 0) {
      throw new AggregateError(
        failures.map(({ error }) => error),
        `Could not drop these databases: ${failures.map(({ name }) => name).join(", ")}.`,
      );
    }
  }

  async dropLeftovers(neededTemplate: string): Promise<string[]> {
    return this.whileHolding(SWEEPING, async () => {
      const leftovers = selectLeftoverDatabases({
        listed: await this.list(),
        now: new Date(),
        neededTemplate,
      });

      await this.drop(leftovers);

      return leftovers;
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async whileHolding<T>(
    { key, mode }: AdvisoryLock,
    work: () => Promise<T>,
  ): Promise<T> {
    const { take, release } = LOCK_FUNCTIONS[mode];
    const client = await this.pool.connect();

    try {
      await client.query(`select ${take}(hashtext($1))`, [key]);

      try {
        return await work();
      } finally {
        await client.query(`select ${release}(hashtext($1))`, [key]);
      }
    } finally {
      client.release();
    }
  }

  private async reuse(templateName: string): Promise<boolean> {
    return this.whileHolding(STAMPING, async () => {
      const { rowCount } = await this.pool.query(
        "select 1 from pg_database where datname = $1",
        [templateName],
      );

      if (rowCount === 0) {
        return false;
      }

      await this.stamp(templateName);

      return true;
    });
  }

  private async buildTemplate({
    name,
    buildingName,
    build,
  }: TemplateRequest): Promise<void> {
    const building = pg.escapeIdentifier(buildingName);

    await this.drop([buildingName]);
    await this.createStamped(buildingName, `create database ${building}`);
    await build(buildingName);
    await this.pool.query(
      `alter database ${building} rename to ${pg.escapeIdentifier(name)}`,
    );
    await this.stamp(name);
  }

  private async createStamped(name: string, statement: string): Promise<void> {
    await this.whileHolding(STAMPING, async () => {
      await this.pool.query(statement);
      await this.stamp(name);
    });
  }

  private async createCopy(templateName: string, copy: string): Promise<void> {
    // Postgres itself waits about five seconds before it reports a template in
    // use, so the wait is bounded by time and not by a number of tries.
    const deadline = Date.now() + COPY_WAIT_MS;

    while (Date.now() < deadline) {
      try {
        await this.createStamped(
          copy,
          `create database ${pg.escapeIdentifier(copy)}
           template ${pg.escapeIdentifier(templateName)}`,
        );

        return;
      } catch (error) {
        if (!isDatabaseInUse(error)) {
          throw error;
        }
      }

      await delay(COPY_RETRY_DELAY_MS);
    }

    throw new Error(
      `The template ${templateName} stayed in use for ${COPY_WAIT_MS / 1000} seconds.`,
    );
  }

  private async stamp(name: string): Promise<void> {
    await this.pool.query(
      `comment on database ${pg.escapeIdentifier(name)}
       is ${pg.escapeLiteral(new Date().toISOString())}`,
    );
  }

  private async list(): Promise<ListedDatabase[]> {
    const { rows } = await this.pool.query<{
      name: string;
      comment: string | null;
    }>(LIST_DATABASES);

    return rows.map(({ name, comment }) => ({
      name,
      stampedAt: stampFrom(comment),
    }));
  }
}
