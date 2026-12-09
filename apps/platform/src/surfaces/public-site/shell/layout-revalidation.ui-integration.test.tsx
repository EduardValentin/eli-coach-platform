// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { PropsWithChildren } from "react";
import {
  createMemoryRouter,
  RouterProvider,
  type ClientLoaderFunctionArgs,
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

// The shell composes AuthNavActions, which renders Clerk's SignInButton /
// SignOutButton. Those clone their child and wire an onClick into a live
// Clerk instance (see @clerk/react-router), which this revalidation
// integration test has no reason to stand up — the mock renders the child
// directly instead.
vi.mock("@clerk/react-router", () => ({
  SignInButton: ({ children }: PropsWithChildren) => children,
  SignOutButton: ({ children }: PropsWithChildren) => children,
}));

import { COACHING_BUNDLES } from "~/bounded-contexts/sales/subscriptions/domain/coaching-bundle";
import type { WaitlistSnapshot } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { presentBundleCards } from "~/bounded-contexts/sales/subscriptions/public/bundle-cards";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import CatalogRoute, {
  shouldRevalidate as catalogShouldRevalidate,
} from "~/bounded-contexts/sales/store/ui/public/catalog/catalog-page";
import {
  WAITLIST_API_PATH,
  waitlistApiUrl,
} from "~/bounded-contexts/sales/waitlist/ui/public/api-client";
import HomeRoute from "~/surfaces/public-site/pages/home/home";
import PricingRoute from "~/surfaces/public-site/pages/pricing/pricing";
import {
  ErrorBoundary as RootErrorBoundary,
  shouldRevalidate as rootShouldRevalidate,
} from "~/root";

import PublicLayoutRoute, { clientLoader, shouldRevalidate } from "./layout";
import type { PublicLayoutLoaderData } from "./layout.server";

vi.mock("~/bounded-contexts/sales/waitlist/ui/public/confetti", () => ({
  launchWaitlistConfetti: vi.fn(),
}));

const server = setupServer();
const uiIntegrationWait = { timeout: 5_000 } as const;

// Stands in for what each loader reads. Flipping these between navigations is
// what makes a reload visible: the catalog the store route last loaded is on
// the page, so stale products prove its loader did not run again.
const deploymentConfiguration = { waitlistEnabled: false };
const publishedCatalog = { includesLeanKitchen: true };
const shellLoads: string[] = [];

beforeAll(() => {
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

  globalThis.ResizeObserver = ResizeObserverStub;
  globalThis.IntersectionObserver =
    IntersectionObserverStub as unknown as typeof IntersectionObserver;
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  deploymentConfiguration.waitlistEnabled = false;
  publishedCatalog.includesLeanKitchen = true;
  shellLoads.length = 0;
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe("public shell revalidation", () => {
  it("keeps the catalog it already loaded when the visitor filters it", async () => {
    // arrange
    const user = userEvent.setup();

    renderPublicSite();
    expect(
      await screen.findByRole("heading", { level: 3, name: "Lean Kitchen" }),
    ).toBeInTheDocument();

    // act
    publishedCatalog.includesLeanKitchen = false;
    await user.click(screen.getByRole("radio", { name: "Wellness" }));

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "Hormone Harmony" }),
    ).toBeInTheDocument();
    await user.click(
      within(
        screen.getByRole("radiogroup", { name: "Filter by Goal" }),
      ).getByRole("radio", { name: "All" }),
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "Lean Kitchen" }),
    ).toBeInTheDocument();
  });

  it("loads the catalog again when the visitor comes back to the page", async () => {
    // arrange
    const user = userEvent.setup();

    renderPublicSite();
    await screen.findByRole("heading", { level: 3, name: "Lean Kitchen" });

    // act
    publishedCatalog.includesLeanKitchen = false;
    await user.click(screen.getByRole("link", { name: "Pricing" }));
    await user.click(await screen.findByRole("link", { name: "Store" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 3, name: "Hormone Harmony" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Lean Kitchen" }),
    ).not.toBeInTheDocument();
  });

  it("stays out of a filter change and reloads for a page change", async () => {
    // arrange
    // The shell's data is not something the rendered page tells apart between
    // loads, so unlike the catalog it cannot be read back from the output —
    // what the shell loaded is recorded as it loads instead.
    const user = userEvent.setup();

    renderPublicSite();
    await screen.findByRole("radio", { name: "Wellness" });
    expect(shellLoads).toEqual(["/store"]);

    // act
    await user.click(screen.getByRole("radio", { name: "Wellness" }));

    // assert
    expect(shellLoads).toEqual(["/store"]);

    await user.click(screen.getByRole("link", { name: "Pricing" }));
    await screen.findByRole("link", { name: "Store" });

    expect(shellLoads).toEqual(["/store", "/pricing"]);
  });
});

