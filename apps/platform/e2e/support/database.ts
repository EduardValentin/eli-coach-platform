import pg from "pg";

import { requireEnv } from "./env";

type Credentials = { user: string; password: string };

const APP_CREDENTIALS: Credentials = {
  user: "DATABASE_USER",
  password: "DATABASE_PASSWORD",
};

const TABLE_OWNER_CREDENTIALS: Credentials = {
  user: "APP_DB_MIGRATION_USER",
  password: "APP_DB_MIGRATION_PASSWORD",
};

function poolAs(databaseName: string, credentials: Credentials): pg.Pool {
  return new pg.Pool({
    host: requireEnv("DATABASE_HOST"),
    port: Number(requireEnv("DATABASE_PORT")),
    database: databaseName,
    user: requireEnv(credentials.user),
    password: requireEnv(credentials.password),
  });
}

export function createE2eDatabasePool(databaseName: string): pg.Pool {
  return poolAs(databaseName, APP_CREDENTIALS);
}

// The migration role owns every table, so it may truncate or rename them; the
// app role may only read and write rows.
export function createE2eTableOwnerPool(databaseName: string): pg.Pool {
  return poolAs(databaseName, TABLE_OWNER_CREDENTIALS);
}
