// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CONFIG = {
  scriptSrc: "/_va/script.js",
  recorderSrc: "/_va/recorder.js",
  websiteId: "11111111-1111-4111-8111-111111111111",
};

let notePageViewSent: typeof import("./recorder-loader").notePageViewSent;
let requestRecorder: typeof import("./recorder-loader").requestRecorder;
let withdrawRecorderRequest: typeof import("./recorder-loader").withdrawRecorderRequest;

beforeEach(async () => {
  // The loader remembers one document's visit, so each test loads it afresh.
  vi.resetModules();
  ({ notePageViewSent, requestRecorder, withdrawRecorderRequest } =
    await import("./recorder-loader"));
  vi.useFakeTimers();
  window.name = "";
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.head.replaceChildren();
  window.name = "";
  window.history.replaceState(null, "", "/");
  document.documentElement.removeAttribute("data-app-base-path");
});

describe("recorder loader", () => {
  it("appends nothing before a page view was sent", () => {
    // act
    requestRecorder(CONFIG);
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toEqual([]);
  });

  it("appends nothing when a page view was sent and nobody asked for the recorder", () => {
    // act
    notePageViewSent();
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toEqual([]);
  });

  it("appends the recorder once the page view was sent and the page is idle", () => {
    // arrange
    requestRecorder(CONFIG);

    // act
    notePageViewSent();
    const scriptsBeforeIdle = recorderScripts();
    waitUntilIdle();

    // assert
    expect(scriptsBeforeIdle).toEqual([]);
    const [script, ...others] = recorderScripts();
    expect(others).toEqual([]);
    expect(script?.getAttribute("src")).toBe(CONFIG.recorderSrc);
    expect(script?.getAttribute("data-website-id")).toBe(CONFIG.websiteId);
  });

  it("appends the recorder when it is asked for after the page view was sent", () => {
    // arrange
    notePageViewSent();

    // act
    requestRecorder(CONFIG);
    const scriptsBeforeIdle = recorderScripts();
    waitUntilIdle();

    // assert
    expect(scriptsBeforeIdle).toEqual([]);
    expect(recorderScripts()).toHaveLength(1);
  });

  it("appends one recorder however often it is asked for", () => {
    // arrange
    requestRecorder(CONFIG);
    requestRecorder(CONFIG);
    notePageViewSent();
    waitUntilIdle();

    // act
    requestRecorder(CONFIG);
    notePageViewSent();
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toHaveLength(1);
  });

  it("appends nothing in the window the dashboard opens with Umami disabled", () => {
    // arrange
    window.name = "umami.disabled";

    // act
    requestRecorder(CONFIG);
    notePageViewSent();
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toEqual([]);
  });

  it.each([
    { address: "/sign-in", basePath: "/" },
    { address: "/eli-coach-platform/sign-in", basePath: "/eli-coach-platform" },
  ])(
    "appends nothing when the visitor has moved on to $address before the page is idle",
    ({ address, basePath }) => {
      // arrange
      document.documentElement.setAttribute("data-app-base-path", basePath);
      requestRecorder(CONFIG);
      notePageViewSent();

      // act
      window.history.pushState(null, "", address);
      waitUntilIdle();

      // assert
      expect(recorderScripts()).toEqual([]);
    },
  );

  it("appends the recorder on a recordable page served under a base path", () => {
    // arrange
    document.documentElement.setAttribute(
      "data-app-base-path",
      "/eli-coach-platform",
    );
    window.history.pushState(null, "", "/eli-coach-platform/pricing");
    requestRecorder(CONFIG);

    // act
    notePageViewSent();
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toHaveLength(1);
  });

  it("appends nothing once the request was withdrawn", () => {
    // arrange
    requestRecorder(CONFIG);
    notePageViewSent();

    // act
    withdrawRecorderRequest();
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toEqual([]);
  });

  it("appends the recorder when it is asked for again after a withdrawal", () => {
    // arrange
    requestRecorder(CONFIG);
    notePageViewSent();
    withdrawRecorderRequest();

    // act
    requestRecorder(CONFIG);
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toHaveLength(1);
  });

  it("waits for the browser to report idle, for two seconds at most", () => {
    // arrange
    const idleCallbacks: IdleRequestCallback[] = [];
    const requestIdleCallback = vi.fn((callback: IdleRequestCallback) =>
      idleCallbacks.push(callback),
    );
    vi.stubGlobal("requestIdleCallback", requestIdleCallback);
    vi.stubGlobal("cancelIdleCallback", vi.fn());
    requestRecorder(CONFIG);
    notePageViewSent();
    vi.advanceTimersByTime(60_000);
    const scriptsBeforeIdle = recorderScripts();

    // act
    for (const reportIdle of idleCallbacks) {
      reportIdle({ didTimeout: false, timeRemaining: () => 50 });
    }

    // assert
    expect(requestIdleCallback).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      { timeout: 2000 },
    );
    expect(scriptsBeforeIdle).toEqual([]);
    expect(recorderScripts()).toHaveLength(1);
  });

  it("stops waiting for idle when the request is withdrawn", () => {
    // arrange
    const idleHandle = 7;
    const cancelIdleCallback = vi.fn();
    vi.stubGlobal("requestIdleCallback", () => idleHandle);
    vi.stubGlobal("cancelIdleCallback", cancelIdleCallback);
    requestRecorder(CONFIG);
    notePageViewSent();

    // act
    withdrawRecorderRequest();

    // assert
    expect(cancelIdleCallback).toHaveBeenCalledExactlyOnceWith(idleHandle);
  });
});

function waitUntilIdle() {
  vi.advanceTimersByTime(2000);
}

function recorderScripts(): HTMLScriptElement[] {
  return Array.from(document.head.querySelectorAll("script"));
}
