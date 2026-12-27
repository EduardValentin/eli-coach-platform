// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  configure,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { PropsWithChildren } from "react";
import {
  createMemoryRouter,
  RouterProvider,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// The shell composes Clerk's SignInButton / SignOutButton, which wire an onClick
// into a live Clerk instance this suite has no reason to stand up.
vi.mock("@clerk/react-router", () => ({
  SignInButton: ({ children }: PropsWithChildren) => children,
  SignOutButton: ({ children }: PropsWithChildren) => children,
}));

vi.mock("~/bounded-contexts/sales/waitlist/ui/public/confetti", () => ({
  launchWaitlistConfetti: vi.fn(),
}));

import { COACHING_BUNDLES } from "~/bounded-contexts/sales/subscriptions/domain/coaching-bundle";
import { presentBundleCards } from "~/bounded-contexts/sales/subscriptions/public/bundle-cards";
import {
  clientAction as waitlistClientAction,
  clientLoader as waitlistClientLoader,
  shouldRevalidate as waitlistShouldRevalidate,
} from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/waitlist";
import type { WaitlistSnapshot } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { WAITLIST_API_PATH } from "~/bounded-contexts/sales/waitlist/ui/public/api-client";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import {
  frameworkModeAction,
  frameworkModeLoader,
} from "~/composition-root/test-support/framework-mode-action";
import HomeRoute from "~/surfaces/public-site/pages/home/home";
import PricingRoute from "~/surfaces/public-site/pages/pricing/pricing";
import { ErrorBoundary as RootErrorBoundary } from "~/root";

import PublicLayoutRoute, { shouldRevalidate } from "./layout";
import type { PublicLayoutLoaderData } from "./layout.server";

// The whole page renders here, so a loaded machine can outlast the default second.
configure({ asyncUtilTimeout: 5_000 });

const server = setupServer();
const REREAD_INTERVAL_MS = 30_000;
const SERVED_BASE_PATH = "/eli-coach-platform";

type WaitlistAnswer = "good" | "unavailable" | "unreachable";

const waitlistState: {
  answer: WaitlistAnswer;
  enabled: boolean;
  remaining: number;
} = { answer: "good", enabled: true, remaining: 10 };

const reads = { waitlistAnswers: 0, root: 0, shell: 0, waitlist: 0 };
const realSetInterval = globalThis.setInterval;
const realClearInterval = globalThis.clearInterval;
type IntervalHandle = Parameters<typeof clearInterval>[0];
const rereadTimers = new Map<IntervalHandle, () => void>();
let heldRead: { release: () => void; wait: Promise<void> } | null = null;
let visibility: DocumentVisibilityState = "visible";

class ResizeObserverStub {
  disconnect() {}
  observe() {}
  unobserve() {}
}

class IntersectionObserverStub {
  disconnect() {}
  observe() {}
  takeRecords() {
    return [];
  }
  unobserve() {}
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  rereadTimers.clear();
  // jsdom paints animation frames with setInterval, so only the re-read's own
  // interval is taken over; every other timer keeps running for real.
  vi.spyOn(globalThis, "setInterval").mockImplementation(
    (handler: () => void, delay?: number) => {
      const timer = realSetInterval(handler, delay);

      if (delay === REREAD_INTERVAL_MS) {
        // The real timer only gives the hook a genuine handle; the re-read is taken over below.
        realClearInterval(timer);
        rereadTimers.set(timer, handler);
      }

      return timer;
    },
  );
  vi.spyOn(globalThis, "clearInterval").mockImplementation((timer) => {
    if (timer === undefined || !rereadTimers.delete(timer)) {
      realClearInterval(timer);
    }
  });
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);
  waitlistState.answer = "good";
  waitlistState.enabled = true;
  waitlistState.remaining = 10;
  reads.waitlistAnswers = 0;
  reads.root = 0;
  reads.shell = 0;
  reads.waitlist = 0;
  heldRead = null;
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  Object.defineProperty(window, "scrollY", { configurable: true, value: 480 });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
  server.use(
    http.get(`*${WAITLIST_API_PATH}`, async () => {
      const { answer, remaining } = waitlistState;
      const hold = heldRead;
      heldRead = null;
      reads.waitlist += 1;

      if (hold !== null) {
        await hold.wait;
      }

      reads.waitlistAnswers += 1;

      if (answer === "unavailable") {
        return new HttpResponse(null, { status: 503 });
      }

      if (answer === "unreachable") {
        return HttpResponse.error();
      }

      return HttpResponse.json(snapshotOf(remaining));
    }),
    http.post(`*${WAITLIST_API_PATH}`, () =>
      HttpResponse.json({ success: true }, { status: 201 }),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  server.resetHandlers();
  Reflect.deleteProperty(document, "visibilityState");
  Reflect.deleteProperty(window, "scrollY");
  document.documentElement.removeAttribute("data-app-base-path");
});

afterAll(() => {
  server.close();
});

describe("public shell waitlist re-read", () => {
  it("shows the new number in the hero after 30 seconds, without a navigation", async () => {
    // arrange
    renderPublicSite();
    await settled();
    await counterShows(10);

    // act
    waitlistState.remaining = 7;
    await tick();

    // assert
    await counterShows(7);
  });

  it("makes no request while the page is hidden and one at once when it is visible again", async () => {
    // arrange
    renderPublicSite();
    await settled();
    const readsAfterLoad = reads.waitlist;

    // act
    changeVisibility("hidden");
    await tick();
    await tick();
    await tick();

    // assert
    expect(reads.waitlist).toBe(readsAfterLoad);

    waitlistState.remaining = 4;
    changeVisibility("visible");

    await counterShows(4);
    expect(reads.waitlist).toBe(readsAfterLoad + 1);
  });

  it("moves the hero and the footer to the closed presentation when the last spot is taken elsewhere", async () => {
    // arrange
    renderPublicSite();
    await settled();

    // act
    waitlistState.remaining = 0;
    await tick();

    // assert
    expect(await screen.findByText("This round is full")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "This round filled up fast." }),
    ).toBeInTheDocument();
  });

  it("leaves the hero and the footer as they were when a re-read fails", async () => {
    // arrange
    renderPublicSite();
    await settled();

    // act
    waitlistState.answer = "unavailable";
    waitlistState.remaining = 0;
    await tick();

    // assert
    await waitFor(() => expect(reads.waitlistAnswers).toBe(1));
    await counterShows(10);
    expect(screen.queryByText("This round is full")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Don't miss your spot" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/unexpected application error/i)).toBeNull();

    waitlistState.answer = "good";
    await tick();

    expect(await screen.findByText("This round is full")).toBeInTheDocument();
  });

  it("keeps the typed text and the focused field through a re-read", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    renderPublicSite();
    await settled();
    const field = heroEmailField();
    await user.type(field, "eli@example.com");

    // act
    waitlistState.remaining = 6;
    await tick();

    // assert
    await counterShows(6);
    expect(heroEmailField()).toBe(field);
    expect(field).toHaveValue("eli@example.com");
    expect(field).toHaveFocus();
  });

  it("keeps the success message through a re-read", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    renderPublicSite();
    await settled();
    await submitHeroEmail(user);
    const message = await screen.findByText("One more step.");

    // act
    waitlistState.remaining = 6;
    await tick();

    // assert
    await counterShows(6);
    expect(screen.getByText("One more step.")).toBe(message);
  });

  it("changes only the subtitle, the eyebrow and the counter when a re-read closes the round under a typed email", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    const scrollTo = vi.spyOn(window, "scrollTo");
    renderPublicSite();
    await settled();
    const field = heroEmailField();
    const heading = screen.getByRole("heading", { level: 1 });
    await user.type(field, "eli@example.com");

    // act
    waitlistState.remaining = 0;
    await tick();

    // assert
    expect(await screen.findByText("This round is full")).toBeInTheDocument();
    expect(counter()).toBeNull();
    expect(heroEmailField()).toBe(field);
    expect(field).toHaveValue("eli@example.com");
    expect(field).toHaveFocus();
    expect(screen.getByRole("heading", { level: 1 })).toBe(heading);
    expect(window.scrollY).toBe(480);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("changes only the subtitle, the eyebrow and the counter when a re-read closes the round under the success message", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    const scrollTo = vi.spyOn(window, "scrollTo");
    renderPublicSite();
    await settled();
    await submitHeroEmail(user);
    const message = await screen.findByText("One more step.");
    const heading = screen.getByRole("heading", { level: 1 });
    const focused = document.activeElement;

    // act
    waitlistState.remaining = 0;
    await tick();

    // assert
    expect(await screen.findByText("This round is full")).toBeInTheDocument();
    expect(counter()).toBeNull();
    expect(screen.getByText("One more step.")).toBe(message);
    expect(screen.getByRole("heading", { level: 1 })).toBe(heading);
    expect(document.activeElement).toBe(focused);
    expect(window.scrollY).toBe(480);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("makes no periodic request on the pricing page", async () => {
    // arrange
    renderPublicSite("/pricing");
    await settled();

    // act
    await tick();
    await tick();
    await tick();

    // assert
    expect(reads.waitlist).toBe(0);
  });

  it("asks only for the waitlist on a re-read", async () => {
    // arrange
    renderPublicSite();
    await settled();
    const rootReadsAfterLoad = reads.root;
    const shellReadsAfterLoad = reads.shell;

    // act
    await tick();
    await tick();

    // assert
    await waitFor(() => expect(reads.waitlistAnswers).toBe(2));
    expect(reads.root).toBe(rootReadsAfterLoad);
    expect(reads.shell).toBe(shellReadsAfterLoad);
    expect(reads.waitlist).toBe(2);
  });

  it("keeps the number from an earlier re-read when a later one fails", async () => {
    // arrange
    renderPublicSite();
    await settled();
    waitlistState.remaining = 7;
    await tick();
    await counterShows(7);

    // act
    waitlistState.answer = "unreachable";
    waitlistState.remaining = 0;
    await tick();

    // assert
    await waitFor(() => expect(reads.waitlistAnswers).toBe(2));
    await counterShows(7);
    expect(
      screen.queryByRole("heading", { name: "Something went wrong" }),
    ).toBeNull();
  });

  it("shows what the shell read on return after a visit to the pricing page", async () => {
    // arrange
    const router = renderPublicSite();
    await settled();
    waitlistState.remaining = 7;
    await tick();
    await counterShows(7);

    // act
    waitlistState.remaining = 5;
    await act(() => router.navigate("/pricing"));
    await act(() => router.navigate("/"));

    // assert
    await counterShows(5);
  });

  it("makes no waitlist read when the visitor signs up", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    renderPublicSite();
    await settled();
    const readsAfterLoad = reads.waitlist;

    // act
    waitlistState.remaining = 3;
    await submitHeroEmail(user);

    // assert
    expect(await screen.findByText("One more step.")).toBeInTheDocument();
    expect(reads.waitlist).toBe(readsAfterLoad);
    await counterShows(10);
  });

  it("re-reads on a site served under a base path", async () => {
    // arrange
    document.documentElement.setAttribute(
      "data-app-base-path",
      SERVED_BASE_PATH,
    );
    renderPublicSite(SERVED_BASE_PATH, SERVED_BASE_PATH);
    await settled();

    // act
    waitlistState.remaining = 7;
    await tick();

    // assert
    await counterShows(7);
  });

  it("shows only the latest answer when a slow read is overtaken", async () => {
    // arrange
    renderPublicSite();
    await settled();
    waitlistState.remaining = 8;
    const slowRead = holdNextRead();
    await tick();
    await waitFor(() => expect(reads.waitlist).toBe(1));

    // act
    waitlistState.remaining = 6;
    await tick();
    await counterShows(6);
    slowRead.release();

    // assert
    await waitFor(() => expect(reads.waitlistAnswers).toBe(2));
    await counterShows(6);
  });

  it("stops reading once a re-read turns waiting-list mode off", async () => {
    // arrange
    renderPublicSite();
    await settled();

    // act
    waitlistState.enabled = false;
    await tick();

    // assert
    expect(
      await screen.findByRole("link", { name: "See coaching plans" }),
    ).toBeInTheDocument();
    await tick();
    await tick();
    await tick();
    expect(reads.waitlist).toBe(1);
  });

  it("discards a re-read that was requested before the shell read again and answered after it", async () => {
    // arrange
    const router = renderPublicSite();
    await settled();
    waitlistState.remaining = 8;
    const slowRead = holdNextRead();
    await tick();
    await waitFor(() => expect(reads.waitlist).toBe(1));

    // act
    waitlistState.remaining = 5;
    await act(() => router.navigate("/pricing"));
    await act(() => router.navigate("/"));
    await counterShows(5);
    slowRead.release();

    // assert
    await waitFor(() => expect(reads.waitlistAnswers).toBe(1));
    await counterShows(5);
  });
});

