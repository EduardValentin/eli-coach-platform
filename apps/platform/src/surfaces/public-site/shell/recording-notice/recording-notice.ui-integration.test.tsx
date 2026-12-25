// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLayoutEffect, useRef } from "react";
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  useLocation,
} from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { appendRecorderScript } from "~/shared/visitor-analytics/recorder-script";
import {
  readRecordingAnswer,
  RECORDING_ANSWER_STORAGE_KEY,
  storeRecordingAnswer,
} from "~/shared/visitor-analytics/recording-answer";

const CONFIG = {
  scriptSrc: "/_va/script.js",
  recorderSrc: "/_va/recorder.js",
  websiteId: "11111111-1111-4111-8111-111111111111",
};
const DAY_MS = 24 * 60 * 60 * 1000;
const PIXELS_PER_EM = 16;

const FIRST_ASK =
  "We'd like to use optional analytics to understand how visitors use this site and improve it. Privacy Policy";
const ACCEPTED =
  "You've accepted optional analytics. You can change this at any time. Privacy Policy";
const DECLINED =
  "You've declined optional analytics. You can change this at any time. Privacy Policy";

const VIEWPORT_HEIGHT = 640;
const CARD_HEIGHT = 146;
const CARD_TOP = VIEWPORT_HEIGHT - 16 - CARD_HEIGHT;
const HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING = VIEWPORT_HEIGHT - 16;
const CLEARANCE = `${VIEWPORT_HEIGHT - CARD_TOP}px`;
const CLEARANCE_PROPERTY = "--analytics-notice-clearance";

type SiteAnalytics = "configured" | "not-configured";

const reload = vi.fn<() => void>();
const scrollBy = vi.fn<(options: ScrollToOptions) => void>();
const page = {
  footerControlBottom: 0,
  heroControlsBottom: 0,
  width: 1440,
};
let RecordingNotice: typeof import("./recording-notice").RecordingNotice;
let RecordingPreferencesProvider: typeof import("./recording-preferences").RecordingPreferencesProvider;
let PublicFooter: typeof import("../public-footer").PublicFooter;
let notePageViewSent: typeof import("../visitor-analytics/recorder-loader").notePageViewSent;

class ResizeObserverStub {
  disconnect() {}

  observe() {}

  unobserve() {}
}

beforeEach(async () => {
  // The loader remembers one document's visit, so each test loads it afresh.
  vi.resetModules();
  ({ RecordingNotice } = await import("./recording-notice"));
  ({ RecordingPreferencesProvider } = await import("./recording-preferences"));
  ({ PublicFooter } = await import("../public-footer"));
  ({ notePageViewSent } = await import("../visitor-analytics/recorder-loader"));
  vi.useFakeTimers({ shouldAdvanceTime: true });
  reload.mockReset();
  scrollBy.mockReset();
  page.footerControlBottom = 0;
  page.heroControlsBottom = 0;
  page.width = 1440;
  vi.stubGlobal("location", { pathname: "/", reload });
  vi.stubGlobal("scrollBy", scrollBy);
  vi.stubGlobal("innerHeight", VIEWPORT_HEIGHT);
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  vi.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: () => {},
    matches: viewportMatches(query),
    media: query,
    removeEventListener: () => {},
  }));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function boxOf(this: Element) {
      return boxOnThePage(this);
    },
  );
  // jsdom loads no stylesheet, and the notice waits out of sight with this
  // Tailwind utility.
  const tailwind = document.createElement("style");
  tailwind.textContent = ".invisible { visibility: hidden; }";
  document.head.append(tailwind);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.head.replaceChildren();
  window.name = "";
});

