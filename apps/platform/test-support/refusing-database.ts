import type { Pool } from "pg";

import { createDatabaseClient, type DatabaseClient } from "~/shared/database";

const WRITTEN_ROW = ["written"];

export function createDatabaseRefusing(
  value: string,
  driverError: Error,
): DatabaseClient {
  const driver = {
    query: async (_query: unknown, parameters: readonly unknown[] = []) => {
      if (JSON.stringify(parameters).includes(value)) {
        throw driverError;
      }

      return { rows: [WRITTEN_ROW] };
    },
  };

  return createDatabaseClient(driver as unknown as Pool);
}
