import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

import type { SystemClockAdapter as ProductionClock } from "~/shared/clock/system-clock-adapter";

const WHOLE_MILLISECONDS = /^-?\d+$/;

function offsetFrom(file: string | undefined): number {
  if (file === undefined) {
    return 0;
  }

  let content: string;

  try {
    content = readFileSync(file, "utf8").trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return 0;
    }

    throw error;
  }

  if (!WHOLE_MILLISECONDS.test(content)) {
    throw new Error(
      `The server clock file ${file} does not hold a whole number of milliseconds.`,
    );
  }

  return Number(content);
}

export class SystemClockAdapter implements ProductionClock {
  now(): Date {
    return new Date(Date.now() + offsetFrom(process.env.E2E_SERVER_CLOCK_FILE));
  }
}

export class ServerClock {
  constructor(private readonly file: string) {}

  moveTo(instant: Date): void {
    if (Number.isNaN(instant.getTime())) {
      throw new Error("The server clock cannot move to an invalid date.");
    }

    mkdirSync(dirname(this.file), { recursive: true });
    const pending = `${this.file}.pending`;
    writeFileSync(pending, String(instant.getTime() - Date.now()));
    renameSync(pending, this.file);
  }

  reset(): void {
    rmSync(this.file, { force: true });
  }
}