describe("recording notice: the first ask", () => {
  it("asks on a recordable page once the page is idle", () => {
    // arrange
    renderSite({ entry: "/" });
    const noticeBeforeIdle = queryNotice();

    // act
    waitUntilIdle();

    // assert
    expect(noticeBeforeIdle).not.toBeInTheDocument();
    expect(noticeText()).toBe(FIRST_ASK);
    expect(buttonNamesOf(getNotice())).toEqual(["Accept", "No thanks"]);
    expect(
      within(getNotice()).getByRole("link", { name: "Privacy Policy" }),
    ).toHaveAttribute("href", "/privacy");
  });

  it("asks nothing on a page that is not recordable", () => {
    // arrange
    renderSite({ entry: "/select-bundle" });

    // act
    waitUntilIdle();

    // assert
    expect(queryNotice()).not.toBeInTheDocument();
  });

  it("asks nothing in a window the analytics dashboard has switched off", () => {
    // arrange
    window.name = "umami.disabled";
    renderSite({ entry: "/" });

    // act
    waitUntilIdle();

    // assert
    expect(queryNotice()).not.toBeInTheDocument();
  });

  it("opens nothing from the footer in a window the analytics dashboard has switched off", async () => {
    // arrange
    const user = setupUser();
    window.name = "umami.disabled";
    renderSite({ entry: "/" });

    // act
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // assert
    expect(queryNotice()).not.toBeInTheDocument();
  });

  it("asks nothing and offers no preferences when analytics is not configured", () => {
    // arrange
    renderSite({ analytics: "not-configured", entry: "/" });

    // act
    waitUntilIdle();

    // assert
    expect(queryNotice()).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Analytics preferences" }),
    ).not.toBeInTheDocument();
    expect(legalItemNames()).toEqual(["Privacy Policy", "Terms & Conditions"]);
  });

  it.each([
    {
      answer: "declined five months ago",
      arrange: () =>
        storeRecordingAnswer("declined", new Date(Date.now() - 150 * DAY_MS)),
      asks: false,
    },
    {
      answer: "declined seven months ago",
      arrange: () =>
        storeRecordingAnswer("declined", new Date(Date.now() - 217 * DAY_MS)),
      asks: true,
    },
    {
      answer: "has an unreadable answer",
      arrange: () => localStorage.setItem(RECORDING_ANSWER_STORAGE_KEY, "no"),
      asks: true,
    },
  ])(
    "asks a visitor who $answer: $asks",
    ({ arrange: arrangeAnswer, asks }) => {
      // arrange
      arrangeAnswer();
      renderSite({ entry: "/pricing" });

      // act
      waitUntilIdle();

      // assert
      expect(queryNotice() !== null).toBe(asks);
    },
  );

  it("stops asking when the visitor answers in another tab", () => {
    // arrange
    renderSite({ entry: "/pricing" });
    waitUntilIdle();

    // act
    storeRecordingAnswer("declined", new Date());
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: RECORDING_ANSWER_STORAGE_KEY }),
      );
    });

    // assert
    expect(queryNotice()).not.toBeInTheDocument();
  });

  it("keeps the same notice between recordable pages and hides it on other pages", async () => {
    // arrange
    const router = renderSite({ entry: "/" });
    waitUntilIdle();
    const noticeOnLanding = getNotice();

    // act
    await act(() => router.navigate("/pricing"));
    const noticeOnPricing = queryNotice();
    await act(() => router.navigate("/select-bundle"));
    const noticeOnPlanSelection = queryNotice();
    await act(() => router.navigate("/pricing"));

    // assert
    expect(noticeOnPricing).toBe(noticeOnLanding);
    expect(noticeOnPlanSelection).not.toBeInTheDocument();
    expect(noticeText()).toBe(FIRST_ASK);
  });
});

