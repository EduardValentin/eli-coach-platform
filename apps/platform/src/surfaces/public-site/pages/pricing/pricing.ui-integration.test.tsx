// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { TURNSTILE_TEST_RESPONSE_TOKEN } from "~/shared/submission-checks/bot-detection-settings";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import { COACHING_BUNDLES } from "~/bounded-contexts/sales/subscriptions/domain/coaching-bundle";

import { BOOK_PATH } from "~/bounded-contexts/scheduling/public/paths";
import { presentBundleCards } from "~/bounded-contexts/sales/subscriptions/public/bundle-cards";

import type { WaitlistSnapshot } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import type { PublicOutletContext } from "~/surfaces/public-site/shell/layout";
import PricingRoute, { shouldRevalidate } from "./pricing";
import {
  WAITLIST_API_PATH,
  waitlistApiUrl,
} from "~/bounded-contexts/sales/waitlist/ui/public/api-client";
import {
  presentWaitlist,
  type WaitlistPresentation,
} from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const activeOffer = {
  campaignSlug: "all-bundles-launch-1",
  plan: "all-bundles",
} as const;

const WAITLIST_LABEL = "Waitlist pricing — only 10 spots at these prices";

function presentedWaitlist(
  snapshot: Omit<WaitlistSnapshot, "offer">,
): WaitlistPresentation {
  return presentWaitlist({ ...snapshot, offer: activeOffer });
}

const OPEN_WAITLIST = presentedWaitlist({
  availability: "available",
  enabled: true,
  reducedPricingPlaces: { remaining: 10, total: 10 },
});

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

function pricingPageFor(waitlist: WaitlistPresentation) {
  const { reducedPricingPlaces } = waitlist;

  return {
    cards: presentBundleCards(
      COACHING_BUNDLES,
      reducedPricingPlaces ? "reduced" : "regular",
    ),
    pricing: reducedPricingPlaces
      ? ({ pricing: "waitlist", reducedPricingPlaces } as const)
      : ({ pricing: "regular" } as const),
    waitlist,
  };
}

function renderPricingRoute(
  waitlist: WaitlistPresentation,
  pricingLoader: () => ReturnType<typeof pricingPageFor> = () =>
    pricingPageFor(waitlist),
) {
  const context = {
    botDetection: STATIC_BOT_DETECTION,
    waitlist,
  } satisfies PublicOutletContext;
  const pricingPage = pricingPageFor(waitlist);
  const router = createMemoryRouter(
    [
      {
        children: [
          {
            element: <PricingRoute />,
            id: "pricing",
            loader: pricingLoader,
            path: "pricing",
            shouldRevalidate,
          },
          {
            element: <div data-testid="route-transition" />,
            path: "route-transition",
          },
        ],
        element: <Outlet context={context} />,
        path: "/",
      },
      {
        action: async ({ request }) => fetch(request),
        path: WAITLIST_API_PATH,
      },
    ],
    {
      hydrationData: { loaderData: { pricing: pricingPage } },
      initialEntries: ["/pricing"],
    },
  );

  return {
    router,
    ...render(<RouterProvider router={router} />),
  };
}

function getPricingEmailInput() {
  return screen.getByRole("textbox", { name: /\S/ });
}

function getPricingSubmitButton() {
  const form = getPricingEmailInput().closest("form");

  if (!form) {
    throw new Error("Expected the pricing email input to belong to a form.");
  }

  return within(form).getByRole("button", { name: /\S/ });
}

