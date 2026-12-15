// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";

// PublicLayout composes AuthNavActions, which renders Clerk's SignInButton /
// SignOutButton. Those clone their child and wire an onClick into a live
// Clerk instance (see @clerk/react-router), which this legal-navigation
// integration test has no reason to stand up — the mock renders the child
// directly instead.
vi.mock("@clerk/react-router", () => ({
  SignInButton: ({ children }: PropsWithChildren) => children,
  SignOutButton: ({ children }: PropsWithChildren) => children,
}));

import type { PublicSessionState } from "~/bounded-contexts/access/accounts/public/account";
import {
  presentWaitlist,
  type WaitlistPresentation,
} from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";

import { PublicAbout } from "~/surfaces/public-site/sections/about/about";

import { PublicLayout } from "./public-layout";

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

const waitlist = presentWaitlist({
  reducedPricingPlaces: { remaining: 10, total: 10 },
  enabled: false,
  offer: activeOffer,
});

const anonymousSession = { kind: "anonymous" as const };
const coachSession = {
  kind: "authenticated" as const,
  portalDestination: { href: "/coach", label: "Coach Portal" },
};
const waitlistOn = presentWaitlist({
  reducedPricingPlaces: { remaining: 10, total: 10 },
  enabled: true,
  offer: activeOffer,
});
const STORE_PATH = "/store";

afterEach(() => {
  cleanup();
});

function createPublicLayoutRouter(basename?: string) {
  return createMemoryRouter(
    [
      {
        element: (
          <PublicLayout
            contentFrame="padded"
            scrollBehavior="solid"
            session={anonymousSession}
            storePath={STORE_PATH}
            waitlist={waitlist}
          >
            <h1>Public page</h1>
          </PublicLayout>
        ),
        path: "/",
      },
      {
        element: <h1>Privacy page</h1>,
        path: "/privacy",
      },
      {
        element: <h1>Terms page</h1>,
        path: "/terms",
      },
    ],
    {
      basename,
      initialEntries: [basename ? `${basename}/` : "/"],
    },
  );
}

describe("PublicLayout legal navigation", () => {
  it("leaves footer legal navigation to the browser", async () => {
    // arrange
    const user = userEvent.setup();
    const router = createPublicLayoutRouter();

    render(<RouterProvider router={router} />);

    const legalNavigation = screen.getByRole("navigation", { name: "Legal" });
    const privacyLink = within(legalNavigation).getByRole("link", {
      name: "Privacy Policy",
    });
    const termsLink = within(legalNavigation).getByRole("link", {
      name: "Terms & Conditions",
    });
    const preventDocumentNavigation = (event: MouseEvent) => {
      event.preventDefault();
    };

    document.addEventListener("click", preventDocumentNavigation);

    try {
      // act
      await user.click(privacyLink);
      await user.click(termsLink);

      // assert
      expect(router.state.location.pathname).toBe("/");
    } finally {
      document.removeEventListener("click", preventDocumentNavigation);
    }
  });

  it("includes the basename in each footer legal link", () => {
    // arrange
    const router = createPublicLayoutRouter("/evoa");

    // act
    render(<RouterProvider router={router} />);

    // assert
    const legalNavigation = screen.getByRole("navigation", { name: "Legal" });
    const legalHrefs = within(legalNavigation)
      .getAllByRole("link", { name: /\S/ })
      .map((link) => link.getAttribute("href"));

    expect(legalHrefs).toEqual(["/evoa/privacy", "/evoa/terms"]);
  });
});

function renderPublicPage(
  session: PublicSessionState,
  pageWaitlist: WaitlistPresentation,
) {
  render(
    <MemoryRouter>
      <PublicLayout
        contentFrame="padded"
        scrollBehavior="solid"
        session={session}
        storePath={STORE_PATH}
        waitlist={pageWaitlist}
      >
        <h1>Public page</h1>
        <PublicAbout waitlist={pageWaitlist} />
      </PublicLayout>
    </MemoryRouter>,
  );
}

class IntersectionObserverStub {
  disconnect() {}
  observe() {}
  takeRecords() {
    return [];
  }
  unobserve() {}
}

describe("PublicLayout header for each session and mode", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows a signed-in coach her portal link and Sign Out in the waiting list header", () => {
    // arrange
    // act
    renderPublicPage(coachSession, waitlistOn);

    // assert
    const header = screen.getByRole("navigation", {
      name: "Public site navigation",
    });

    expect(
      within(header).getByRole("link", { name: "Coach Portal" }),
    ).toHaveAttribute("href", "/coach");
    expect(
      within(header).getByRole("button", { name: "Sign Out" }),
    ).toBeInTheDocument();
  });

  it("shows a signed-in coach her portal link and Sign Out in the waiting list mobile menu", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicPage(coachSession, waitlistOn);

    // act
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    // assert
    const menu = screen.getByRole("navigation", { name: "Public site menu" });

    expect(
      within(menu).getByRole("link", { name: "Coach Portal" }),
    ).toHaveAttribute("href", "/coach");
    expect(
      within(menu).getByRole("button", { name: "Sign Out" }),
    ).toBeInTheDocument();
  });

  it("shows an anonymous visitor no Sign In and no portal link in the waiting list header", () => {
    // arrange
    // act
    renderPublicPage(anonymousSession, waitlistOn);

    // assert
    expect(
      screen.queryByRole("button", { name: "Sign In" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /portal/i }),
    ).not.toBeInTheDocument();
  });

  it("shows an anonymous visitor Sign In in the normal header", () => {
    // arrange
    const waitlistOff = presentWaitlist({
      reducedPricingPlaces: null,
      enabled: false,
      offer: activeOffer,
    });

    // act
    renderPublicPage(anonymousSession, waitlistOff);

    // assert
    expect(
      screen.getAllByRole("button", { name: "Sign In" }).length,
    ).toBeGreaterThan(0);
  });

  it("keeps the About call to action hidden while a coach is signed in during the waiting list", () => {
    // arrange
    // act
    renderPublicPage(coachSession, waitlistOn);

    // assert
    expect(
      screen.queryByRole("link", { name: "Book a free call" }),
    ).not.toBeInTheDocument();
  });
});