describe("recording notice: answering the first ask", () => {
  it("remembers that the visitor accepted and loads the recorder", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/" });
    waitUntilIdle();

    // act
    await user.click(screen.getByRole("button", { name: "Accept" }));
    sendPageViewAndWaitUntilIdle();

    // assert
    expect(readRecordingAnswer(new Date())).toBe("allowed");
    expect(queryNotice()).not.toBeInTheDocument();
    const [script, ...others] = recorderScripts();
    expect(others).toEqual([]);
    expect(script?.getAttribute("src")).toBe(CONFIG.recorderSrc);
    expect(script?.dataset.websiteId).toBe(CONFIG.websiteId);
  });

  it("remembers that the visitor declined and loads no recorder", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/" });
    waitUntilIdle();

    // act
    await user.click(screen.getByRole("button", { name: "No thanks" }));
    sendPageViewAndWaitUntilIdle();

    // assert
    expect(readRecordingAnswer(new Date())).toBe("declined");
    expect(queryNotice()).not.toBeInTheDocument();
    expect(recorderScripts()).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("honours an accepted answer on this page when the browser cannot store it", async () => {
    // arrange
    const user = setupUser();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.");
    });
    const router = renderSite({ entry: "/" });
    waitUntilIdle();

    // act
    await user.click(screen.getByRole("button", { name: "Accept" }));
    sendPageViewAndWaitUntilIdle();
    await act(() => router.navigate("/pricing"));

    // assert
    expect(readRecordingAnswer(new Date())).toBeNull();
    expect(queryNotice()).not.toBeInTheDocument();
    expect(recorderScripts()).toHaveLength(1);
  });

  it("lets the visitor turn off what the browser could not store", async () => {
    // arrange
    const user = setupUser();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.");
    });
    renderSite({ entry: "/" });
    waitUntilIdle();
    await user.click(screen.getByRole("button", { name: "Accept" }));
    sendPageViewAndWaitUntilIdle();

    // act
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );
    const reopenedNotice = noticeText();
    await user.click(screen.getByRole("button", { name: "Turn off" }));

    // assert
    expect(reopenedNotice).toBe(ACCEPTED);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("recording notice: reopened from the footer", () => {
  it("offers Analytics preferences as the last legal item", () => {
    // act
    renderSite({ entry: "/select-bundle" });

    // assert
    expect(legalItemNames()).toEqual([
      "Privacy Policy",
      "Terms & Conditions",
      "Analytics preferences",
    ]);
  });

  it("gives Analytics preferences the look and the reach of the links beside it", () => {
    // act
    renderSite({ entry: "/select-bundle" });

    // assert
    const control = screen.getByRole("button", {
      name: "Analytics preferences",
    });
    const termsLink = screen.getByRole("link", { name: "Terms & Conditions" });
    expect(control).toHaveClass(...termsLink.className.split(" "), "text-sm");
    expect(termsLink).toHaveClass("min-h-12");
    expect(screen.getByRole("navigation", { name: "Legal" })).toHaveClass(
      "text-sm",
    );
  });

  it("states that the visitor accepted and offers to turn it off", async () => {
    // arrange
    const user = setupUser();
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entry: "/pricing" });
    waitUntilIdle();
    const noticeBeforeReopening = queryNotice();

    // act
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // assert
    expect(noticeBeforeReopening).not.toBeInTheDocument();
    expect(noticeText()).toBe(ACCEPTED);
    expect(buttonNamesOf(getNotice())).toEqual(["Turn off", "Close"]);
  });

  it("reloads the page to end the recording when the visitor turns it off", async () => {
    // arrange
    const user = setupUser();
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entry: "/pricing" });
    startRecording();
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Turn off" }));

    // assert
    expect(readRecordingAnswer(new Date())).toBe("declined");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("hides the notice without a reload when nothing is recording", async () => {
    // arrange
    const user = setupUser();
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entry: "/select-bundle" });
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Turn off" }));

    // assert
    expect(readRecordingAnswer(new Date())).toBe("declined");
    expect(queryNotice()).not.toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it("loads no recorder that was still waiting when the visitor turned it off", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/pricing" });
    waitUntilIdle();
    await user.click(screen.getByRole("button", { name: "Accept" }));
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Turn off" }));
    sendPageViewAndWaitUntilIdle();

    // assert
    expect(recorderScripts()).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("changes nothing when the visitor closes it", async () => {
    // arrange
    const user = setupUser();
    storeRecordingAnswer("allowed", new Date(Date.now() - DAY_MS));
    const storedBefore = localStorage.getItem(RECORDING_ANSWER_STORAGE_KEY);
    renderSite({ entry: "/pricing" });
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Close" }));

    // assert
    expect(queryNotice()).not.toBeInTheDocument();
    expect(localStorage.getItem(RECORDING_ANSWER_STORAGE_KEY)).toBe(
      storedBefore,
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it("states that the visitor declined and records nothing on a page that is not recordable when she accepts", async () => {
    // arrange
    const user = setupUser();
    storeRecordingAnswer("declined", new Date());
    renderSite({ entry: "/select-bundle" });
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );
    const reopenedNotice = noticeText();
    const reopenedButtons = buttonNamesOf(getNotice());

    // act
    await user.click(screen.getByRole("button", { name: "Accept" }));
    sendPageViewAndWaitUntilIdle();

    // assert
    expect(reopenedNotice).toBe(DECLINED);
    expect(reopenedButtons).toEqual(["Accept", "Close"]);
    expect(readRecordingAnswer(new Date())).toBe("allowed");
    expect(queryNotice()).not.toBeInTheDocument();
    expect(recorderScripts()).toEqual([]);
  });

  it("loads the recorder when a visitor who declined accepts on a recordable page", async () => {
    // arrange
    const user = setupUser();
    storeRecordingAnswer("declined", new Date());
    renderSite({ entry: "/pricing" });
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Accept" }));
    sendPageViewAndWaitUntilIdle();

    // assert
    expect(recorderScripts()).toHaveLength(1);
  });

  it("asks the first question when the visitor has not answered, on any page with the footer", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/select-bundle" });

    // act
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // assert
    expect(noticeText()).toBe(FIRST_ASK);
    expect(buttonNamesOf(getNotice())).toEqual(["Accept", "No thanks"]);
  });

  it("states the answer given in another tab since this page loaded", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/pricing" });
    waitUntilIdle();
    storeRecordingAnswer("allowed", new Date());

    // act
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );
    const reopenedNotice = noticeText();
    await user.click(screen.getByRole("button", { name: "Close" }));

    // assert
    expect(reopenedNotice).toBe(ACCEPTED);
    expect(queryNotice()).not.toBeInTheDocument();
  });
});

