// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { configureAxe } from "vitest-axe";
import { createMemoryRouter, RouterProvider } from "react-router";

import { WEBSITE_AND_STORE_TERMS_DOCUMENT } from "~/bounded-contexts/legal/public";
import { formatEffectiveDate } from "~/bounded-contexts/legal/legal/ui/shared/format-effective-date";
import type { WaitlistSnapshot } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import PublicLayoutRoute from "~/surfaces/public-site/shell/layout";
import TermsRoute from "./terms-page";

const terms = WEBSITE_AND_STORE_TERMS_DOCUMENT;
const formattedEffectiveDate = formatEffectiveDate(terms.effectiveDate);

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

function renderTermsRoute(waitlist: WaitlistSnapshot) {
  const router = createMemoryRouter(
    [
      {
        children: [{ element: <TermsRoute />, path: "terms" }],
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
    { initialEntries: ["/terms"] },
  );

  return render(<RouterProvider router={router} />);
}

describe("TermsRoute UI integration", () => {
  it("renders Terms in the public layout", async () => {
    // arrange
    const waitlist = {
      availability: "available",
      reducedPricingPlaces: { remaining: 10, total: 10 },
      enabled: true,
      offer: activeOffer,
    } as const;

    // act
    const { baseElement } = renderTermsRoute(waitlist);

    // assert
    const article = await screen.findByRole("article");
    const main = screen.getByRole("main", { name: /\S/ });
    const [footer] = screen.getAllByRole("contentinfo");
    const legalNavigation = within(footer).getByRole("navigation", {
      name: "Legal",
    });

    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(
      within(article).getByRole("heading", {
        level: 1,
        name: "Terms & Conditions",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
    expect(within(article).getAllByRole("heading", { level: 2 })).toHaveLength(
      terms.sections.length,
    );
    expect(main).toBeInTheDocument();
    expect(
      within(article).getByText(`Version ${terms.version}`),
    ).toBeInTheDocument();
    expect(
      within(article).getByText(formattedEffectiveDate),
    ).toBeInTheDocument();
    expect(
      within(article).getAllByRole("link", { name: "support@evoa.com" }),
    ).not.toHaveLength(0);
    expect(screen.getAllByRole("contentinfo")).toHaveLength(1);
    expect(
      within(footer).getAllByRole("navigation", { name: "Legal" }),
    ).toHaveLength(1);
    expect(
      within(legalNavigation).getByRole("link", { name: "Privacy Policy" }),
    ).toHaveAttribute("href", "/privacy");
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect((await axe(baseElement)).violations).toEqual([]);
  });

  it("states the coaching plan rules in their own section", async () => {
    // arrange
    const waitlist = {
      availability: "available",
      reducedPricingPlaces: { remaining: 10, total: 10 },
      enabled: true,
      offer: activeOffer,
    } as const;

    // act
    renderTermsRoute(waitlist);

    // assert
    const article = await screen.findByRole("article");
    const heading = within(article).getByRole("heading", {
      level: 2,
      name: "Coaching plans: payment, withdrawal, cancellation and refunds",
    });

    expect(heading.closest("section")).toHaveAttribute(
      "id",
      "coaching-plans-payment-withdrawal-cancellation-and-refunds",
    );
    expect(
      within(article).getByText(
        "Coaching is sold as a 1-month, 3-month or 6-month plan.",
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(
      within(article).getByText(`Version ${terms.version}`),
    ).toBeInTheDocument();
    expect(terms.version).toBe("1.0");
  });

  it("describes the waitlist as unconfirmed until the email is confirmed", async () => {
    // arrange
    const waitlist = {
      availability: "available",
      reducedPricingPlaces: { remaining: 10, total: 10 },
      enabled: true,
      offer: activeOffer,
    } as const;

    // act
    renderTermsRoute(waitlist);

    // assert
    const article = await screen.findByRole("article");
    const section = article.querySelector<HTMLElement>("#coaching-waitlist");

    expect(section).not.toBeNull();
    expect(section).not.toHaveTextContent("qualitative, delayed");
    expect(section).toHaveTextContent("unconfirmed");
    expect(section).toHaveTextContent("confirmation link");
  });

  it("keeps Terms visible when availability is unavailable", async () => {
    // arrange
    const waitlist = {
      availability: null,
      reducedPricingPlaces: null,
      enabled: true,
      offer: activeOffer,
    } as const;

    // act
    renderTermsRoute(waitlist);

    // assert
    const article = await screen.findByRole("article");

    expect(
      within(article).getByRole("heading", {
        level: 1,
        name: "Terms & Conditions",
      }),
    ).toBeInTheDocument();
    expect(
      within(article).getByText(`Version ${terms.version}`),
    ).toBeInTheDocument();
    expect(
      within(article).getAllByRole("link", { name: "support@evoa.com" }),
    ).not.toHaveLength(0);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
