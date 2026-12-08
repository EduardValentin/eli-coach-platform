import pg from "pg";

import { requireEnv } from "./env";

export function createE2eDatabasePool(databaseName: string): pg.Pool {
  return new pg.Pool({
    host: requireEnv("DATABASE_HOST"),
    port: Number(requireEnv("DATABASE_PORT")),
    database: databaseName,
    user: requireEnv("DATABASE_USER"),
    password: requireEnv("DATABASE_PASSWORD"),
  });
}

// The migration role owns every table, so it may truncate or rename them; the
// app role may only read and write rows.
export function createE2eTableOwnerPool(databaseName: string): pg.Pool {
  return new pg.Pool({
    host: requireEnv("DATABASE_HOST"),
    port: Number(requireEnv("DATABASE_PORT")),
    database: databaseName,
    user: requireEnv("APP_DB_MIGRATION_USER"),
    password: requireEnv("APP_DB_MIGRATION_PASSWORD"),
  });
}