function renderPublicSite() {
  const router = createMemoryRouter(
    [
      {
        children: [
          {
            Component: CatalogRoute,
            loader: () => ({ products: createCatalog() }),
            path: "store",
            shouldRevalidate: catalogShouldRevalidate,
          },
          {
            Component: PricingRoute,
            loader: () => ({
              cards: presentBundleCards(COACHING_BUNDLES, "regular"),
              pricing: { pricing: "regular" as const },
              waitlist: presentWaitlist(createWaitlist()),
            }),
            path: "pricing",
          },
        ],
        Component: PublicLayoutRoute,
        loader: ({ url }) => {
          shellLoads.push(url.pathname);

          return {
            botDetection: {
              provider: "static",
              token: "XXXX.DUMMY.TOKEN.XXXX",
            },
            session: { kind: "anonymous" as const },
            storeCurrency: "EUR",
            storePath: "/store",
            waitlist: presentWaitlist(createWaitlist()),
          };
        },
        path: "/",
        shouldRevalidate,
      },
    ],
    { initialEntries: ["/store"] },
  );

  return render(<RouterProvider router={router} />);
}

function createWaitlist(): WaitlistSnapshot {
  return {
    availability: null,
    reducedPricingPlaces: null,
    enabled: deploymentConfiguration.waitlistEnabled,
    offer: { campaignSlug: "all-bundles-launch-1", plan: "all-bundles" },
  };
}

function createCatalog() {
  const product = {
    cardSummary: "A practical cycle-aware guide.",
    cover: { alt: "Hormone Harmony cover", url: "/api/store/covers/hh.webp" },
    creatorName: "Eli",
    detailDescription: "Phase-by-phase nutrition guidance.",
    goals: [{ displayOrder: 3, label: "Wellness", slug: "wellness" }],
    includedItems: ["Phase-by-phase guidance"],
    price: null,
    slug: "hormone-harmony",
    title: "Hormone Harmony",
    types: [{ displayOrder: 3, label: "E-Books", slug: "e-books" }],
  };

  if (!publishedCatalog.includesLeanKitchen) {
    return [product];
  }

  return [
    product,
    {
      ...product,
      cover: { alt: "Lean Kitchen cover", url: "/api/store/covers/lk.webp" },
      goals: [{ displayOrder: 2, label: "Fat Loss", slug: "fat-loss" }],
      slug: "lean-kitchen",
      title: "Lean Kitchen",
      types: [{ displayOrder: 1, label: "Workouts", slug: "workouts" }],
    },
  ];
}

