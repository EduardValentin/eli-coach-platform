import {
  errorClassOf,
  errorCodeOf,
} from "~/shared/logging/error-fields.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

export type ScheduledWork = {
  name: string;
  firstRunAfterMs: number;
  everyMs: number;
  run: () => Promise<void>;
};

export function startScheduledWork(
  work: ScheduledWork,
  loggerPort: LoggerPort,
): void {
  let running = false;
  const runUnlessRunning = async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      await work.run();
    } catch (error) {
      loggerPort.error("Scheduled work failed.", {
        work: work.name,
        errorClass: errorClassOf(error),
        ...errorCodeOf(error),
      });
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
 * failed. The run then fails as the first failed pass did.
 */
export function eachPassInTurn(
  ...passes: ScheduledWork["run"][]
): ScheduledWork["run"] {
  return async () => {
    const failures: unknown[] = [];

    for (const pass of passes) {
      try {
        await pass();
      } catch (error) {
        failures.push(error);
      }
    }

    if (failures.length > 0) {
      throw failures[0];
    }
  };
}
