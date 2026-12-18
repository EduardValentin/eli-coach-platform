// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setupServer } from "msw/node";
import type { PropsWithChildren } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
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
  type StoreCatalogLoaderData,
} from "~/bounded-contexts/sales/store/ui/public/catalog/catalog-page";
import PricingRoute from "~/surfaces/public-site/pages/pricing/pricing";

import PublicLayoutRoute, { shouldRevalidate } from "./layout";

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
            loader: () =>
              ({
                paidProductsOffered: true,
                products: createCatalog(),
              }) satisfies StoreCatalogLoaderData,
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
            savedStoreCurrency: null,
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
