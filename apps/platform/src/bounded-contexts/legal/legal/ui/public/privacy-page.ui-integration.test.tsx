// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { configureAxe } from "vitest-axe";
import { createMemoryRouter, RouterProvider } from "react-router";

import type { WaitlistSnapshot } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import PrivacyRoute from "./privacy-page";
import PublicLayoutRoute from "~/surfaces/public-site/shell/layout";

const axe = configureAxe({
  rules: {
    "color-contrast": { enabled: false },
  },
});

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

afterEach(() => {
  cleanup();
});

function renderPrivacyRoute(waitlist: WaitlistSnapshot) {
  const router = createMemoryRouter(
    [
      {
        children: [{ element: <PrivacyRoute />, path: "privacy" }],
        element: <PublicLayoutRoute />,
        loader: () => ({
          botDetection: { provider: "static", token: "XXXX.DUMMY.TOKEN.XXXX" },
          session: { kind: "anonymous" },
          storePath: "/store",
          waitlist: presentWaitlist(waitlist),
        }),
        path: "/",
      },
    ],
    { initialEntries: ["/privacy"] },
  );

  return render(<RouterProvider router={router} />);
}

describe("PrivacyRoute UI integration", () => {
  it("renders the policy in the public layout", async () => {
    // arrange
    const waitlist = {
      availability: "available",
      reducedPricingPlaces: { remaining: 10, total: 10 },
      enabled: true,
      offer: activeOffer,
    } as const;

    // act
    const { baseElement } = renderPrivacyRoute(waitlist);

    // assert
    expect(
      await screen.findAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
    expect(screen.getByRole("main", { name: /\S/ })).toBeInTheDocument();

    const footers = screen.getAllByRole("contentinfo");

    expect(footers).toHaveLength(1);
    expect(
      within(footers[0]).getByRole("navigation", { name: /\S/ }),
    ).toBeInTheDocument();
    expect(within(footers[0]).queryByRole("region")).not.toBeInTheDocument();
    expect((await axe(baseElement)).violations).toEqual([]);
  });

  it("describes unconfirmed waitlist entries and the confirmation link", async () => {
    // arrange
    const waitlist = {
      availability: "available",
      reducedPricingPlaces: { remaining: 10, total: 10 },
      enabled: true,
      offer: activeOffer,
    } as const;

    // act
    renderPrivacyRoute(waitlist);

    // assert
    const article = await screen.findByRole("article");
    const section = article.querySelector<HTMLElement>(
      "#waitlist-and-marketing",
    );

    expect(section).not.toBeNull();
    expect(section).not.toHaveTextContent("qualitative, delayed");
    expect(section).toHaveTextContent("unconfirmed");
    expect(section).toHaveTextContent("confirmation link");
    expect(
      within(article).getByText("Privacy Policy version 2.3", {
        exact: false,
      }),
    ).toBeInTheDocument();
  });

  it("keeps the privacy policy visible when availability is unavailable", async () => {
    // arrange
    const waitlist = {
      availability: null,
      reducedPricingPlaces: null,
      enabled: true,
      offer: activeOffer,
    } as const;

    // act
    renderPrivacyRoute(waitlist);

    // assert
    expect(
      await screen.findAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
