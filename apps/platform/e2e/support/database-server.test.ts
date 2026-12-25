import pg from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DatabaseServer } from "./database-server";

const TEMPLATE = "eli_coach_platform_e2e_template_0123456789ab";
const COPY = "eli_coach_platform_e2e_run_mabc12xy_0";
const POSTGRES_OWN_WAIT_MS = 5_000;

const { delay } = vi.hoisted(() => ({ delay: vi.fn() }));

vi.mock("node:timers/promises", () => ({ setTimeout: delay }));

function passTime(milliseconds: number): void {
  vi.setSystemTime(Date.now() + milliseconds);
}

function templateInUse(): pg.DatabaseError {
  const error = new pg.DatabaseError("source database is in use", 0, "error");
  error.code = "55006";

  return error;
}

function serverWithTemplateInUseFor(refusals: number) {
  let copyTries = 0;
  const query = vi.fn(async (statement: string) => {
    if (statement.startsWith("create database")) {
      copyTries += 1;

      if (copyTries <= refusals) {
        passTime(POSTGRES_OWN_WAIT_MS);
        throw templateInUse();
      }
    }

    return { rows: [], rowCount: 0 };
  });
  const pool = {
    query,
    connect: async () => ({ query, release: vi.fn() }),
  } as unknown as pg.Pool;

  return { server: new DatabaseServer(pool), copyTries: () => copyTries };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  delay.mockImplementation(async (milliseconds: number) => {
    passTime(milliseconds);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("copyTemplate", () => {
  it("tries again while another run is connected to the template", async () => {
    // arrange
    const { server, copyTries } = serverWithTemplateInUseFor(2);

    // act
    await server.copyTemplate(TEMPLATE, [COPY]);

    // assert
    expect(copyTries()).toBe(3);
  });

  it("gives up after about the 30 seconds its message names", async () => {
    // arrange
    const { server } = serverWithTemplateInUseFor(Number.POSITIVE_INFINITY);
    const startedAt = Date.now();

    // act
    const copying = server.copyTemplate(TEMPLATE, [COPY]);

    // assert
    await expect(copying).rejects.toThrow(
      `The template ${TEMPLATE} stayed in use for 30 seconds.`,
    );
    expect(Date.now() - startedAt).toBeLessThanOrEqual(
      30_000 + POSTGRES_OWN_WAIT_MS,
    );
  });
});
