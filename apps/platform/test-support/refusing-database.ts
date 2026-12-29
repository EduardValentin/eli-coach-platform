import type { Pool } from "pg";

import { createDatabaseClient, type DatabaseClient } from "~/shared/database";

const WRITTEN_ROW = ["written"];

export function createDatabaseRefusing(
  value: string,
  driverError: Error = driverErrorQuoting(value),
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

export function driverErrorQuoting(value: string): Error {
  return Object.assign(new Error(`invalid input syntax: "${value}"`), {
    code: "23514",
    constraint: "client_profiles_allergens_check",
    detail: `Failing row contains (${value}).`,
    where: `JSON data, line 1: {"answer":"${value}"}`,
  });
}