describe("recording notice: wording", () => {
  it.each([
    { arrange: () => undefined, state: "unanswered" },
    {
      arrange: () => storeRecordingAnswer("allowed", new Date()),
      state: "accepted",
    },
    {
      arrange: () => storeRecordingAnswer("declined", new Date()),
      state: "declined",
    },
  ])(
    "never says recording to a visitor whose answer is $state",
    async ({ arrange: arrangeAnswer }) => {
      // arrange
      const user = setupUser();
      arrangeAnswer();
      renderSite({ entry: "/pricing" });

      // act
      await user.click(
        screen.getByRole("button", { name: "Analytics preferences" }),
      );

      // assert
      const heardOrRead = [
        getNotice().textContent,
        getNotice().getAttribute("aria-label"),
        ...legalItemNames(),
      ];
      expect(heardOrRead.join(" ")).not.toMatch(/record/i);
    },
  );
});

describe("recording notice: keyboard and screen readers", () => {
  it("is a labelled region right after the footer", () => {
    // arrange
    renderSite({ entry: "/" });

    // act
    waitUntilIdle();

    // assert
    const footer = screen.getByRole("contentinfo");
    expect(footer.parentElement?.nextElementSibling).toBe(getNotice());
  });

  it("announces its text in a status region that was there, empty, before it appeared", () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    renderSite({ entry: "/" });
    const status = screen.getByRole("status");
    const announcedOnLoad = status.textContent;

    // act
    waitUntilIdle();
    const announcedWhileWaiting = status.textContent;
    scrollThePageBy(CARD_HEIGHT);

    // assert
    expect(announcedOnLoad).toBe("");
    expect(announcedWhileWaiting).toBe("");
    expect(screen.getAllByRole("status")).toEqual([status]);
    expect(`${status.textContent} Privacy Policy`).toBe(FIRST_ASK);
  });

  it("empties the status region when the notice goes", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/" });
    waitUntilIdle();

    // act
    await user.click(screen.getByRole("button", { name: "No thanks" }));

    // assert
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("leaves the focus where it was when it appears", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/" });
    await user.tab();
    const focusedBeforeTheNotice = document.activeElement;

    // act
    waitUntilIdle();

    // assert
    expect(getNotice()).toBeVisible();
    expect(focusedBeforeTheNotice).toBe(
      screen.getByRole("link", { name: "Read more" }),
    );
    expect(document.activeElement).toBe(focusedBeforeTheNotice);
  });

  it("is reached by Tab right after the footer, link first and then both buttons", async () => {
    // arrange
    const user = setupUser();
    renderSite({ entry: "/" });
    waitUntilIdle();
    screen.getByRole("button", { name: "Analytics preferences" }).focus();

    // act
    await user.tab();
    const first = document.activeElement;
    await user.tab();
    const second = document.activeElement;
    await user.tab();
    const third = document.activeElement;

    // assert
    const notice = within(getNotice());
    expect(first).toBe(notice.getByRole("link", { name: "Privacy Policy" }));
    expect(second).toBe(notice.getByRole("button", { name: "Accept" }));
    expect(third).toBe(notice.getByRole("button", { name: "No thanks" }));
  });

  it.each([
    { answer: "allowed", button: "Accept", key: "{Enter}" },
    { answer: "allowed", button: "Accept", key: " " },
    { answer: "declined", button: "No thanks", key: "{Enter}" },
    { answer: "declined", button: "No thanks", key: " " },
  ])(
    "answers $answer when '$key' is pressed on $button",
    async ({ answer, button, key }) => {
      // arrange
      const user = setupUser();
      renderSite({ entry: "/" });
      waitUntilIdle();
      screen.getByRole("button", { name: button }).focus();

      // act
      await user.keyboard(key);

      // assert
      expect(readRecordingAnswer(new Date())).toBe(answer);
      expect(queryNotice()).not.toBeInTheDocument();
    },
  );

  it("gives both answers of the first ask the same button", () => {
    // arrange
    renderSite({ entry: "/" });

    // act
    waitUntilIdle();

    // assert
    const accept = screen.getByRole("button", { name: "Accept" });
    const noThanks = screen.getByRole("button", { name: "No thanks" });
    expect(accept.className).toBe(noThanks.className);
    expect(accept.tagName).toBe(noThanks.tagName);
    expect(accept.parentElement).toBe(noThanks.parentElement);
  });

  it.each(["Close", "Turn off"])(
    "returns the focus to Analytics preferences when %s is pressed from the keyboard",
    async (button) => {
      // arrange
      const user = setupUser();
      storeRecordingAnswer("allowed", new Date());
      renderSite({ entry: "/select-bundle" });
      const control = screen.getByRole("button", {
        name: "Analytics preferences",
      });
      control.focus();
      await user.keyboard("{Enter}");
      const focusedAfterOpening = document.activeElement;
      screen.getByRole("button", { name: button }).focus();

      // act
      await user.keyboard("{Enter}");

      // assert
      expect(focusedAfterOpening).toBe(control);
      expect(queryNotice()).not.toBeInTheDocument();
      expect(document.activeElement).toBe(control);
    },
  );

  it("leaves the focus alone when the notice is closed without having it", async () => {
    // arrange
    const user = setupUser();
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entry: "/select-bundle" });
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );
    const readMore = screen.getByRole("link", { name: "Read more" });
    readMore.focus();

    // act
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // assert
    expect(queryNotice()).not.toBeInTheDocument();
    expect(document.activeElement).toBe(readMore);
  });
});

