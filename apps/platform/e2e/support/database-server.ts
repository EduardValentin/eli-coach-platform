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

const DATABASE_IN_USE = "55006";
const COPY_TRIES = 60;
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

  async ensureTemplate(template: TemplateRequest): Promise<"built" | "reused"> {
    if (await this.reuse(template.name)) {
      return "reused";
    }

    const client = await this.pool.connect();

    try {
      await client.query("select pg_advisory_lock(hashtext($1))", [
        template.name,
      ]);

      // Another run may have built it while this one waited for the lock.
      if (await this.reuse(template.name)) {
        return "reused";
      }

      await template.build(template.buildingName);
      await this.pool.query(
        `alter database ${pg.escapeIdentifier(template.buildingName)}
         rename to ${pg.escapeIdentifier(template.name)}`,
      );
      await this.stamp(template.name);

      return "built";
    } finally {
      try {
        await client.query("select pg_advisory_unlock(hashtext($1))", [
          template.name,
        ]);
      } finally {
        client.release();
      }
    }
  }

  async copyTemplate(
    templateName: string,
    copies: readonly string[],
  ): Promise<void> {
    for (const copy of copies) {
      await this.createCopy(templateName, copy);
      await this.stamp(copy);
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
    const leftovers = selectLeftoverDatabases({
      listed: await this.list(),
      now: new Date(),
      neededTemplate,
    });

    await this.drop(leftovers);

    return leftovers;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async reuse(templateName: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      "select 1 from pg_database where datname = $1",
      [templateName],
    );

    if (rowCount === 0) {
      return false;
    }

    await this.stamp(templateName);

    return true;
  }

  private async createCopy(templateName: string, copy: string): Promise<void> {
    for (let attempt = 1; attempt <= COPY_TRIES; attempt += 1) {
      try {
        await this.pool.query(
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
      `The template ${templateName} stayed in use for 30 seconds.`,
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