describe("public shell waitlist re-read", () => {
  const rereadInterval = 30_000;
  const waitlistState = { failing: false, remaining: 10 };
  const rootState = { failing: false };
  const servedBasePath = "/eli-coach-platform";
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;
  const rereadTimers = new Map<number, () => void>();
  let nextTimerId = 1_000_000;
  let rootReads = 0;
  let shellReads = 0;
  let visibility: DocumentVisibilityState = "visible";

  beforeEach(() => {
    rereadTimers.clear();
    vi.spyOn(globalThis, "setInterval").mockImplementation(((
      handler: () => void,
      delay?: number,
    ) => {
      if (delay !== rereadInterval) {
        return realSetInterval(handler, delay);
      }

      nextTimerId += 1;
      rereadTimers.set(nextTimerId, handler);

      return nextTimerId;
    }) as unknown as typeof setInterval);
    vi.spyOn(globalThis, "clearInterval").mockImplementation(((id?: number) => {
      if (id === undefined || !rereadTimers.delete(id)) {
        realClearInterval(id);
      }
    }) as typeof clearInterval);
    waitlistState.failing = false;
    waitlistState.remaining = 10;
    rootState.failing = false;
    rootReads = 0;
    shellReads = 0;
    visibility = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 480,
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
    server.use(
      http.post(waitlistApiUrl(), () =>
        HttpResponse.json({ success: true }, { status: 201 }),
      ),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "visibilityState");
    Reflect.deleteProperty(window, "scrollY");
    document.documentElement.removeAttribute("data-app-base-path");
  });

  it("shows the new number in the hero after 30 seconds, without a navigation", async () => {
    // arrange
    renderLanding();
    await settle();
    expect(heroCounter()).toHaveTextContent("10 spots left");

    // act
    waitlistState.remaining = 7;
    await advance(rereadInterval);

    // assert
    expect(heroCounter()).toHaveTextContent("7 spots left");
  });

  it("makes no request while the page is hidden and one at once when it is visible again", async () => {
    // arrange
    renderLanding();
    await settle();
    const readsAfterLoad = shellReads;

    // act
    changeVisibility("hidden");
    await advance(90_000);

    // assert
    expect(shellReads).toBe(readsAfterLoad);

    waitlistState.remaining = 4;
    changeVisibility("visible");
    await settle();

    expect(shellReads).toBe(readsAfterLoad + 1);
    expect(heroCounter()).toHaveTextContent("4 spots left");
  });

  it("moves the hero and the footer to the closed presentation when the last spot is taken elsewhere", async () => {
    // arrange
    renderLanding();
    await settle();

    // act
    waitlistState.remaining = 0;
    await advance(rereadInterval);

    // assert
    expect(screen.getByText("This round is full")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "This round filled up fast." }),
    ).toBeInTheDocument();
  });

  it("leaves the hero and the footer as they were when a re-read fails", async () => {
    // arrange
    renderLanding();
    await settle();

    // act
    waitlistState.failing = true;
    waitlistState.remaining = 0;
    await advance(rereadInterval);

    // assert
    expect(heroCounter()).toHaveTextContent("10 spots left");
    expect(screen.queryByText("This round is full")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Don't miss your spot" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/unexpected application error/i)).toBeNull();

    waitlistState.failing = false;
    await advance(rereadInterval);

    expect(screen.getByText("This round is full")).toBeInTheDocument();
  });

  it("keeps the typed text and the focused field through a re-read", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    renderLanding();
    await settle();
    const field = heroEmailField();
    await user.type(field, "eli@example.com");

    // act
    waitlistState.remaining = 6;
    await advance(rereadInterval);

    // assert
    expect(heroCounter()).toHaveTextContent("6 spots left");
    expect(heroEmailField()).toBe(field);
    expect(field).toHaveValue("eli@example.com");
    expect(field).toHaveFocus();
  });

  it("keeps the success message through a re-read", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    renderLanding();
    await settle();
    await submitHeroEmail(user);
    const message = await screen.findByText("One more step.");

    // act
    waitlistState.remaining = 6;
    await advance(rereadInterval);

    // assert
    expect(heroCounter()).toHaveTextContent("6 spots left");
    expect(screen.getByText("One more step.")).toBe(message);
  });

  it("changes only the subtitle, the eyebrow and the counter when a re-read closes the round under a typed email", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    const scrollTo = vi.spyOn(window, "scrollTo");
    renderLanding();
    await settle();
    const field = heroEmailField();
    const heading = document.querySelector("h1");
    await user.type(field, "eli@example.com");

    // act
    waitlistState.remaining = 0;
    await advance(rereadInterval);

    // assert
    expect(screen.getByText("This round is full")).toBeInTheDocument();
    expect(heroCounter()).toBeNull();
    expect(heroEmailField()).toBe(field);
    expect(field).toHaveValue("eli@example.com");
    expect(field).toHaveFocus();
    expect(document.querySelector("h1")).toBe(heading);
    expect(window.scrollY).toBe(480);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("changes only the subtitle, the eyebrow and the counter when a re-read closes the round under the success message", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    const scrollTo = vi.spyOn(window, "scrollTo");
    renderLanding();
    await settle();
    await submitHeroEmail(user);
    const message = await screen.findByText("One more step.");
    const heading = document.querySelector("h1");
    const focused = document.activeElement;

    // act
    waitlistState.remaining = 0;
    await advance(rereadInterval);

    // assert
    expect(screen.getByText("This round is full")).toBeInTheDocument();
    expect(heroCounter()).toBeNull();
    expect(screen.getByText("One more step.")).toBe(message);
    expect(document.querySelector("h1")).toBe(heading);
    expect(document.activeElement).toBe(focused);
    expect(window.scrollY).toBe(480);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("keeps the page, the typed text and the focus when the root read fails", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    renderLanding();
    await settle();
    const field = heroEmailField();
    const counter = heroCounter();
    await user.type(field, "eli@example.com");

    // act
    rootState.failing = true;
    await advance(rereadInterval);

    // assert
    expect(rootErrorPage()).toBeNull();
    expect(heroCounter()).toBe(counter);
    expect(heroCounter()).toHaveTextContent("10 spots left");
    expect(
      screen.getByRole("heading", { name: "Don't miss your spot" }),
    ).toBeInTheDocument();
    expect(heroEmailField()).toBe(field);
    expect(field).toHaveValue("eli@example.com");
    expect(field).toHaveFocus();
    expect(window.scrollY).toBe(480);

    rootState.failing = false;
    waitlistState.remaining = 6;
    await advance(rereadInterval);

    expect(heroCounter()).toHaveTextContent("6 spots left");
  });

  it("keeps the page, the typed text and the focus when the whole re-read is lost", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    renderLanding();
    await settle();
    const field = heroEmailField();
    await user.type(field, "eli@example.com");

    // act
    rootState.failing = true;
    waitlistState.failing = true;
    waitlistState.remaining = 0;
    await advance(rereadInterval);

    // assert
    expect(rootErrorPage()).toBeNull();
    expect(heroCounter()).toHaveTextContent("10 spots left");
    expect(screen.queryByText("This round is full")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Don't miss your spot" }),
    ).toBeInTheDocument();
    expect(heroEmailField()).toBe(field);
    expect(field).toHaveValue("eli@example.com");
    expect(field).toHaveFocus();
    expect(window.scrollY).toBe(480);

    rootState.failing = false;
    waitlistState.failing = false;
    await advance(rereadInterval);

    expect(screen.getByText("This round is full")).toBeInTheDocument();
  });

  it("keeps the page when the root read fails on a landing page served under a base path", async () => {
    // arrange
    const user = userEvent.setup({ delay: null });
    document.documentElement.setAttribute("data-app-base-path", servedBasePath);
    renderLanding(servedBasePath, servedBasePath);
    await settle();
    const field = heroEmailField();
    const counter = heroCounter();
    await user.type(field, "eli@example.com");

    // act
    rootState.failing = true;
    await advance(rereadInterval);

    // assert
    expect(rootErrorPage()).toBeNull();
    expect(heroCounter()).toBe(counter);
    expect(heroCounter()).toHaveTextContent("10 spots left");
    expect(heroEmailField()).toBe(field);
    expect(field).toHaveValue("eli@example.com");
    expect(field).toHaveFocus();
  });

  it("still reads the root again when another page served under a base path is loaded again", async () => {
    // arrange
    document.documentElement.setAttribute("data-app-base-path", servedBasePath);
    const router = renderLanding(`${servedBasePath}/pricing`, servedBasePath);
    await settle();
    const readsAfterLoad = rootReads;

    // act
    await act(() => router.navigate("/pricing"));

    // assert
    expect(rootReads).toBe(readsAfterLoad + 1);
  });

  it("makes no periodic request on the pricing page", async () => {
    // arrange
    renderLanding("/pricing");
    await settle();
    const readsAfterLoad = shellReads;

    // act
    await advance(90_000);

    // assert
    expect(shellReads).toBe(readsAfterLoad);
  });

  async function advance(milliseconds: number) {
    const ticks = Math.floor(milliseconds / rereadInterval);

    for (let tick = 0; tick < ticks; tick += 1) {
      for (const handler of [...rereadTimers.values()]) {
        handler();
      }
      await settle();
    }
  }

  async function settle() {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }

  function changeVisibility(next: DocumentVisibilityState) {
    visibility = next;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }

  function rootErrorPage() {
    return screen.queryByRole("heading", { name: "Something went wrong" });
  }

  function heroCounter() {
    return document.querySelector('[data-parity="hero-spots-counter"]');
  }

  function heroEmailField() {
    return document.querySelector<HTMLInputElement>('form input[type="text"]')!;
  }

  async function submitHeroEmail(user: ReturnType<typeof userEvent.setup>) {
    await user.type(heroEmailField(), "eli@example.com");
    const form = heroEmailField().closest("form") as HTMLFormElement;
    await user.click(form.querySelector('button[type="submit"]')!);
    await screen.findByText("One more step.", {}, uiIntegrationWait);
  }

  function readShell(): PublicLayoutLoaderData {
    shellReads += 1;

    if (waitlistState.failing) {
      throw new Error("The shell could not be read");
    }

    return {
      botDetection: {
        provider: "static",
        token: "XXXX.DUMMY.TOKEN.XXXX",
      },
      session: { kind: "anonymous" },
      storeCurrency: "EUR",
      storePath: "/store",
      waitlist: presentWaitlist({
        availability: waitlistState.remaining > 0 ? "available" : "closed",
        enabled: true,
        offer: { campaignSlug: "all-bundles-launch-1", plan: "all-bundles" },
        reducedPricingPlaces: { remaining: waitlistState.remaining, total: 10 },
      }),
    };
  }

  function readRoot() {
    rootReads += 1;

    if (rootState.failing) {
      throw new Error("The root could not be read");
    }

    return { clerkState: {} };
  }

  function renderLanding(entry = "/", basename?: string) {
    const router = createMemoryRouter(
      [
        {
          children: [
            {
              action: async ({ request }) => fetch(request),
              path: WAITLIST_API_PATH,
            },
            {
              children: [
                { Component: HomeRoute, index: true },
                {
                  Component: PricingRoute,
                  loader: () => ({
                    cards: presentBundleCards(COACHING_BUNDLES, "regular"),
                    waitlist: presentWaitlist(createWaitlist()),
                  }),
                  path: "pricing",
                },
              ],
              Component: PublicLayoutRoute,
              loader: (args) =>
                clientLoader({
                  ...args,
                  serverLoader: async () => readShell(),
                } as unknown as ClientLoaderFunctionArgs),
              path: "/",
              shouldRevalidate,
            },
          ],
          ErrorBoundary: RootErrorBoundary,
          id: "root",
          loader: readRoot,
          shouldRevalidate: rootShouldRevalidate,
        },
      ],
      { basename, initialEntries: [entry] },
    );

    render(<RouterProvider router={router} />);

    return router;
  }
});
