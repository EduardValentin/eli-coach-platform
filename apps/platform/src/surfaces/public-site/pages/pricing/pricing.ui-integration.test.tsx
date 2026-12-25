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
import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";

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

vi.mock("~/shared/visitor-analytics/visitor-events", () => ({
  sendVisitorEvent: vi.fn(),
}));

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const activeOffer = {
  campaignSlug: "all-bundles-launch-1",
  plan: "all-bundles",
} as const;

const WAITLIST_LABEL = "Waitlist pricing";
const WAITLIST_CONFIRM_SENTENCE =
  "Join the waitlist and confirm your email to hold a reduced-price spot.";
const FIRST_TO_KNOW_SENTENCE =
  "Leave your email and you'll be the first to know when spots open.";

function presentedWaitlist(
  snapshot: Omit<WaitlistSnapshot, "offer">,
): WaitlistPresentation {
  return presentWaitlist({ ...snapshot, offer: activeOffer });
}

const OPEN_WAITLIST = presentedWaitlist({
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
  return {
    cards: presentBundleCards(
      COACHING_BUNDLES,
      waitlist.showsBundleOffer ? "reduced" : "regular",
    ),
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
  it("reports a started form as Pricing", async () => {
    // arrange
    const user = userEvent.setup();
    vi.mocked(sendVisitorEvent).mockClear();
    renderPricingRoute(OPEN_WAITLIST);

    // act
    await user.type(getPricingEmailInput(), "e");

    // assert
    expect(sendVisitorEvent).toHaveBeenCalledExactlyOnceWith({
      name: "Waitlist form started",
      data: { placement: "Pricing" },
    });
  });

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
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(getPricingEmailInput()).toBeInTheDocument();
    expect(getPricingSubmitButton()).toBeDisabled();
    expect(
      screen
        .queryAllByRole("link", { name: /\S/ })
        .find((link) => link.getAttribute("href") === BOOK_PATH),
    ).toBeUndefined();
  });

  it.each([10, 2])(
    "selects reduced pricing with %i of 10 spots left",
    (remaining) => {
      // arrange
      const waitlist = presentedWaitlist({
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
      enabled: true,
      reducedPricingPlaces: null,
    });

    renderPricingRoute(waitlist);

    // act
    await user.type(getPricingEmailInput(), "eli@example.com");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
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
    expect(screen.getByText("One more step.")).toBeInTheDocument();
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
    expect(getPricingSubmitButton()).toBeDisabled();
  });

  it("shows the waitlist pill, the confirmation sentence and no spots-left line while spots remain", () => {
    // arrange
    const waitlist = presentedWaitlist({
      enabled: true,
      reducedPricingPlaces: { remaining: 3, total: 10 },
    });

    // act
    renderPricingRoute(waitlist);

    // assert
    expect(screen.getByText(WAITLIST_LABEL)).toBeInTheDocument();
    expect(screen.getByText(WAITLIST_CONFIRM_SENTENCE)).toBeInTheDocument();
    expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
    expect(screen.queryByText(/first 7 days/)).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the reduced and original prices and the savings badges of the waitlist pricing", () => {
    // arrange
    const waitlist = presentedWaitlist({
      enabled: true,
      reducedPricingPlaces: { remaining: 3, total: 10 },
    });

    // act
    renderPricingRoute(waitlist);

    // assert
    expect(screen.getByText("Save 10%")).toBeInTheDocument();
    expect(screen.getByText("Save 16%")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Original 3 months billing total €429"),
    ).toBeInTheDocument();
    expect(screen.getByText("Billed as €375")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Original 6 months billing total €798"),
    ).toBeInTheDocument();
    expect(screen.getByText("Billed as €696")).toBeInTheDocument();
  });

  it.each([
    {
      enabled: true,
      reducedPricingPlaces: { remaining: 0, total: 10 },
    },
    { enabled: true, reducedPricingPlaces: null },
  ] as const)(
    "shows no waitlist pill and the first-to-know sentence (places $reducedPricingPlaces)",
    (snapshot) => {
      // arrange
      const waitlist = presentedWaitlist(snapshot);

      // act
      renderPricingRoute(waitlist);

      // assert
      expect(screen.queryByText(WAITLIST_LABEL)).not.toBeInTheDocument();
      expect(screen.getByText(FIRST_TO_KNOW_SENTENCE)).toBeInTheDocument();
      expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
    },
  );

  it("shows no waitlist pill and no count for normal pricing", () => {
    // arrange
    const waitlist = presentedWaitlist({
      enabled: false,
      reducedPricingPlaces: { remaining: 10, total: 10 },
    });

    // act
    renderPricingRoute(waitlist);

    // assert
    expect(screen.queryByText(WAITLIST_LABEL)).not.toBeInTheDocument();
    expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
  });

  it("shows the confirmation message after a join without reloading the pricing loader", async () => {
    // arrange
    const user = userEvent.setup();
    const waitlistAfterTheJoin = presentedWaitlist({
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
        enabled: true,
        reducedPricingPlaces: { remaining: 3, total: 10 },
      }),
      pricingLoader,
    );

    // act
    await joinFromThePricingPage(user);

    // assert
    expect(screen.getByText("One more step.")).toBeInTheDocument();
    expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
    expect(pricingLoader).not.toHaveBeenCalled();
  });
});
