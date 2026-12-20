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
    void runUnlessRunning();
    setInterval(() => void runUnlessRunning(), work.everyMs).unref();
  }, work.firstRunAfterMs).unref();
}
