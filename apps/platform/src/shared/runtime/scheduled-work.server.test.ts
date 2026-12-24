import { afterEach, describe, expect, it, vi } from "vitest";

import type { LoggerPort } from "~/shared/logging/logger-port.server";

import {
  eachPassInTurn,
  startScheduledWork,
  type ScheduledRunOutcome,
  type ScheduledRunReport,
  type ScheduledWork,
  type ScheduledWorkRunsPort,
} from "./scheduled-work.server";

const FIRST_RUN_AFTER_MS = 30_000;
const EVERY_MS = 30 * 60 * 1000;
const NOW = new Date("2026-12-24T08:00:00.000Z");
const TWO_MINUTES_LATER = new Date("2026-12-24T08:02:00.000Z");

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

function recordingRuns(failing: Partial<ScheduledWorkRunsPort> = {}) {
  const recorded: [
    "started" | "finished",
    Parameters<ScheduledWorkRunsPort["started" | "finished"]>[0],
  ][] = [];
  const scheduledWorkRunsPort: ScheduledWorkRunsPort = {
    started: async (run) => {
      recorded.push(["started", run]);
      await failing.started?.(run);
    },
    finished: async (run) => {
      recorded.push(["finished", run]);
      await failing.finished?.(run);
    },
  };

  return { recorded, scheduledWorkRunsPort };
}

function optionsWith({
  logger = recordingLogger(),
  runs = recordingRuns(),
  clockPort = { now: () => NOW },
}: {
  logger?: ReturnType<typeof recordingLogger>;
  runs?: ReturnType<typeof recordingRuns>;
  clockPort?: { now(): Date };
} = {}) {
  return {
    loggerPort: logger.loggerPort,
    clockPort,
    scheduledWorkRunsPort: runs.scheduledWorkRunsPort,
  };
}

function finishedWith(outcome: ScheduledRunOutcome, at = NOW) {
  return ["finished", { work: "w", at: at.toISOString(), outcome }];
}

function countedWork(run: ScheduledWork["run"] = async () => undefined) {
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
    startScheduledWork(work, optionsWith());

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
    startScheduledWork(work, optionsWith());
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
    startScheduledWork(work, optionsWith({ logger }));

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS + EVERY_MS);

    // assert
    expect(logger.errors).toEqual([
      ["Scheduled work failed.", { work: "w", errorClass: "Error" }],
    ]);
    expect(counted.runs).toBe(2);
  });

  it("records the start before the work and the finish after it", async () => {
    // arrange
    vi.useFakeTimers();
    const runs = recordingRuns();
    let now = NOW;
    let finishRun = () => {};
    const going = new Promise<void>((resolve) => {
      finishRun = resolve;
    });
    let recordedOnEntry: unknown[] = [];
    const { work } = countedWork(() => {
      recordedOnEntry = [...runs.recorded];

      return going;
    });
    startScheduledWork(
      work,
      optionsWith({ runs, clockPort: { now: () => now } }),
    );

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS);
    const recordedWhileGoing = [...runs.recorded];
    now = TWO_MINUTES_LATER;
    finishRun();
    await vi.advanceTimersByTimeAsync(0);

    // assert
    const started = ["started", { work: "w", at: NOW.toISOString() }];
    expect(recordedOnEntry).toEqual([started]);
    expect(recordedWhileGoing).toEqual([started]);
    expect(runs.recorded).toEqual([
      started,
      finishedWith({ kind: "succeeded", itemsFailed: null }, TWO_MINUTES_LATER),
    ]);
  });

  it("records the count a run reports", async () => {
    // arrange
    vi.useFakeTimers();
    const runs = recordingRuns();
    const { work } = countedWork(async () => ({ itemsFailed: 2 }));
    startScheduledWork(work, optionsWith({ runs }));

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS);

    // assert
    expect(runs.recorded.at(-1)).toEqual(
      finishedWith({ kind: "succeeded", itemsFailed: 2 }),
    );
  });

  it("records a thrown run as failed by class and code", async () => {
    // arrange
    vi.useFakeTimers();
    class Boom extends Error {
      override name = "Boom";
      code = "E1";
    }
    const logger = recordingLogger();
    const runs = recordingRuns();
    const { work } = countedWork(() => Promise.reject(new Boom("secret")));
    startScheduledWork(work, optionsWith({ logger, runs }));

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS);

    // assert
    expect(runs.recorded.at(-1)).toEqual(
      finishedWith({ kind: "failed", errorClass: "Boom", errorCode: "E1" }),
    );
    expect(JSON.stringify(runs.recorded)).not.toContain("secret");
    expect(logger.errors).toEqual([
      [
        "Scheduled work failed.",
        { work: "w", errorClass: "Boom", errorCode: "E1" },
      ],
    ]);
  });

  it("records a null code when the error has none", async () => {
    // arrange
    vi.useFakeTimers();
    const runs = recordingRuns();
    const { work } = countedWork(() => Promise.reject(new Error("disk busy")));
    startScheduledWork(work, optionsWith({ runs }));

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS);

    // assert
    expect(runs.recorded.at(-1)).toEqual(
      finishedWith({ kind: "failed", errorClass: "Error", errorCode: null }),
    );
  });

  it("runs the work when the start cannot be recorded", async () => {
    // arrange
    vi.useFakeTimers();
    const logger = recordingLogger();
    const runs = recordingRuns({
      started: () => Promise.reject(new TypeError("unwritable")),
    });
    const { counted, work } = countedWork();
    startScheduledWork(work, optionsWith({ logger, runs }));

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS);

    // assert
    expect(counted.runs).toBe(1);
    expect(runs.recorded.at(-1)).toEqual(
      finishedWith({ kind: "succeeded", itemsFailed: null }),
    );
    expect(logger.errors).toEqual([
      [
        "Scheduled work run not recorded.",
        { work: "w", errorClass: "TypeError" },
      ],
    ]);
  });

  it("does not fail when the finish cannot be recorded", async () => {
    // arrange
    vi.useFakeTimers();
    const logger = recordingLogger();
    const runs = recordingRuns({
      finished: () => Promise.reject(new TypeError("unwritable")),
    });
    const { counted, work } = countedWork();
    startScheduledWork(work, optionsWith({ logger, runs }));

    // act
    await vi.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS);
    const errorsAfterTheFirstRun = [...logger.errors];
    await vi.advanceTimersByTimeAsync(EVERY_MS);

    // assert
    expect(errorsAfterTheFirstRun).toEqual([
      [
        "Scheduled work run not recorded.",
        { work: "w", errorClass: "TypeError" },
      ],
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
      optionsWith(),
    );

    // assert
    expect(activeTimeouts()).toBe(before);
  });
});