async function tick() {
  await act(async () => {
    for (const handler of [...rereadTimers.values()]) {
      handler();
    }
  });
}

async function settled() {
  await screen.findByRole("heading", { level: 1 });
}

function changeVisibility(next: DocumentVisibilityState) {
  visibility = next;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function holdNextRead() {
  let release = () => {};
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });

  heldRead = { release, wait };

  return { release };
}

function counter() {
  return (
    screen
      .queryAllByRole("status")
      .find((status) => /spots? left/.test(status.textContent ?? "")) ?? null
  );
}

async function counterShows(remaining: number) {
  await waitFor(() =>
    expect(counter()).toHaveTextContent(`${remaining} spots left`),
  );
}

function heroEmailField() {
  return screen.getAllByRole("textbox", { name: "Email address" })[0]!;
}

async function submitHeroEmail(user: ReturnType<typeof userEvent.setup>) {
  const field = heroEmailField();

  await user.type(field, "eli@example.com");
  await user.click(
    within(field.closest("form")!).getByRole("button", { name: /\S/ }),
  );
  await screen.findByText("One more step.");
}

function snapshotOf(remaining: number): WaitlistSnapshot {
  return {
    enabled: waitlistState.enabled,
    offer: { campaignSlug: "all-bundles-launch-1", plan: "all-bundles" },
    reducedPricingPlaces: { remaining, total: 10 },
  };
}

