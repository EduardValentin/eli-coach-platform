import { afterEach, describe, expect, it, vi } from "vitest";

import type { LoggerPort } from "~/shared/logging/logger-port.server";

import { startScheduledWork } from "./scheduled-work.server";

const FIRST_RUN_AFTER_MS = 30_000;
const EVERY_MS = 30 * 60 * 1000;

function recordingLogger() {
  const errors: [string, Record<string, unknown> | undefined][] = [];
  const loggerPort: LoggerPort = {
    error: (message, fields) => {
      errors.push([message, fields]);
    },
    warn: () => undefined,
    info: () => undefined,
  };

  return { errors, loggerPort };
}

function countedWork(run: () => Promise<void> = async () => undefined) {
  const counted = { runs: 0 };

  return {
    counted,
    work: {
      name: "w",
      firstRunAfterMs: FIRST_RUN_AFTER_MS,
      everyMs: EVERY_MS,
      run: () => {
        counted.runs += 1;

        return run();
      },
    },
  };
}

describe("startScheduledWork", () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("runs first after the first delay, then every interval", async () => {
    // arrange
    vi.useFakeTimers();
    const { counted, work } = countedWork();
    startScheduledWork(work, recordingLogger().loggerPort);

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS - 1);
    const runsBeforeTheDelay = counted.runs;
    await vi.advanceTimersByTimeAsync(1);
    const runsAtTheDelay = counted.runs;
    await vi.advanceTimersByTimeAsync(EVERY_MS);

    // assert
    expect([runsBeforeTheDelay, runsAtTheDelay, counted.runs]).toEqual([
      0, 1, 2,
    ]);
  });

  it("skips a run while the previous one is still going", async () => {
    // arrange
    vi.useFakeTimers();
    let finishFirstRun = () => {};
    const firstRun = new Promise<void>((resolve) => {
      finishFirstRun = resolve;
    });
    const { counted, work } = countedWork(() =>
      counted.runs === 1 ? firstRun : Promise.resolve(),
    );
    startScheduledWork(work, recordingLogger().loggerPort);
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS);

    // act
    await vi.advanceTimersByTimeAsync(EVERY_MS);
    const runsWhileTheFirstIsGoing = counted.runs;
    finishFirstRun();
    await vi.advanceTimersByTimeAsync(EVERY_MS);

    // assert
    expect([runsWhileTheFirstIsGoing, counted.runs]).toEqual([1, 2]);
  });

  it("logs a failed run by the work's name and keeps running", async () => {
    // arrange
    vi.useFakeTimers();
    const logger = recordingLogger();
    const { counted, work } = countedWork(() =>
      counted.runs === 1
        ? Promise.reject(new Error("disk busy"))
        : Promise.resolve(),
    );
    startScheduledWork(work, logger.loggerPort);

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS + EVERY_MS);

    // assert
    expect(logger.errors).toEqual([
      ["Scheduled work failed.", { work: "w", errorClass: "Error" }],
    ]);
    expect(counted.runs).toBe(2);
  });

  it("does not keep the process alive", () => {
    // arrange
    const activeTimeouts = () =>
      process.getActiveResourcesInfo().filter((type) => type === "Timeout")
        .length;
    const before = activeTimeouts();

    // act
    startScheduledWork(
      {
        name: "hourly",
        firstRunAfterMs: 60 * 60 * 1000,
        everyMs: 60 * 60 * 1000,
        run: async () => undefined,
      },
      recordingLogger().loggerPort,
    );

    // assert
    expect(activeTimeouts()).toBe(before);
  });
});
