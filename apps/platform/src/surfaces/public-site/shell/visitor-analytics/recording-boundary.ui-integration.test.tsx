// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  Link,
  Outlet,
  redirect,
  RouterProvider,
} from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { appendRecorderScript } from "~/shared/visitor-analytics/recorder-script";
import {
  RECORDING_ANSWER_STORAGE_KEY,
  storeRecordingAnswer,
  type RecordingAnswer,
} from "~/shared/visitor-analytics/recording-answer";

const CONFIG = {
  scriptSrc: "/_va/script.js",
  recorderSrc: "/_va/recorder.js",
  websiteId: "11111111-1111-4111-8111-111111111111",
};
const SEVEN_MONTHS_MS = 7 * 31 * 24 * 60 * 60 * 1000;

const assign = vi.fn<(address: string) => void>();
const reload = vi.fn<() => void>();
const replace = vi.fn<(address: string) => void>();
const planSelectionRendered = vi.fn();
const signInRendered = vi.fn();
let signInData: Promise<null>;
let RecordingBoundary: typeof import("./recording-boundary").RecordingBoundary;
let notePageViewSent: typeof import("./recorder-loader").notePageViewSent;

beforeEach(async () => {
  // The loader remembers one document's visit, so each test loads it afresh.
  vi.resetModules();
  ({ RecordingBoundary } = await import("./recording-boundary"));
  ({ notePageViewSent } = await import("./recorder-loader"));
  assign.mockReset();
  reload.mockReset();
  replace.mockReset();
  planSelectionRendered.mockReset();
  signInRendered.mockReset();
  signInData = Promise.resolve(null);
  vi.stubGlobal("location", { assign, pathname: "/", reload, replace });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.head.replaceChildren();
});

describe("recording boundary: loading the recorder", () => {
  it("loads the recorder on a recordable page for a visitor who allowed it", () => {
    // arrange
    vi.useFakeTimers();
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entries: ["/"] });

    // act
    sendPageViewAndWaitUntilIdle();

    // assert
    const [script, ...others] = recorderScripts();
    expect(others).toEqual([]);
    expect(script?.getAttribute("src")).toBe(CONFIG.recorderSrc);
    expect(script?.getAttribute("data-website-id")).toBe(CONFIG.websiteId);
  });

  it.each<[string, () => void]>([
    ["declined", () => storeRecordingAnswer("declined", new Date())],
    ["has not answered", () => undefined],
    [
      "allowed it more than six months ago",
      () =>
        storeRecordingAnswer("allowed", new Date(Date.now() - SEVEN_MONTHS_MS)),
    ],
    [
      "has an unreadable answer",
      () => localStorage.setItem(RECORDING_ANSWER_STORAGE_KEY, "allowed"),
    ],
  ])(
    "loads no recorder for a visitor who %s",
    (_description, arrangeAnswer) => {
      // arrange
      vi.useFakeTimers();
      arrangeAnswer();
      renderSite({ entries: ["/"] });

      // act
      sendPageViewAndWaitUntilIdle();

      // assert
      expect(recorderScripts()).toEqual([]);
    },
  );

  it("loads no recorder on a page that is not recordable", () => {
    // arrange
    vi.useFakeTimers();
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entries: ["/select-bundle"] });

    // act
    sendPageViewAndWaitUntilIdle();

    // assert
    expect(recorderScripts()).toEqual([]);
  });

  it("loads the recorder when the visitor moves from a page that is not recordable to a recordable one", async () => {
    // arrange
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    storeRecordingAnswer("allowed", new Date());
    const router = renderSite({ entries: ["/select-bundle"] });
    sendPageViewAndWaitUntilIdle();

    // act
    await act(() => router.navigate("/pricing"));
    act(waitUntilIdle);

    // assert
    expect(recorderScripts()).toHaveLength(1);
  });

  it("loads one recorder however many recordable pages the visitor opens", async () => {
    // arrange
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    storeRecordingAnswer("allowed", new Date());
    const router = renderSite({ entries: ["/"] });
    sendPageViewAndWaitUntilIdle();

    // act
    await act(() => router.navigate("/pricing"));
    act(waitUntilIdle);

    // assert
    expect(screen.getByRole("heading", { name: "Pricing" })).toBeVisible();
    expect(recorderScripts()).toHaveLength(1);
  });

  it.each(["/select-bundle", "/client"])(
    "loads no recorder once the visitor has moved on to %s before the page was idle",
    async (destination) => {
      // arrange
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      storeRecordingAnswer("allowed", new Date());
      const router = renderSite({ entries: ["/"] });
      notePageViewSent();

      // act
      await act(() => router.navigate(destination));
      act(waitUntilIdle);

      // assert
      expect(recorderScripts()).toEqual([]);
    },
  );
});

