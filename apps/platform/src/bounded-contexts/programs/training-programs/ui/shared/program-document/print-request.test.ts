// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PRINT_START_WAIT_MS,
  requestPrint,
  runsAsInstalledIosApp,
} from "./print-request";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "standalone");
});

describe("requestPrint", () => {
  it("answers 'opened' when the browser reports a print", async () => {
    // arrange
    vi.spyOn(window, "print").mockImplementation(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });

    // act
    const start = requestPrint();

    // assert
    await expect(start).resolves.toBe("opened");
  });

  it("answers 'not-opened' when no print is reported within the wait", async () => {
    // arrange
    vi.useFakeTimers();
    vi.spyOn(window, "print").mockImplementation(() => {});

    // act
    const start = requestPrint();
    await vi.advanceTimersByTimeAsync(PRINT_START_WAIT_MS);

    // assert
    await expect(start).resolves.toBe("not-opened");
  });

  it("keeps the answer 'not-opened' when a print is reported after the wait", async () => {
    // arrange
    vi.useFakeTimers();
    vi.spyOn(window, "print").mockImplementation(() => {});

    // act
    const start = requestPrint();
    await vi.advanceTimersByTimeAsync(PRINT_START_WAIT_MS);
    window.dispatchEvent(new Event("beforeprint"));

    // assert
    await expect(start).resolves.toBe("not-opened");
  });
});

describe("runsAsInstalledIosApp", () => {
  it.each([
    [true, true],
    [false, false],
    [undefined, false],
  ])(
    "with navigator.standalone %s it runs as the installed iOS app: %s",
    (standalone, installed) => {
      // arrange
      if (standalone !== undefined) {
        Object.defineProperty(navigator, "standalone", {
          value: standalone,
          configurable: true,
        });
      }

      // act
      const runs = runsAsInstalledIosApp();

      // assert
      expect(runs).toBe(installed);
    },
  );
});
