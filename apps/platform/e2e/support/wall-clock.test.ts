import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WallClock } from "./wall-clock";

describe("WallClock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the instant the test started while time passes", () => {
    // arrange
    vi.setSystemTime(new Date("2026-11-10T21:30:00Z"));
    const clock = new WallClock();

    // act
    vi.setSystemTime(new Date("2026-11-11T00:30:00Z"));

    // assert
    expect(clock.testStartedAt).toEqual(new Date("2026-11-10T21:30:00Z"));
  });

  it("reads a fresh instant on every reading", () => {
    // arrange
    vi.setSystemTime(new Date("2026-11-10T21:30:00Z"));
    const clock = new WallClock();

    // act
    vi.setSystemTime(new Date("2026-11-10T22:15:00Z"));
    const reading = clock.read();

    // assert
    expect(reading).toEqual(new Date("2026-11-10T22:15:00Z"));
  });
});
