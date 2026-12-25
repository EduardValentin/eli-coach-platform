// @vitest-environment jsdom

import { act, cleanup, render } from "@testing-library/react";
import { StrictMode, useEffect } from "react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CONFIG = {
  scriptSrc: "/_va/script.js",
  recorderSrc: "/_va/recorder.js",
  websiteId: "11111111-1111-4111-8111-111111111111",
};
const TRACKER_PROPS = {
  referrer: "https://tracker.example/?secret=1",
  screen: "1280x720",
  title: "Tracker title",
  url: "/tracker?secret=1#secret",
  website: CONFIG.websiteId,
};

type TrackedPageView = typeof TRACKER_PROPS;
type BuildPageView = (props: TrackedPageView) => TrackedPageView;

const track = vi.fn<(build: BuildPageView) => Promise<unknown>>();
const unhandledRejection = vi.fn();
let VisitorAnalyticsTracker: typeof import("./visitor-analytics-tracker").VisitorAnalyticsTracker;
let sendVisitorEvent: typeof import("~/shared/visitor-analytics/visitor-events").sendVisitorEvent;
let requestRecorder: typeof import("./recorder-loader").requestRecorder;

beforeEach(async () => {
  // The modules remember one document's visit, so each test loads them afresh.
  vi.resetModules();
  ({ VisitorAnalyticsTracker } = await import("./visitor-analytics-tracker"));
  ({ sendVisitorEvent } =
    await import("~/shared/visitor-analytics/visitor-events"));
  ({ requestRecorder } = await import("./recorder-loader"));
  track.mockReset().mockResolvedValue(undefined);
  unhandledRejection.mockReset();
  process.on("unhandledRejection", unhandledRejection);
  document.title = "Evoa";
  arriveFrom("");
  vi.stubGlobal("umami", { track });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  process.off("unhandledRejection", unhandledRejection);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "referrer");
  for (const script of recorderScripts()) {
    script.remove();
  }
});

