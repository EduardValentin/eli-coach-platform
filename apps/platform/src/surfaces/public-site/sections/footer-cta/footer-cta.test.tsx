// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { TURNSTILE_TEST_RESPONSE_TOKEN } from "~/shared/submission-checks/bot-detection-settings";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";

import { PublicFooterCta } from "./footer-cta";

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderFooterCta(waitlist: {
  availability: "available" | "limited" | "closed" | null;
  enabled: boolean;
}) {
  const waitlistPresentation = presentWaitlist({
    ...waitlist,
    reducedPricingPlaces:
      waitlist.availability === null
        ? null
        : {
            remaining: { available: 10, closed: 0, limited: 2 }[
              waitlist.availability
            ],
            total: 10,
          },
    offer: activeOffer,
  });

  const router = createMemoryRouter(
    [
      {
        element: (
          <PublicFooterCta
            botDetection={STATIC_BOT_DETECTION}
            waitlist={waitlistPresentation}
          />
        ),
        path: "/",
      },
      {
        action: () =>
          new Response(null, { status: 404, statusText: "Not Found" }),
        path: "/api/waitlist",
      },
      {
        element: <div>Store</div>,
        path: "/store",
      },
      {
        element: <div>Pricing</div>,
        path: "/pricing",
      },
    ],
    { initialEntries: ["/"] },
  );

  return render(<RouterProvider router={router} />);
}

function getFooterEmailInput() {
  return screen.getByRole("textbox", { name: /\S/ });
}

function getFooterSubmitButton() {
  const form = getFooterEmailInput().closest("form");

  if (!form) {
    throw new Error("Expected the footer email input to belong to a form.");
  }

  return within(form).getByRole("button", { name: /\S/ });
}

describe("PublicFooterCta", () => {
  it("renders an enabled waitlist state when availability is known", () => {
    // arrange
    // act
    renderFooterCta({ availability: "available", enabled: true });

    // assert
    expect(screen.getByRole("region", { name: /\S/ })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(getFooterSubmitButton()).toBeDisabled();
  });

  it("keeps the footer form usable when availability is unavailable", async () => {
    // arrange
    const user = userEvent.setup();

    // act
    renderFooterCta({ availability: null, enabled: true });
    await user.type(getFooterEmailInput(), "eli@example.com");

    // assert
    expect(screen.getByRole("region", { name: /\S/ })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(getFooterSubmitButton()).toBeEnabled();
  });

  it("renders normal-mode footer navigation links", () => {
    // arrange
    // act
    renderFooterCta({ availability: "available", enabled: false });

    // assert
    expect(
      screen.getAllByRole("heading", { level: 2, name: /\S/ }),
    ).toHaveLength(1);
    expect(
      screen
        .getAllByRole("link", { name: /\S/ })
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/store", "/pricing", "/privacy", "/terms"]);
  });

  it("points to the free guides in normal mode", () => {
    // arrange
    // act
    renderFooterCta({ availability: "available", enabled: false });

    // assert
    expect(
      screen.getByText(
        "That's okay. Start with my free guides: workouts, habit tips, and simple nutrition advice, no card needed.",
      ),
    ).toBeInTheDocument();
  });

  it("renders the legal navigation inside the footer call to action", () => {
    // arrange
    // act
    renderFooterCta({ availability: "available", enabled: true });

    // assert
    const footerCta = screen.getByRole("region", { name: /\S/ });
    const legalNavigation = within(footerCta).getByRole("navigation", {
      name: "Legal",
    });

    expect(
      within(legalNavigation)
        .getAllByRole("link", { name: /\S/ })
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/privacy", "/terms"]);
  });

  it("uses h2 headings for every footer variant", () => {
    // arrange
    // act
    const { unmount } = renderFooterCta({
      availability: "available",
      enabled: true,
    });

    // assert
    expect(
      screen.getAllByRole("heading", { level: 2, name: /\S/ }),
    ).toHaveLength(1);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();

    // act
    unmount();
    renderFooterCta({ availability: "available", enabled: false });

    // assert
    expect(
      screen.getAllByRole("heading", { level: 2, name: /\S/ }),
    ).toHaveLength(1);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("keeps shell content reachable when reduced motion is requested", () => {
    // arrange
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        addEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        matches: true,
        media: "(prefers-reduced-motion: reduce)",
        onchange: null,
        removeEventListener: vi.fn(),
      }),
    );

    // act
    renderFooterCta({ availability: "available", enabled: false });

    // assert
    expect(screen.getByRole("region", { name: /\S/ })).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { level: 2, name: /\S/ }),
    ).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: "Browse the free resources" }),
    ).toHaveAttribute("href", "/store");
  });
});