describe("recording notice: waiting below the hero video controls on a phone", () => {
  it("waits on the landing page until the controls are clear of where the card goes", () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    renderSite({ entry: "/" });

    // act
    waitUntilIdle();
    const noticeAtTheTop = queryNotice();
    scrollThePageBy(CARD_HEIGHT - 1);
    const noticeJustBeforeTheLine = queryNotice();
    scrollThePageBy(1);

    // assert
    expect(noticeAtTheTop).not.toBeInTheDocument();
    expect(noticeJustBeforeTheLine).not.toBeInTheDocument();
    expect(noticeText()).toBe(FIRST_ASK);
  });

  it("stays once shown when the visitor scrolls back to the top", () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    renderSite({ entry: "/" });
    waitUntilIdle();
    scrollThePageBy(CARD_HEIGHT);

    // act
    scrollThePageBy(-CARD_HEIGHT);

    // assert
    expect(getNotice()).toBeVisible();
  });

  it("shows at once on a landing page that loaded already scrolled past the controls", () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = -900;
    renderSite({ entry: "/" });

    // act
    waitUntilIdle();

    // assert
    expect(getNotice()).toBeVisible();
  });

  it.each([
    { entry: "/" as const, width: 768 },
    { entry: "/pricing" as const, width: 320 },
  ])("does not wait on $entry at $width px", ({ entry, width }) => {
    // arrange
    page.width = width;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    renderSite({ entry });

    // act
    waitUntilIdle();

    // assert
    expect(getNotice()).toBeVisible();
  });

  it("stops waiting when the visitor moves on to a page without the hero", async () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    const router = renderSite({ entry: "/" });
    waitUntilIdle();
    const noticeOnLanding = queryNotice();

    // act
    await act(() => router.navigate("/pricing"));

    // assert
    expect(noticeOnLanding).not.toBeInTheDocument();
    expect(getNotice()).toBeVisible();
  });

  it("waits again, still mounted, when a visitor who saw it far down another page arrives on the landing page", async () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = -900;
    const router = renderSite({ entry: "/pricing" });
    waitUntilIdle();
    const noticeOnPricing = getNotice();

    // act
    await act(() => router.navigate("/"));
    const noticeOnArrival = queryNotice();
    const clearanceOnArrival = pageClearance();
    scrollThePageBy(CARD_HEIGHT);

    // assert
    expect(noticeOnArrival).not.toBeInTheDocument();
    expect(clearanceOnArrival).toEqual({ footer: "", scrollPadding: "" });
    expect(getNotice()).toBe(noticeOnPricing);
  });

  it("waits on every arrival on the landing page, not only the first", async () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    const router = renderSite({ entry: "/" });
    waitUntilIdle();
    scrollThePageBy(CARD_HEIGHT);
    await act(() => router.navigate("/pricing"));
    const isShownOnPricing = queryNotice() !== null;

    // act
    await act(() => router.navigate("/"));

    // assert
    expect(isShownOnPricing).toBe(true);
    expect(queryNotice()).not.toBeInTheDocument();
  });

  it("stays in view on arriving on the landing page from 768 px", async () => {
    // arrange
    page.width = 768;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    const router = renderSite({ entry: "/pricing" });
    waitUntilIdle();
    const noticeOnPricing = getNotice();

    // act
    await act(() => router.navigate("/"));

    // assert
    expect(getNotice()).toBe(noticeOnPricing);
    expect(getNotice()).toBeVisible();
  });

  it("does not wait when it is opened from the footer", async () => {
    // arrange
    const user = setupUser();
    page.width = 320;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    renderSite({ entry: "/" });
    waitUntilIdle();
    const noticeBeforeOpening = queryNotice();

    // act
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // assert
    expect(noticeBeforeOpening).not.toBeInTheDocument();
    expect(noticeText()).toBe(FIRST_ASK);
  });

  it("keeps the page's bottom free only once the notice shows", () => {
    // arrange
    page.width = 320;
    page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    renderSite({ entry: "/" });

    // act
    waitUntilIdle();
    const clearanceWhileWaiting = pageClearance();
    scrollThePageBy(CARD_HEIGHT);

    // assert
    expect(clearanceWhileWaiting).toEqual({ footer: "", scrollPadding: "" });
    expect(pageClearance()).toEqual({
      footer: CLEARANCE,
      scrollPadding: CLEARANCE,
    });
  });
});

