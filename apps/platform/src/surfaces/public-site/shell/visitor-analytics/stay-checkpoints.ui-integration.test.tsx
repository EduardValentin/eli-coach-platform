// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";

import { useStayCheckpoints } from "./stay-checkpoints";

vi.mock("~/shared/visitor-analytics/visitor-events", () => ({
  sendVisitorEvent: vi.fn(),
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendVisitorEvent).mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, "visibilityState");
});

describe("stay checkpoints", () => {
  it("sends each checkpoint once as visible time passes", () => {
    // arrange
    openPage("/");

    // act
    passSeconds(301);

    // assert
    expect(sentEvents()).toEqual([
      { name: "Stayed 15 seconds" },
      { name: "Stayed 30 seconds" },
      { name: "Stayed 1 minute" },
      { name: "Stayed 2 minutes" },
      { name: "Stayed 5 minutes" },
    ]);
  });

  it("sends nothing before 15 seconds", () => {
    // arrange
    openPage("/");

    // act
    passSeconds(14);

    // assert
    expect(sentEvents()).toEqual([]);
  });

  it("does not count hidden time", () => {
    // arrange
    openPage("/");
    passSeconds(10);
    changeVisibility("hidden");
    passSeconds(60);
    changeVisibility("visible");

    // act
    passSeconds(4);
    const sentAfter14VisibleSeconds = sentEvents();
    passSeconds(1);

    // assert
    expect(sentAfter14VisibleSeconds).toEqual([]);
    expect(sentEvents()).toEqual([{ name: "Stayed 15 seconds" }]);
  });

  it("adds up visible stretches shorter than a second", () => {
    // arrange
    openPage("/");
    for (let stretch = 0; stretch < 24; stretch += 1) {
      passSeconds(0.6);
      changeVisibility("hidden");
      passSeconds(5);
      changeVisibility("visible");
    }

    // act
    passSeconds(0.5);
    const sentBefore15VisibleSeconds = sentEvents();
    passSeconds(0.1);

    // assert
    expect(sentBefore15VisibleSeconds).toEqual([]);
    expect(sentEvents()).toEqual([{ name: "Stayed 15 seconds" }]);
  });

  it("starts hidden tabs at zero", () => {
    // arrange
    changeVisibility("hidden");
    openPage("/");
    passSeconds(60);
    const sentWhileHidden = sentEvents();
    changeVisibility("visible");

    // act
    passSeconds(14);
    const sentAfter14VisibleSeconds = sentEvents();
    passSeconds(1);

    // assert
    expect(sentWhileHidden).toEqual([]);
    expect(sentAfter14VisibleSeconds).toEqual([]);
    expect(sentEvents()).toEqual([{ name: "Stayed 15 seconds" }]);
  });

  it("restarts on a new page", () => {
    // arrange
    const { rerender } = openPage("/");
    passSeconds(20);
    rerender("/pricing");

    // act
    passSeconds(14);
    const sentAfter14SecondsOnPricing = sentEvents();
    passSeconds(1);

    // assert
    expect(sentAfter14SecondsOnPricing).toEqual([
      { name: "Stayed 15 seconds" },
    ]);
    expect(sentEvents()).toEqual([
      { name: "Stayed 15 seconds" },
      { name: "Stayed 15 seconds" },
    ]);
  });

  it("stops on unmount", () => {
    // arrange
    const { unmount } = openPage("/");
    passSeconds(10);
    unmount();

    // act
    changeVisibility("hidden");
    changeVisibility("visible");
    passSeconds(60);

    // assert
    expect(sentEvents()).toEqual([]);
  });
});

function openPage(initialPathname: string) {
  return renderHook((pathname: string) => useStayCheckpoints(pathname), {
    initialProps: initialPathname,
  });
}

function passSeconds(seconds: number) {
  act(() => vi.advanceTimersByTime(seconds * 1000));
}

function changeVisibility(visibilityState: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: visibilityState,
  });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function sentEvents() {
  return vi.mocked(sendVisitorEvent).mock.calls.map(([event]) => event);
}
