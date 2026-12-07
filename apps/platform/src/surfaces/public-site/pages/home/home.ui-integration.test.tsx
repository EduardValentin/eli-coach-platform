// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";

import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { TURNSTILE_TEST_RESPONSE_TOKEN } from "~/shared/submission-checks/bot-detection-settings";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";
import type { PublicOutletContext } from "~/surfaces/public-site/shell/layout";

import HomeRoute from "./home";

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const STATIC_CONTEXT = {
  botDetection: STATIC_BOT_DETECTION,
  waitlist: presentWaitlist({
    availability: "available",
    reducedPricingPlaces: { remaining: 10, total: 10 },
    enabled: false,
    offer: { campaignSlug: "all-bundles-launch-1", plan: "all-bundles" },
  }),
} satisfies PublicOutletContext;

afterEach(() => {
  cleanup();
});

function renderHomeRoute() {
  const router = createMemoryRouter(
    [
      {
        children: [{ element: <HomeRoute />, index: true }],
        element: <Outlet context={STATIC_CONTEXT} />,
        path: "/",
      },
    ],
    { initialEntries: ["/"] },
  );

  return render(<RouterProvider router={router} />);
}

describe("home route", () => {
  it("lists its sections in the order the visitor reads them, under one page heading", () => {
    // arrange
    // act
    renderHomeRoute();

    // assert
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Open your phone. See your plan.",
      "Workouts that support your body",
      "Eating in tune with your body.",
      "Your cycle is part of the plan.",
      "Meet Eli, your coach",
      "Why progress is easier with support.",
    ]);
  });
});