describe("recording notice: keeping the page clear of the card", () => {
  it.each([320, 768, 1024, 1279])(
    "gives the footer and the page's scroll padding the card's height and gap at %i px",
    (width) => {
      // arrange
      page.width = width;
      renderSite({ entry: "/pricing" });

      // act
      waitUntilIdle();

      // assert
      expect(pageClearance()).toEqual({
        footer: CLEARANCE,
        scrollPadding: CLEARANCE,
      });
    },
  );

  it("leaves the page as it is from 1280 px", () => {
    // arrange
    page.width = 1280;
    renderSite({ entry: "/pricing" });

    // act
    waitUntilIdle();

    // assert
    expect(getNotice()).toBeVisible();
    expect(pageClearance()).toEqual({ footer: "", scrollPadding: "" });
  });

  it("gives the space back when the notice goes", async () => {
    // arrange
    const user = setupUser();
    page.width = 320;
    renderSite({ entry: "/pricing" });
    waitUntilIdle();

    // act
    await user.click(screen.getByRole("button", { name: "No thanks" }));

    // assert
    expect(pageClearance()).toEqual({ footer: "", scrollPadding: "" });
  });

  it("scrolls just enough to keep the legal links above the card when it is reopened below 1280 px", async () => {
    // arrange
    const user = setupUser();
    page.width = 1279;
    page.footerControlBottom = CARD_TOP + 122;
    storeRecordingAnswer("allowed", new Date());
    renderSite({ entry: "/pricing" });

    // act
    await user.click(
      screen.getByRole("button", { name: "Analytics preferences" }),
    );

    // assert
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({
      behavior: "instant",
      top: 122,
    });
  });

  it.each([
    { footerControlBottom: CARD_TOP, reason: "already above it", width: 320 },
    { footerControlBottom: CARD_TOP + 122, reason: "wide", width: 1280 },
  ])(
    "does not scroll when the legal links are $reason",
    async ({ footerControlBottom, width }) => {
      // arrange
      const user = setupUser();
      page.width = width;
      page.footerControlBottom = footerControlBottom;
      storeRecordingAnswer("allowed", new Date());
      renderSite({ entry: "/pricing" });

      // act
      await user.click(
        screen.getByRole("button", { name: "Analytics preferences" }),
      );

      // assert
      expect(getNotice()).toBeVisible();
      expect(scrollBy).not.toHaveBeenCalled();
    },
  );
});