describe("eachPassInTurn", () => {
  it("runs a later pass only once the one before it is done", async () => {
    // arrange
    const steps: string[] = [];
    let finishFirstPass = () => {};
    const firstPass = new Promise<void>((resolve) => {
      finishFirstPass = resolve;
    });
    const run = eachPassInTurn(
      async () => {
        steps.push("first started");
        await firstPass;
        steps.push("first done");
      },
      async () => {
        steps.push("second ran");
      },
    );

    // act
    const running = run();
    await Promise.resolve();
    const stepsWhileTheFirstIsGoing = [...steps];
    finishFirstPass();
    await running;

    // assert
    expect(stepsWhileTheFirstIsGoing).toEqual(["first started"]);
    expect(steps).toEqual(["first started", "first done", "second ran"]);
  });

  it("runs a later pass when an earlier one throws, then fails as that one did", async () => {
    // arrange
    const diskBusy = new Error("disk busy");
    let secondPassRuns = 0;
    const run = eachPassInTurn(
      () => Promise.reject(diskBusy),
      async () => {
        secondPassRuns += 1;
      },
    );

    // act
    const failure = await run().catch((error: unknown) => error);

    // assert
    expect(secondPassRuns).toBe(1);
    expect(failure).toBe(diskBusy);
  });

  it.each<{
    passes: string;
    reports: (ScheduledRunReport | undefined)[];
    total: ScheduledRunReport | undefined;
  }>([
    {
      passes: "some passes report",
      reports: [{ itemsFailed: 2 }, undefined, { itemsFailed: 1 }],
      total: { itemsFailed: 3 },
    },
    {
      passes: "no pass reports",
      reports: [undefined, undefined],
      total: undefined,
    },
  ])(
    "sums the counts its passes report when $passes",
    async ({ reports, total }) => {
      // arrange
      const run = eachPassInTurn(
        ...reports.map((report) => async () => report),
      );

      // act
      const report = await run();

      // assert
      expect(report).toEqual(total);
    },
  );

  it("fails as the first failed pass did, reporting no count", async () => {
    // arrange
    const diskBusy = new Error("disk busy");
    const run = eachPassInTurn(
      async () => ({ itemsFailed: 2 }),
      () => Promise.reject(diskBusy),
    );

    // act and assert
    await expect(run()).rejects.toBe(diskBusy);
  });
});