describe("visitor analytics tracker", () => {
  it("sends one page view on mount, without the query or the fragment", () => {
    // act
    renderSite("/pricing?session=s#tok");

    // assert
    expect(sentPageViews()).toEqual([
      {
        referrer: "",
        screen: "1280x720",
        title: "Evoa",
        url: "/pricing",
        website: CONFIG.websiteId,
      },
    ]);
  });

  it("sends the external referrer without its query on the first page view", () => {
    // arrange
    arriveFrom("https://www.google.com/search?q=evoa");

    // act
    renderSite("/pricing");

    // assert
    expect(sentPageViews()).toMatchObject([
      { referrer: "https://www.google.com/search", url: "/pricing" },
    ]);
  });

  it("sends a page view for the next page, referred by the previous one", async () => {
    // arrange
    arriveFrom("https://www.google.com/search?q=evoa");
    const router = renderSite("/pricing?session=s&utm_source=ig");

    // act
    await act(() => router.navigate("/privacy"));

    // assert
    expect(sentPageViews()).toMatchObject([
      { url: "/pricing?utm_source=ig" },
      { referrer: "/pricing", url: "/privacy" },
    ]);
  });

  it("sends the site's own path when the site is served under a base path", () => {
    // act
    renderSite("/base/pricing", "/base");

    // assert
    expect(sentPageViews()).toMatchObject([{ url: "/pricing" }]);
  });

  it.each(["/pricing?goal=strength", "/pricing#plans"])(
    "sends nothing when only the query or the fragment changes: %s",
    async (destination) => {
      // arrange
      const router = renderSite("/pricing");

      // act
      await act(() => router.navigate(destination));

      // assert
      expect(track).toHaveBeenCalledTimes(1);
    },
  );

  it("sends nothing for a page outside the public shell, nor after it", async () => {
    // arrange
    const router = renderSite("/pricing");

    // act
    await act(() => router.navigate("/client"));
    await act(() => router.navigate("/client/program"));
    fireScriptLoad();

    // assert
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("sends the external referrer once when the visitor leaves the public shell and returns", async () => {
    // arrange
    arriveFrom("https://www.google.com/search?q=evoa");
    const router = renderSite("/pricing");
    await act(() => router.navigate("/client"));

    // act
    await act(() => router.navigate("/privacy"));

    // assert
    expect(sentPageViews()).toMatchObject([
      { referrer: "https://www.google.com/search", url: "/pricing" },
      { referrer: "", url: "/privacy" },
    ]);
  });

  it("keeps the external referrer for the return when nothing was sent before the visitor left", async () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    arriveFrom("https://www.google.com/search?q=evoa");
    const router = renderSite("/pricing");
    await act(() => router.navigate("/client"));
    vi.stubGlobal("umami", { track });

    // act
    await act(() => router.navigate("/privacy"));

    // assert
    expect(sentPageViews()).toMatchObject([
      { referrer: "https://www.google.com/search", url: "/privacy" },
    ]);
  });

  it("sends the page view once when the script loads after mount", () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    renderSite("/pricing?utm_source=ig");
    expect(track).not.toHaveBeenCalled();

    // act
    vi.stubGlobal("umami", { track });
    fireScriptLoad();
    fireScriptLoad();

    // assert
    expect(sentPageViews()).toMatchObject([{ url: "/pricing?utm_source=ig" }]);
  });

  it("sends every page visited before the script loaded, in order and once each", async () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    arriveFrom("https://www.google.com/search?q=evoa");
    document.title = "Pricing";
    const router = renderSite("/pricing?session=s&utm_source=ig");
    document.title = "Privacy";
    await act(() => router.navigate("/privacy"));

    // act
    vi.stubGlobal("umami", { track });
    fireScriptLoad();
    fireScriptLoad();

    // assert
    expect(sentPageViews()).toMatchObject([
      {
        referrer: "https://www.google.com/search",
        title: "Pricing",
        url: "/pricing?utm_source=ig",
      },
      {
        referrer: "/pricing",
        title: "Privacy",
        url: "/privacy",
      },
    ]);
  });

  it("sends nothing when the script loads after the visitor left the public shell", async () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    const router = renderSite("/pricing");
    await act(() => router.navigate("/client"));

    // act
    vi.stubGlobal("umami", { track });
    fireScriptLoad();

    // assert
    expect(track).not.toHaveBeenCalled();
  });

  it("sends one page view under StrictMode", () => {
    // act
    renderSiteInStrictMode("/pricing");

    // assert
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("sends one page view under StrictMode when the script loads after mount", () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    renderSiteInStrictMode("/pricing");

    // act
    vi.stubGlobal("umami", { track });
    fireScriptLoad();

    // assert
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("sends a signal raised before the script loaded after the page view", () => {
    // arrange
    vi.stubGlobal("umami", undefined);
    renderSite("/pricing?session=s&utm_source=ig");
    sendVisitorEvent({ name: "Stayed 15 seconds" });

    // act
    vi.stubGlobal("umami", { track });
    fireScriptLoad();

    // assert
    const [pageView, signal, ...rest] = sentPageViews();
    expect(pageView).toMatchObject({ url: "/pricing?utm_source=ig" });
    expect(pageView).not.toHaveProperty("name");
    expect(signal).toMatchObject({
      name: "Stayed 15 seconds",
      url: "/pricing?utm_source=ig",
    });
    expect(rest).toEqual([]);
  });

  it("sends a signal with the address of the page the visitor moved to", async () => {
    // arrange
    const router = renderSite("/pricing");
    await act(() => router.navigate("/privacy"));
    track.mockClear();

    // act
    sendVisitorEvent({ name: "Stayed 15 seconds" });

    // assert
    expect(sentPageViews()).toMatchObject([
      { name: "Stayed 15 seconds", url: "/privacy" },
    ]);
  });

  it("sends a signal raised while leaving a page with that page's address and title", async () => {
    // arrange
    const router = createMemoryRouter(
      [
        {
          children: [
            { element: <PageSendingOnLeave title="Landing" />, path: "/" },
            { element: <title>Pricing</title>, path: "/pricing" },
          ],
          element: (
            <>
              <Outlet />
              <VisitorAnalyticsTracker config={CONFIG} />
            </>
          ),
        },
      ],
      { initialEntries: ["/"] },
    );
    document.title = "";
    render(<RouterProvider router={router} />);
    track.mockClear();

    // act
    await act(() => router.navigate("/pricing"));

    // assert
    expect(sentPageViews()).toMatchObject([
      { name: "Section time: Workouts", title: "Landing", url: "/" },
      { title: "Pricing", url: "/pricing" },
    ]);
  });

  it("sends nothing once the tracker has unmounted", async () => {
    // arrange
    const router = renderSite("/pricing");
    await act(() => router.navigate("/client"));
    track.mockClear();

    // act
    sendVisitorEvent({ name: "Stayed 15 seconds" });

    // assert
    expect(track).not.toHaveBeenCalled();
  });

  it("keeps the page open under StrictMode", () => {
    // arrange
    renderSiteInStrictMode("/pricing");
    track.mockClear();

    // act
    sendVisitorEvent({ name: "Stayed 15 seconds" });

    // assert
    expect(sentPageViews()).toMatchObject([
      { name: "Stayed 15 seconds", url: "/pricing" },
    ]);
  });

  it("reports how long the page stayed in view", () => {
    // arrange
    vi.useFakeTimers();
    renderSite("/pricing?session=s");
    track.mockClear();

    // act
    act(() => vi.advanceTimersByTime(16_000));

    // assert
    expect(sentPageViews()).toMatchObject([
      { name: "Stayed 15 seconds", url: "/pricing" },
    ]);
  });

  it("stays silent when the page view cannot be sent", async () => {
    // arrange
    const logged = vi.spyOn(console, "error");
    track.mockRejectedValue(new Error("Umami is down"));

    // act
    renderSite("/pricing");
    await new Promise((resolve) => setTimeout(resolve, 0));

    // assert
    expect(track).toHaveBeenCalledTimes(1);
    expect(unhandledRejection).not.toHaveBeenCalled();
    expect(logged).not.toHaveBeenCalled();
  });

  it("lets a requested recorder load only once the page view was sent", async () => {
    // arrange
    vi.useFakeTimers();
    let confirmPageView: () => void = () => undefined;
    track.mockReturnValue(
      new Promise<void>((resolve) => {
        confirmPageView = resolve;
      }),
    );
    requestRecorder(CONFIG);
    renderSite("/pricing");
    waitUntilIdle();
    const scriptsWhileSending = recorderScripts();

    // act
    await act(async () => {
      confirmPageView();
      await Promise.resolve();
    });
    waitUntilIdle();

    // assert
    expect(track).toHaveBeenCalledTimes(1);
    expect(scriptsWhileSending).toEqual([]);
    expect(recorderScripts()).toHaveLength(1);
  });

  it("keeps a requested recorder from loading when the page view cannot be sent", async () => {
    // arrange
    vi.useFakeTimers();
    track.mockRejectedValue(new Error("Umami is down"));
    requestRecorder(CONFIG);

    // act
    renderSite("/pricing");
    await act(async () => {
      await Promise.resolve();
    });
    waitUntilIdle();

    // assert
    expect(track).toHaveBeenCalledTimes(1);
    expect(recorderScripts()).toEqual([]);
  });
});

function PageSendingOnLeave({ title }: { title: string }) {
  useEffect(
    () => () => sendVisitorEvent({ name: "Section time: Workouts" }),
    [],
  );

  return <title>{title}</title>;
}

function arriveFrom(referrer: string) {
  Object.defineProperty(document, "referrer", {
    configurable: true,
    value: referrer,
  });
}

function sentPageViews() {
  return track.mock.calls.map(([build]) => build(TRACKER_PROPS));
}

function waitUntilIdle() {
  vi.advanceTimersByTime(2000);
}

function recorderScripts(): HTMLScriptElement[] {
  return Array.from(
    document.querySelectorAll<HTMLScriptElement>(
      `script[src="${CONFIG.recorderSrc}"]`,
    ),
  );
}

function fireScriptLoad() {
  const script = document.querySelector(`script[src="${CONFIG.scriptSrc}"]`);

  if (script === null) {
    throw new Error("Expected the tracker script in the document.");
  }

  script.dispatchEvent(new Event("load"));
}

function createSiteRouter(entry: string, basename?: string) {
  return createMemoryRouter(
    [
      {
        children: [
          { element: <h1>Pricing</h1>, path: "/pricing" },
          { element: <h1>Privacy</h1>, path: "/privacy" },
        ],
        element: (
          <>
            <VisitorAnalyticsTracker config={CONFIG} />
            <Outlet />
          </>
        ),
      },
      { element: <h1>Portal</h1>, path: "/client/*" },
    ],
    { basename, initialEntries: [entry] },
  );
}

function renderSite(entry: string, basename?: string) {
  const router = createSiteRouter(entry, basename);

  render(<RouterProvider router={router} />);

  return router;
}

function renderSiteInStrictMode(entry: string) {
  render(
    <StrictMode>
      <RouterProvider router={createSiteRouter(entry)} />
    </StrictMode>,
  );
}
