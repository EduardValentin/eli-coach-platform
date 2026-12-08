import type pg from "pg";

import { createE2eTableOwnerPool } from "./database";

const SCHEMA = "app";
const RESOURCES_TABLE_NAME = "client_resources";
const HIDDEN_TABLE_NAME = "client_resources_outage";

export class ClientResourcesOutage {
  readonly #pool: pg.Pool;
  #ongoing = false;

  constructor(databaseName: string) {
    this.#pool = createE2eTableOwnerPool(databaseName);
  }

  async begin(): Promise<void> {
    await this.#pool.query(
      `ALTER TABLE ${SCHEMA}.${RESOURCES_TABLE_NAME} RENAME TO ${HIDDEN_TABLE_NAME}`,
    );
    this.#ongoing = true;
  }

  async end(): Promise<void> {
    await this.#pool.query(
      `ALTER TABLE ${SCHEMA}.${HIDDEN_TABLE_NAME} RENAME TO ${RESOURCES_TABLE_NAME}`,
    );
    this.#ongoing = false;
  }

  async dispose(): Promise<void> {
    if (this.#ongoing) await this.end();
    await this.#pool.end();
  }
}