describe("recording boundary: leaving the recordable pages", () => {
  it("loads a page that is not recordable as a document when the visitor follows a link to it", async () => {
    // arrange
    const user = userEvent.setup();
    renderSite({ entries: ["/"] });
    startRecording();

    // act
    await user.click(screen.getByRole("link", { name: "Choose a plan" }));

    // assert
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      "/select-bundle?plan=strength#plans",
    );
    expect(planSelectionRendered).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Landing" })).toBeVisible();
  });

  it("loads a page that is not recordable as a document when code navigates to it", async () => {
    // arrange
    const router = renderSite({ entries: ["/"] });
    startRecording();

    // act
    await act(() => router.navigate("/select-bundle?plan=strength"));

    // assert
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      "/select-bundle?plan=strength",
    );
    expect(planSelectionRendered).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Landing" })).toBeVisible();
  });

  it.each([
    { direction: "back", entries: ["/select-bundle", "/"], from: 1, step: -1 },
    {
      direction: "forward",
      entries: ["/", "/select-bundle"],
      from: 0,
      step: 1,
    },
  ])(
    "loads a page that is not recordable in place of the recorded page when the visitor goes $direction to it",
    async ({ entries, from, step }) => {
      // arrange
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const router = renderSite({ entries, initialIndex: from });
      startRecording();

      // act
      await act(() => router.navigate(step));
      const replacedBeforeTheBrowserReturned = replace.mock.calls.length;
      window.dispatchEvent(new PopStateEvent("popstate"));
      await pendingPromisesSettle();
      const replacedWhileTheBrowserReturned = replace.mock.calls.length;
      vi.advanceTimersByTime(0);
      await pendingPromisesSettle();

      // assert
      expect(replacedBeforeTheBrowserReturned).toBe(0);
      expect(replacedWhileTheBrowserReturned).toBe(0);
      expect(replace).toHaveBeenCalledExactlyOnceWith("/select-bundle");
      expect(assign).not.toHaveBeenCalled();
      expect(planSelectionRendered).not.toHaveBeenCalled();
      expect(screen.getByRole("heading", { name: "Landing" })).toBeVisible();
    },
  );

  it("replaces the recorded page under the base path when the visitor goes back", async () => {
    // arrange
    const router = renderSite({
      basename: "/base",
      entries: ["/base/select-bundle?plan=strength", "/base/"],
      initialIndex: 1,
    });
    startRecording();

    // act
    await act(() => router.navigate(-1));
    await browserReturnsToTheRecordedPage();

    // assert
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      "/base/select-bundle?plan=strength",
    );
    expect(assign).not.toHaveBeenCalled();
  });

  it("goes back between recordable pages without loading a document", async () => {
    // arrange
    const router = renderSite({ entries: ["/pricing", "/"], initialIndex: 1 });
    startRecording();

    // act
    await act(() => router.navigate(-1));
    await browserReturnsToTheRecordedPage();

    // assert
    expect(screen.getByRole("heading", { name: "Pricing" })).toBeVisible();
    expect(replace).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("loads a page that is not recordable as a document when a loader redirects to it", async () => {
    // arrange
    const user = userEvent.setup();
    const signIn = pendingData();
    signInData = signIn.promise;
    renderSite({ entries: ["/"] });
    startRecording();

    // act
    await user.click(screen.getByRole("link", { name: "Book a call" }));
    await waitFor(() => expect(assign).toHaveBeenCalled());
    await act(async () => {
      signIn.arrive();
      await nextTask();
    });

    // assert
    expect(assign).toHaveBeenCalledExactlyOnceWith("/sign-in?next=book");
    expect(signInRendered).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Landing" })).toBeVisible();
  });

  it.each([
    ["Choose a plan", "/base/select-bundle?plan=strength#plans"],
    ["Book a call", "/base/sign-in?next=book"],
  ])(
    "loads the document under the base path the site is served under: %s",
    async (linkName, address) => {
      // arrange
      const user = userEvent.setup();
      signInData = pendingData().promise;
      renderSite({ basename: "/base", entries: ["/base/"] });
      startRecording();

      // act
      await user.click(screen.getByRole("link", { name: linkName }));
      await waitFor(() => expect(assign).toHaveBeenCalled());

      // assert
      expect(assign).toHaveBeenCalledExactlyOnceWith(address);
    },
  );

  it("moves between recordable pages without loading a document", async () => {
    // arrange
    const user = userEvent.setup();
    renderSite({ entries: ["/"] });
    startRecording();

    // act
    await user.click(screen.getByRole("link", { name: "Pricing" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Pricing" }),
    ).toBeVisible();
    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("opens a page that is not recordable without loading a document when no recorder is running", async () => {
    // arrange
    const user = userEvent.setup();
    renderSite({ entries: ["/"] });

    // act
    await user.click(screen.getByRole("link", { name: "Choose a plan" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Plan selection" }),
    ).toBeVisible();
    expect(assign).not.toHaveBeenCalled();
  });

  it("follows a redirect to a page that is not recordable without loading a document when no recorder is running", async () => {
    // arrange
    const user = userEvent.setup();
    renderSite({ entries: ["/"] });

    // act
    await user.click(screen.getByRole("link", { name: "Book a call" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeVisible();
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("recording boundary: an answer changed in another tab", () => {
  it.each<[string, () => void, string | null]>([
    [
      "declines",
      () => storeRecordingAnswer("declined", new Date()),
      RECORDING_ANSWER_STORAGE_KEY,
    ],
    ["clears the site's storage", () => localStorage.clear(), null],
  ])(
    "reloads the page when the visitor %s while the recorder runs",
    (_description, changeAnswer, changedKey) => {
      // arrange
      storeRecordingAnswer("allowed", new Date());
      renderSite({ entries: ["/"] });
      startRecording();

      // act
      changeAnswer();
      announceStorageChange(changedKey);

      // assert
      expect(reload).toHaveBeenCalledOnce();
    },
  );

  it("reloads nothing when the visitor declines and no recorder runs", () => {
    // arrange
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entries: ["/"] });

    // act
    storeRecordingAnswer("declined", new Date());
    announceStorageChange(RECORDING_ANSWER_STORAGE_KEY);

    // assert
    expect(reload).not.toHaveBeenCalled();
  });

  it.each<[string, RecordingAnswer, string]>([
    ["the answer is still allowed", "allowed", RECORDING_ANSWER_STORAGE_KEY],
    ["something else was stored", "declined", "evoa.store-cart"],
  ])(
    "keeps the page while the recorder runs when %s",
    (_description, storedAnswer, changedKey) => {
      // arrange
      storeRecordingAnswer("allowed", new Date());
      renderSite({ entries: ["/"] });
      startRecording();

      // act
      storeRecordingAnswer(storedAnswer, new Date());
      announceStorageChange(changedKey);

      // assert
      expect(reload).not.toHaveBeenCalled();
    },
  );

  it("loads no recorder when the visitor declines before the page was idle", () => {
    // arrange
    vi.useFakeTimers();
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entries: ["/"] });
    notePageViewSent();

    // act
    storeRecordingAnswer("declined", new Date());
    announceStorageChange(RECORDING_ANSWER_STORAGE_KEY);
    waitUntilIdle();

    // assert
    expect(recorderScripts()).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });
});

function PlanSelectionPage() {
  planSelectionRendered();

  return <h1>Plan selection</h1>;
}

function SignInPage() {
  signInRendered();

  return <h1>Sign in</h1>;
}

function renderSite(options: {
  basename?: string;
  entries: string[];
  initialIndex?: number;
}) {
  const router = createMemoryRouter(
    [
      {
        children: [
          { element: <h1>Landing</h1>, path: "/" },
          { element: <h1>Pricing</h1>, path: "/pricing" },
          { element: <PlanSelectionPage />, path: "/select-bundle" },
          { loader: () => redirect("/sign-in?next=book"), path: "/book" },
          {
            element: <SignInPage />,
            loader: () => signInData,
            path: "/sign-in",
          },
        ],
        element: (
          <>
            <RecordingBoundary config={CONFIG} />
            <nav>
              <Link to="/pricing">Pricing</Link>
              <Link to="/select-bundle?plan=strength#plans">Choose a plan</Link>
              <Link to="/book">Book a call</Link>
            </nav>
            <Outlet />
          </>
        ),
      },
      { element: <h1>Client area</h1>, path: "/client" },
    ],
    {
      basename: options.basename,
      initialEntries: options.entries,
      initialIndex: options.initialIndex,
    },
  );

  render(<RouterProvider router={router} />);

  return router;
}

function startRecording() {
  appendRecorderScript({
    src: CONFIG.recorderSrc,
    websiteId: CONFIG.websiteId,
  });
}

function sendPageViewAndWaitUntilIdle() {
  notePageViewSent();
  waitUntilIdle();
}

function waitUntilIdle() {
  vi.advanceTimersByTime(2000);
}

function recorderScripts(): HTMLScriptElement[] {
  return Array.from(document.head.querySelectorAll("script"));
}

function announceStorageChange(key: string | null) {
  window.dispatchEvent(new StorageEvent("storage", { key }));
}

// The router answers a blocked back or forward step by sending the browser back
// to the page it left. A memory router has no browser, so the test plays it.
async function browserReturnsToTheRecordedPage() {
  window.dispatchEvent(new PopStateEvent("popstate"));
  await nextTask();
}

function pendingPromisesSettle() {
  return new Promise((resolve) => setImmediate(resolve));
}

function pendingData() {
  let arrive: () => void = () => undefined;
  const promise = new Promise<null>((resolve) => {
    arrive = () => resolve(null);
  });

  return { arrive: () => arrive(), promise };
}

function nextTask() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