function readRoot() {
  reads.root += 1;

  return { clerkState: {} };
}

function readShell(): PublicLayoutLoaderData {
  reads.shell += 1;

  return {
    botDetection: { provider: "static", token: "XXXX.DUMMY.TOKEN.XXXX" },
    session: { kind: "anonymous" },
    savedStoreCurrency: null,
    storePath: "/store",
    visitorAnalytics: null,
    waitlist: presentWaitlist(snapshotOf(waitlistState.remaining)),
  };
}

function readPricing() {
  return {
    cards: presentBundleCards(COACHING_BUNDLES, "regular"),
    waitlist: presentWaitlist(snapshotOf(waitlistState.remaining)),
  };
}

const offeredAsTheFrameworkOffers = (args: ShouldRevalidateFunctionArgs) =>
  shouldRevalidate({ ...args, defaultShouldRevalidate: true });

function renderPublicSite(entry = "/", basename?: string) {
  const router = createMemoryRouter(
    [
      {
        children: [
          {
            action: frameworkModeAction(waitlistClientAction),
            loader: frameworkModeLoader(waitlistClientLoader),
            path: WAITLIST_API_PATH,
            shouldRevalidate: waitlistShouldRevalidate,
          },
          {
            children: [
              { Component: HomeRoute, index: true },
              {
                Component: PricingRoute,
                loader: readPricing,
                path: "pricing",
              },
            ],
            Component: PublicLayoutRoute,
            loader: readShell,
            path: "/",
            shouldRevalidate: offeredAsTheFrameworkOffers,
          },
        ],
        ErrorBoundary: RootErrorBoundary,
        id: "root",
        loader: readRoot,
      },
    ],
    { basename, initialEntries: [entry] },
  );

  render(<RouterProvider router={router} />);

  return router;
}
