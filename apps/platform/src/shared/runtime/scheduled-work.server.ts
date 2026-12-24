import {
  errorClassOf,
  errorCodeOf,
} from "~/shared/logging/error-fields.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

import type {
  ScheduledRunOutcome,
  ScheduledWorkRunsPort,
} from "./scheduled-work-runs-port.server";

export type { ScheduledRunOutcome, ScheduledWorkRunsPort };

interface ClockPort {
  now(): Date;
}

export type ScheduledRunReport = { itemsFailed: number };

export type ScheduledWork = {
  name: string;
  firstRunAfterMs: number;
  everyMs: number;
  run: () => Promise<ScheduledRunReport | void>;
};

export type ScheduledWorkOptions = {
  loggerPort: LoggerPort;
  clockPort: ClockPort;
  scheduledWorkRunsPort: ScheduledWorkRunsPort;
};

export function startScheduledWork(
  work: ScheduledWork,
  options: ScheduledWorkOptions,
): void {
  const { loggerPort, clockPort, scheduledWorkRunsPort } = options;

  const outcomeOfRun = async (): Promise<ScheduledRunOutcome> => {
    try {
      const report = await work.run();

      return { kind: "succeeded", itemsFailed: report?.itemsFailed ?? null };
    } catch (error) {
      const errorClass = errorClassOf(error);
      const code = errorCodeOf(error);
      loggerPort.error("Scheduled work failed.", {
        work: work.name,
        errorClass,
        ...code,
      });

      return { kind: "failed", errorClass, errorCode: code.errorCode ?? null };
    }
  };

  const logUnlessRecorded = async (record: () => Promise<void>) => {
    try {
      await record();
    } catch (error) {
      loggerPort.error("Scheduled work run not recorded.", {
        work: work.name,
        errorClass: errorClassOf(error),
        ...errorCodeOf(error),
      });
    }
  };

  let running = false;
  const runUnlessRunning = async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      await logUnlessRecorded(() =>
        scheduledWorkRunsPort.started({
          work: work.name,
          at: clockPort.now().toISOString(),
        }),
      );
      const outcome = await outcomeOfRun();
      await logUnlessRecorded(() =>
        scheduledWorkRunsPort.finished({
          work: work.name,
          at: clockPort.now().toISOString(),
          outcome,
        }),
      );
    } finally {
      running = false;
    }
  };

  setTimeout(() => {
    setInterval(runUnlessRunning, work.everyMs).unref();

    return runUnlessRunning();
  }, work.firstRunAfterMs).unref();
}

/**
 * A run made of passes, each run in turn, a later one also when an earlier one
 * failed. The run then fails as the first failed pass did, or else reports the
 * sum of the counts its passes reported.
 */
export function eachPassInTurn(
  ...passes: ScheduledWork["run"][]
): ScheduledWork["run"] {
  return async () => {
    const failures: unknown[] = [];
    const reports: (ScheduledRunReport | void)[] = [];

    for (const pass of passes) {
      try {
        reports.push(await pass());
      } catch (error) {
        failures.push(error);
      }
    }

    if (failures.length > 0) {
      throw failures[0];
    }

    const counts = reports.flatMap((report) => report?.itemsFailed ?? []);
    if (counts.length > 0) {
      return { itemsFailed: counts.reduce((total, count) => total + count) };
    }
  };
}
