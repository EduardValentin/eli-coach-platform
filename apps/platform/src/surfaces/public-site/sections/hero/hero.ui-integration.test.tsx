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
import { createMemoryRouter, RouterProvider } from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";
import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";

import { launchWaitlistConfetti } from "~/bounded-contexts/sales/waitlist/ui/public/confetti";
import {
  WAITLIST_API_PATH,
  waitlistApiUrl,
} from "~/bounded-contexts/sales/waitlist/ui/public/api-client";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { PublicHero } from "./hero";

vi.mock("~/bounded-contexts/sales/waitlist/ui/public/confetti", () => ({
  launchWaitlistConfetti: vi.fn(),
}));

vi.mock("~/shared/visitor-analytics/visitor-events", () => ({
  sendVisitorEvent: vi.fn(),
}));

const server = setupServer();

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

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

function renderHeroWithApi() {
  const router = createMemoryRouter(
    [
      {
        element: (
          <PublicHero
            botDetection={STATIC_BOT_DETECTION}
            waitlist={presentWaitlist({
              reducedPricingPlaces: { remaining: 10, total: 10 },
              enabled: true,
              offer: activeOffer,
            })}
          />
        ),
        path: "/",
      },
      {
        action: async ({ request }) => fetch(request),
        path: WAITLIST_API_PATH,
      },
    ],
    { initialEntries: ["/"] },
  );

  return render(<RouterProvider router={router} />);
}

function getHeroEmailInput() {
  return screen.getByRole("textbox", { name: /\S/ });
}

function getHeroSubmitButton() {
  const form = getHeroEmailInput().closest("form");

  if (!form) {
    throw new Error("Expected the hero email input to belong to a form.");
  }

  return within(form).getByRole("button", { name: /\S/ });
}

describe("PublicHero UI integration", () => {
  it("reports a started form as Hero", async () => {
    // arrange
    const user = userEvent.setup();
    vi.mocked(sendVisitorEvent).mockClear();
    renderHeroWithApi();

    // act
    await user.type(getHeroEmailInput(), "e");

    // assert
    expect(sendVisitorEvent).toHaveBeenCalledExactlyOnceWith({
      name: "Waitlist form started",
      data: { placement: "Hero" },
    });
  });

  it("submits through the API with generic feedback and no availability request", async () => {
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

    renderHeroWithApi();

    // act
    await user.type(getHeroEmailInput(), "eli@example.com");
    await user.click(getHeroSubmitButton());

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(submittedEmail).toBe("eli@example.com");
    expect(submittedToken).toBe(TURNSTILE_TEST_RESPONSE_TOKEN);
    expect(launchWaitlistConfetti).toHaveBeenCalledTimes(1);
  });
});
