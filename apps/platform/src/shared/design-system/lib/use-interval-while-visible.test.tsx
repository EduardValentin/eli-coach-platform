// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useIntervalWhileVisible } from "./use-interval-while-visible";

const INTERVAL_MS = 30_000;

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("useIntervalWhileVisible", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    setVisibility("visible");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls back every interval while the page is visible", () => {
    // arrange
    const callback = vi.fn();
    renderHook(() => useIntervalWhileVisible(callback, INTERVAL_MS));

    // act
    advance(INTERVAL_MS);
    const afterOne = callback.mock.calls.length;
    advance(INTERVAL_MS);

    // assert
    expect(afterOne).toBe(1);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("does not call back when it starts", () => {
    // arrange
    const callback = vi.fn();

    // act
    renderHook(() => useIntervalWhileVisible(callback, INTERVAL_MS));

    // assert
    expect(callback).not.toHaveBeenCalled();
  });

  it("calls back at once when the page becomes visible and starts the interval again", () => {
    // arrange
    const callback = vi.fn();
    renderHook(() => useIntervalWhileVisible(callback, INTERVAL_MS));

    // act
    setVisibility("hidden");
    advance(20_000);
    const whileHidden = callback.mock.calls.length;
    setVisibility("visible");
    const onReturn = callback.mock.calls.length;
    advance(INTERVAL_MS - 1);
    const justBefore = callback.mock.calls.length;
    advance(1);

    // assert
    expect(whileHidden).toBe(0);
    expect(onReturn).toBe(1);
    expect(justBefore).toBe(1);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("calls nothing while the page is hidden", () => {
    // arrange
    const callback = vi.fn();
    renderHook(() => useIntervalWhileVisible(callback, INTERVAL_MS));

    // act
    setVisibility("hidden");
    advance(90_000);

    // assert
    expect(callback).not.toHaveBeenCalled();
  });

  it("does nothing when it is switched off", () => {
    // arrange
    const callback = vi.fn();
    renderHook(() => useIntervalWhileVisible(callback, null));

    // act
    advance(90_000);
    setVisibility("hidden");
    setVisibility("visible");

    // assert
    expect(callback).not.toHaveBeenCalled();
  });

  it("calls the latest callback without restarting the interval", () => {
    // arrange
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(
      ({ callback }) => useIntervalWhileVisible(callback, INTERVAL_MS),
      { initialProps: { callback: first } },
    );

    // act
    advance(20_000);
    rerender({ callback: second });
    advance(10_000);

    // assert
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("runs one interval after the page is hidden and shown several times", () => {
    // arrange
    const callback = vi.fn();
    renderHook(() => useIntervalWhileVisible(callback, INTERVAL_MS));

    // act
    setVisibility("hidden");
    setVisibility("visible");
    setVisibility("hidden");
    setVisibility("visible");
    const afterReturns = callback.mock.calls.length;
    advance(INTERVAL_MS);

    // assert
    expect(afterReturns).toBe(2);
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it("stops when it unmounts", () => {
    // arrange
    const callback = vi.fn();
    const { unmount } = renderHook(() =>
      useIntervalWhileVisible(callback, INTERVAL_MS),
    );

    // act
    unmount();
    advance(60_000);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    // assert
    expect(callback).not.toHaveBeenCalled();
  });
});