function renderSite(options: {
  analytics?: SiteAnalytics;
  entry: "/" | "/pricing" | "/select-bundle";
}) {
  const shell =
    options.analytics === "not-configured" ? (
      <PublicSite />
    ) : (
      <RecordingPreferencesProvider>
        <PublicSite />
        <RecordingNotice config={CONFIG} />
        <ScrollResetOnArrival />
      </RecordingPreferencesProvider>
    );
  const router = createMemoryRouter(
    [
      {
        children: [
          {
            element: (
              <>
                <h1>Landing</h1>
                <div data-hero-video-controls />
              </>
            ),
            path: "/",
          },
          { element: <h1>Pricing</h1>, path: "/pricing" },
          { element: <h1>Plan selection</h1>, path: "/select-bundle" },
        ],
        element: shell,
      },
    ],
    { initialEntries: [options.entry] },
  );

  render(<RouterProvider router={router} />);

  return router;
}

// Stands in for the router's ScrollRestoration, which the root renders after
// the shell: it moves an arrival to the top of the page in a layout effect.
function ScrollResetOnArrival() {
  const { key: visit } = useLocation();
  const firstVisit = useRef(visit);

  useLayoutEffect(() => {
    if (visit !== firstVisit.current) {
      page.heroControlsBottom = HERO_CONTROLS_BOTTOM_BEFORE_SCROLLING;
    }
  }, [visit]);

  return null;
}

function PublicSite() {
  return (
    <div>
      <main>
        <Outlet />
        <a href="/blog">Read more</a>
      </main>
      <PublicFooter />
    </div>
  );
}

function setupUser() {
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

function viewportMatches(query: string): boolean {
  const narrowerThan = /width < ([\d.]+)em/.exec(query);
  const atLeast = /min-width: ([\d.]+)em/.exec(query);

  if (narrowerThan !== null) {
    return page.width < Number(narrowerThan[1]) * PIXELS_PER_EM;
  }

  return atLeast !== null && page.width >= Number(atLeast[1]) * PIXELS_PER_EM;
}

function boxOnThePage(element: Element): DOMRect {
  if (element.matches("[data-hero-video-controls]")) {
    return boxBetween(page.heroControlsBottom - 48, page.heroControlsBottom);
  }

  if (element.getAttribute("aria-label") === "Optional analytics") {
    return boxBetween(CARD_TOP, CARD_TOP + CARD_HEIGHT);
  }

  if (element.textContent === "Analytics preferences") {
    return boxBetween(page.footerControlBottom - 48, page.footerControlBottom);
  }

  return boxBetween(0, 0);
}

function boxBetween(top: number, bottom: number): DOMRect {
  return { bottom, height: bottom - top, top } as DOMRect;
}

function scrollThePageBy(distance: number) {
  page.heroControlsBottom -= distance;
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}

function waitUntilIdle() {
  act(() => {
    vi.advanceTimersByTime(2000);
  });
}

function sendPageViewAndWaitUntilIdle() {
  notePageViewSent();
  waitUntilIdle();
}

function startRecording() {
  appendRecorderScript({
    src: CONFIG.recorderSrc,
    websiteId: CONFIG.websiteId,
  });
}

function recorderScripts(): HTMLScriptElement[] {
  return Array.from(document.head.querySelectorAll("script"));
}

function queryNotice() {
  return screen.queryByRole("region", { name: "Optional analytics" });
}

function getNotice() {
  return screen.getByRole("region", { name: "Optional analytics" });
}

function noticeText() {
  return within(getNotice()).getByRole("paragraph").textContent;
}

function buttonNamesOf(container: HTMLElement) {
  return within(container)
    .getAllByRole("button")
    .map((button) => button.textContent);
}

function legalItemNames() {
  return Array.from(
    screen.getByRole("navigation", { name: "Legal" }).children,
    (item) => item.textContent,
  );
}

function pageClearance() {
  const { style } = document.documentElement;

  return {
    footer: style.getPropertyValue(CLEARANCE_PROPERTY),
    scrollPadding: style.scrollPaddingBottom,
  };
}
