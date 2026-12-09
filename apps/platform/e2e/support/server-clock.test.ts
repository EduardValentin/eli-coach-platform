import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ServerClock, SystemClockAdapter } from "./server-clock";

const REAL_NOW = new Date("2026-12-09T10:00:00.000Z");

let folder: string;
let file: string;
let originalFile: string | undefined;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "server-clock-"));
  file = join(folder, "slot-0");
  originalFile = process.env.E2E_SERVER_CLOCK_FILE;
  process.env.E2E_SERVER_CLOCK_FILE = file;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(REAL_NOW);
});

afterEach(() => {
  vi.useRealTimers();
  if (originalFile === undefined) {
    delete process.env.E2E_SERVER_CLOCK_FILE;
  } else {
    process.env.E2E_SERVER_CLOCK_FILE = originalFile;
  }
  rmSync(folder, { recursive: true, force: true });
});

describe("SystemClockAdapter", () => {
  it("reads real time when no clock file is named", () => {
    // arrange
    delete process.env.E2E_SERVER_CLOCK_FILE;

    // act
    const now = new SystemClockAdapter().now();

    // assert
    expect(now).toEqual(REAL_NOW);
  });

  it("reads real time when the named file does not exist", () => {
    // arrange
    const adapter = new SystemClockAdapter();

    // act
    const now = adapter.now();

    // assert
    expect(now).toEqual(REAL_NOW);
  });

  it("reads the instant the clock was moved to, and keeps running from it", () => {
    // arrange
    new ServerClock(file).moveTo(new Date("2026-12-10T13:30:00.000Z"));
    vi.setSystemTime(new Date("2026-12-09T10:05:00.000Z"));

    // act
    const now = new SystemClockAdapter().now();

    // assert
    expect(now).toEqual(new Date("2026-12-10T13:35:00.000Z"));
  });

  it("reads an offset written by hand with a trailing newline", () => {
    // arrange
    writeFileSync(file, "3600000\n");

    // act
    const now = new SystemClockAdapter().now();

    // assert
    expect(now).toEqual(new Date("2026-12-09T11:00:00.000Z"));
  });

  it("throws on a file that holds no whole number of milliseconds", () => {
    // arrange
    writeFileSync(file, "tomorrow");

    // act
    const read = () => new SystemClockAdapter().now();

    // assert
    expect(read).toThrow(/server clock file/i);
  });
});

describe("ServerClock", () => {
  it("is back on real time after a reset", () => {
    // arrange
    const clock = new ServerClock(file);
    clock.moveTo(new Date("2026-12-10T13:30:00.000Z"));

    // act
    clock.reset();

    // assert
    expect(new SystemClockAdapter().now()).toEqual(REAL_NOW);
  });

  it("refuses an invalid date and writes nothing", () => {
    // arrange
    const clock = new ServerClock(file);

    // act
    const move = () => clock.moveTo(new Date("nonsense"));

    // assert
    expect(move).toThrow();
    expect(existsSync(file)).toBe(false);
  });

  it("leaves only the clock file in its folder after a move", () => {
    // arrange
    const clock = new ServerClock(file);

    // act
    clock.moveTo(new Date("2026-12-10T13:30:00.000Z"));

    // assert
    expect(readdirSync(dirname(file))).toEqual([basename(file)]);
  });
});
