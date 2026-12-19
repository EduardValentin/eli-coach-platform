// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("shows one nutrition day in both phones, and leaves the nutrition section's phone alone when another capability is chosen", async () => {
    // arrange
    const user = userEvent.setup();
    renderHomeRoute();
    const nutritionSection = screen.getByRole("region", {
      name: "Eating in tune with your body.",
    });

    // act
    await user.click(
      screen.getAllByRole("button", { name: "Nutrition planner" })[0],
    );

    // assert
    const days = await waitFor(() => {
      const found = screen.getAllByTestId("nutrition-day-screen");
      expect(found).toHaveLength(2);
      return found;
    });
    expect(days[0].innerHTML).toBe(days[1].innerHTML);

    // act
    await user.click(
      screen.getAllByRole("button", { name: "Chat with your coach" })[0],
    );

    // assert
    expect(
      await screen.findByText("How did Tuesday's session feel?"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByTestId("nutrition-day-screen")).toHaveLength(1),
    );
    expect(
      within(nutritionSection).getByTestId("nutrition-day-screen"),
    ).toHaveTextContent("My nutrition");
  });
});