async function joinFromThePricingPage(
  user: ReturnType<typeof userEvent.setup>,
) {
  await user.type(getPricingEmailInput(), "eli@example.com");
  await waitFor(() => {
    const botDetectionResponse = screen.getByTestId(
      "bot-detection-response",
    ) as HTMLInputElement;

    if (botDetectionResponse.value !== TURNSTILE_TEST_RESPONSE_TOKEN) {
      throw new Error("Expected bot detection token to be ready.");
    }
  });
  await user.click(getPricingSubmitButton());
  await waitFor(() => {
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
}

function getBundlePriceAnnouncements() {
  return screen
    .getAllByRole("article")
    .map((bundleCard) =>
      Array.from(bundleCard.querySelectorAll<HTMLElement>("[aria-label]")),
    );
}

describe("PricingRoute", () => {
  it("renders named bundle choices with waitlist signup controls", () => {
    // arrange
    // act
    renderPricingRoute(OPEN_WAITLIST);

    // assert
    expect(
      screen.getAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
    expect(
      screen.getAllByRole("heading", { level: 2, name: /\S/ }),
    ).toHaveLength(2);
    const bundleCards = screen.getAllByRole("article");

    expect(bundleCards).toHaveLength(3);
    for (const bundleCard of bundleCards) {
      expect(
        within(bundleCard).getByRole("heading", { level: 3, name: /\S/ }),
      ).toBeInTheDocument();
    }
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(getPricingEmailInput()).toBeInTheDocument();
    expect(getPricingSubmitButton()).toBeDisabled();
    expect(
      screen
        .queryAllByRole("link", { name: /\S/ })
        .find((link) => link.getAttribute("href") === BOOK_PATH),
    ).toBeUndefined();
  });

  it.each([
    ["available", 10],
    ["limited", 2],
  ] as const)(
    "selects reduced pricing when availability is %s",
    (availability, remaining) => {
      // arrange
      const waitlist = presentedWaitlist({
        availability,
        enabled: true,
        reducedPricingPlaces: { remaining, total: 10 },
      });

      // act
      renderPricingRoute(waitlist);

      // assert
      for (const announcements of getBundlePriceAnnouncements()) {
        expect(announcements.length).toBeGreaterThan(1);
        for (const announcement of announcements) {
          expect(announcement).toHaveAccessibleName(/\S/);
        }
      }
    },
  );

  it("keeps normal price presentation and a usable form when availability is unavailable", async () => {
    // arrange
    const user = userEvent.setup();
    const waitlist = presentedWaitlist({
      availability: null,
      enabled: true,
      reducedPricingPlaces: null,
    });

    renderPricingRoute(waitlist);

    // act
    await user.type(getPricingEmailInput(), "eli@example.com");

    // assert
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(getPricingSubmitButton()).toBeEnabled();
    for (const announcements of getBundlePriceAnnouncements()) {
      expect(announcements).toHaveLength(1);
      expect(announcements[0]).toHaveAccessibleName(/\S/);
    }
  });

  it("renders normal pricing with the assessment booking link", () => {
    // arrange
    const waitlist = presentedWaitlist({
      availability: "available",
      enabled: false,
      reducedPricingPlaces: { remaining: 10, total: 10 },
    });

    // act
    renderPricingRoute(waitlist);

    // assert
    expect(screen.getByRole("link", { name: /\S/ })).toHaveAttribute(
      "href",
      BOOK_PATH,
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("reads the normal-mode plan copy and hides the old copy", () => {
    // arrange
    const waitlist = presentedWaitlist({
      availability: "available",
      enabled: false,
      reducedPricingPlaces: { remaining: 10, total: 10 },
    });

    // act
    renderPricingRoute(waitlist);

    // assert
    expect(screen.getByText("Choose your plan.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "We start with a free 30-minute call. We'll talk about your goals and your routine, and I'll explain how coaching works. Together, we'll see if it feels right. No pressure to decide.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Experience 1-on-1 premium coaching/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/complimentary call, where we'll discuss/),
    ).not.toBeInTheDocument();
  });

  it("keeps the waiting-list copy in waiting-list mode", () => {
    // arrange
    const waitlist = presentedWaitlist({
      availability: "available",
      enabled: true,
      reducedPricingPlaces: { remaining: 10, total: 10 },
    });

    // act
    renderPricingRoute(waitlist);

    // assert
    expect(
      screen.getByText(
        "Join the waitlist and lock in reduced pricing on every coaching plan.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Choose your plan.")).not.toBeInTheDocument();
  });

  it("renders exactly one h1", () => {
    // arrange
    // act
    renderPricingRoute(OPEN_WAITLIST);

    // assert
    expect(
      screen.getAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
  });

  it("keeps the closed form usable", async () => {
    // arrange
    const user = userEvent.setup();
    const waitlist = presentedWaitlist({
      availability: "closed",
      enabled: true,
      reducedPricingPlaces: { remaining: 0, total: 10 },
    });

    // act
    renderPricingRoute(waitlist);
    await user.type(getPricingEmailInput(), "eli@example.com");

    // assert
    expect(getPricingSubmitButton()).toBeEnabled();
    for (const announcements of getBundlePriceAnnouncements()) {
      expect(announcements).toHaveLength(1);
      expect(announcements[0]).toHaveAccessibleName(/\S/);
    }
  });

  it("submits through the waitlist API without an availability request and keeps availability across navigation", async () => {
    // arrange
    const user = userEvent.setup();
    let submittedEmail: FormDataEntryValue | null = null;
    let submittedToken: FormDataEntryValue | null = null;
    server.use(
      http.post(waitlistApiUrl(), async ({ request }) => {
        const formData = await request.formData();

        submittedEmail = formData.get("email");
        submittedToken = formData.get("cf-turnstile-response");

        return HttpResponse.json(
          {
            success: true,
          },
          { status: 201 },
        );
      }),
    );

    const { router } = renderPricingRoute(OPEN_WAITLIST);

    // act
    await joinFromThePricingPage(user);
    await router.navigate("/route-transition");
    await screen.findByTestId("route-transition");
    expect(router.state.location.pathname).toBe("/route-transition");
    await router.navigate("/pricing");
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: /\S/ })).toBeInTheDocument();
    });

    // assert
    expect(submittedEmail).toBe("eli@example.com");
    expect(submittedToken).toBe(TURNSTILE_TEST_RESPONSE_TOKEN);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(getPricingSubmitButton()).toBeDisabled();
  });

  it.each([
    ["available", 3],
    ["limited", 1],
  ] as const)(
    "names the reduced-price places and how many remain while availability is %s",
    (availability, remaining) => {
      // arrange
      const waitlist = presentedWaitlist({
        availability,
        enabled: true,
        reducedPricingPlaces: { remaining, total: 10 },
      });

      // act
      renderPricingRoute(waitlist);

      // assert
      expect(screen.getByText(WAITLIST_LABEL)).toBeInTheDocument();
      expect(
        screen.getByText(`${remaining} of 10 spots left`),
      ).toBeInTheDocument();
    },
  );

  it.each([
    {
      availability: "closed",
      enabled: true,
      reducedPricingPlaces: { remaining: 0, total: 10 },
    },
    { availability: null, enabled: true, reducedPricingPlaces: null },
    {
      availability: "available",
      enabled: false,
      reducedPricingPlaces: { remaining: 10, total: 10 },
    },
  ] as const)(
    "shows neither the label nor the counter ($availability, enabled $enabled)",
    (snapshot) => {
      // arrange
      const waitlist = presentedWaitlist(snapshot);

      // act
      renderPricingRoute(waitlist);

      // assert
      expect(screen.queryByText(WAITLIST_LABEL)).not.toBeInTheDocument();
      expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
    },
  );

  it("keeps the counter and skips the pricing loader after a successful join", async () => {
    // arrange
    const user = userEvent.setup();
    const waitlistAfterTheJoin = presentedWaitlist({
      availability: "available",
      enabled: true,
      reducedPricingPlaces: { remaining: 2, total: 10 },
    });
    const pricingLoader = vi.fn(() => pricingPageFor(waitlistAfterTheJoin));
    server.use(
      http.post(waitlistApiUrl(), () =>
        HttpResponse.json({ success: true }, { status: 201 }),
      ),
    );
    renderPricingRoute(
      presentedWaitlist({
        availability: "available",
        enabled: true,
        reducedPricingPlaces: { remaining: 3, total: 10 },
      }),
      pricingLoader,
    );

    // act
    await joinFromThePricingPage(user);

    // assert
    expect(screen.getByText("3 of 10 spots left")).toBeInTheDocument();
    expect(pricingLoader).not.toHaveBeenCalled();
  });
});
