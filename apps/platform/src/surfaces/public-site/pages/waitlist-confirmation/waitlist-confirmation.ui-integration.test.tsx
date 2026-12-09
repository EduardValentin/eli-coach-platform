// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { fetcherOutcomeOf } from "~/shared/http";
import { WAITLIST_CONFIRMATION_API_PATHS } from "~/bounded-contexts/sales/waitlist/public/paths";

import WaitlistConfirmationRoute, { meta } from "./waitlist-confirmation";

const TOKEN = "tok_waitlist_confirmation_token";
const STORAGE_KEY = "waitlist:confirmation";
const CONFIRM_ROUTE = "/waitlist/confirm";
const ROUTE_FAILURE_PROBE = "route error boundary";

type Answer = "ready" | "reserved" | "regular" | "invalid";

const server = setupServer();

let resolutionRequests: unknown[] = [];
let confirmationRequests: unknown[] = [];

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  resolutionRequests = [];
  confirmationRequests = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

afterAll(() => {
  server.close();
});

function answerResolution(state: Answer) {
  server.use(
    http.post(
      WAITLIST_CONFIRMATION_API_PATHS.resolution,
      async ({ request }) => {
        resolutionRequests.push(await request.json());

        return HttpResponse.json({ state });
      },
    ),
  );
}

function answerConfirmation(state: "reserved" | "regular" | "invalid") {
  server.use(
    http.post(
      WAITLIST_CONFIRMATION_API_PATHS.confirmation,
      async ({ request }) => {
        confirmationRequests.push(await request.json());

        return HttpResponse.json({ state });
      },
    ),
  );
}

function failConfirmationWith(failure: "server error" | "network error") {
  server.use(
    http.post(WAITLIST_CONFIRMATION_API_PATHS.confirmation, async () => {
      return failure === "network error"
        ? HttpResponse.error()
        : HttpResponse.json(
            { error: { code: "server_error", message: "Try later." } },
            { status: 500 },
          );
    }),
  );
}

function failResolutionWith(failure: "server error" | "network error") {
  server.use(
    http.post(WAITLIST_CONFIRMATION_API_PATHS.resolution, async () => {
      return failure === "network error"
        ? HttpResponse.error()
        : HttpResponse.json(
            { error: { code: "server_error", message: "Try later." } },
            { status: 500 },
          );
    }),
  );
}

function holdConfirmationAnswer(): { answer: () => void } {
  const held = { answer: () => {} };
  server.use(
    http.post(WAITLIST_CONFIRMATION_API_PATHS.confirmation, async () => {
      await new Promise<void>((resolve) => {
        held.answer = resolve;
      });

      return HttpResponse.json({ state: "reserved" });
    }),
  );

  return held;
}

function answeredByTheServer(path: string) {
  return {
    action: ({ request }: { request: Request }) =>
      fetcherOutcomeOf(async () => {
        const response = await fetch(request);

        if (!response.ok) {
          throw response;
        }

        return response;
      }),
    path,
  };
}

function openLink(fragment = `#${TOKEN}`) {
  window.history.replaceState(null, "", `${CONFIRM_ROUTE}${fragment}`);
  const router = createMemoryRouter(
    [
      {
        Component: WaitlistConfirmationRoute,
        ErrorBoundary: () => <p>{ROUTE_FAILURE_PROBE}</p>,
        path: CONFIRM_ROUTE,
      },
      { Component: () => <p>landing page</p>, path: "/" },
      answeredByTheServer(WAITLIST_CONFIRMATION_API_PATHS.resolution),
      answeredByTheServer(WAITLIST_CONFIRMATION_API_PATHS.confirmation),
    ],
    { initialEntries: [`${CONFIRM_ROUTE}${fragment}`] },
  );
  render(<RouterProvider router={router} />);
}

async function openReadyLink() {
  answerResolution("ready");
  openLink();
  await screen.findByRole("heading", { level: 1, name: "Confirm your email" });

  return screen.getByRole("button", { name: "Confirm my email" });
}

function expectNoSpotCount() {
  expect(document.body.textContent).not.toMatch(/\d+\s*spots?\b/i);
}

describe("the waitlist confirmation page", () => {
  it("is kept out of search results and titled for the confirmation", () => {
    // arrange
    // act
    const tags = meta({} as Parameters<typeof meta>[0]);

    // assert
    expect(tags).toEqual([
      { title: "Confirm your email | Evoa" },
      { name: "robots", content: "noindex" },
    ]);
  });

  it("shows a quiet status line while it checks the link", async () => {
    // arrange
    answerResolution("ready");

    // act
    openLink();

    // assert
    expect(screen.getByRole("status")).toHaveTextContent("Checking your link…");
    await screen.findByRole("button", { name: "Confirm my email" });
  });

  it("shows the confirm button for a fresh link, and confirms nothing until she presses it", async () => {
    // arrange
    answerResolution("ready");
    answerConfirmation("reserved");

    // act
    openLink();

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Confirm your email",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("main", { name: "Waitlist confirmation" }),
    ).toHaveAttribute("data-parity-root", "WaitlistConfirm");
    expect(screen.getByText("Waitlist")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirm my email" }),
    ).toBeEnabled();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(resolutionRequests).toEqual([{ token: TOKEN }]);
    expect(confirmationRequests).toEqual([]);
    expectNoSpotCount();
  });

  it("keeps the link out of the address bar and remembers it for a reload", async () => {
    // arrange
    answerResolution("ready");

    // act
    openLink();
    await screen.findByRole("button", { name: "Confirm my email" });

    // assert
    expect(window.location.hash).toBe("");
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBe(TOKEN);
  });

  it("tells her she is in when she presses with a reduced-price spot left, and moves focus to the new heading", async () => {
    // arrange
    const user = userEvent.setup();
    const button = await openReadyLink();
    answerConfirmation("reserved");

    // act
    await user.click(button);

    // assert
    const heading = await screen.findByRole("heading", {
      level: 1,
      name: "You're in.",
    });
    expect(heading).toHaveFocus();
    expect(
      screen.getByText(
        "Your email is confirmed and a reduced-price spot is yours. I'll email you when coaching opens.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Confirm my email" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(confirmationRequests).toEqual([{ token: TOKEN }]);
    expectNoSpotCount();
  });

  it("puts her on the list at regular pricing when the spots ran out before she pressed", async () => {
    // arrange
    const user = userEvent.setup();
    const button = await openReadyLink();
    answerConfirmation("regular");

    // act
    await user.click(button);

    // assert
    const heading = await screen.findByRole("heading", {
      level: 1,
      name: "You're on the list.",
    });
    expect(heading).toHaveFocus();
    expect(
      screen.getByText(/so this signup is at regular pricing/),
    ).toBeInTheDocument();
    expectNoSpotCount();
  });

  it.each([
    ["reserved", "You're in."],
    ["regular", "You're on the list."],
  ] as const)(
    "shows the %s outcome without a button when the link was already confirmed",
    async (state, heading) => {
      // arrange
      answerResolution(state);

      // act
      openLink();

      // assert
      expect(
        await screen.findByRole("heading", { level: 1, name: heading }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Back to home" }),
      ).toBeInTheDocument();
      expect(confirmationRequests).toEqual([]);
      expectNoSpotCount();
    },
  );

  it("says a link that is no longer valid cannot be used and offers the way home", async () => {
    // arrange
    answerResolution("invalid");

    // act
    openLink();

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "This link isn't valid anymore.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expectNoSpotCount();
  });

  it("shows the not-valid page without asking the server when she arrives with no link at all", async () => {
    // arrange
    answerResolution("ready");

    // act
    openLink("");

    // assert
    expect(
      await screen.findByRole("heading", {
        name: "This link isn't valid anymore.",
      }),
    ).toBeInTheDocument();
    expect(resolutionRequests).toEqual([]);
  });

  it("shows the not-valid page when the link was replaced between opening and pressing", async () => {
    // arrange
    const user = userEvent.setup();
    const button = await openReadyLink();
    answerConfirmation("invalid");

    // act
    await user.click(button);

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "This link isn't valid anymore.",
      }),
    ).toHaveFocus();
  });

  it("disables the button and marks it busy while the confirmation is in flight", async () => {
    // arrange
    const user = userEvent.setup();
    const button = await openReadyLink();
    const held = holdConfirmationAnswer();

    // act
    await user.click(button);

    // assert
    const busyButton = screen.getByRole("button", {
      name: "Confirming your email",
    });
    expect(busyButton).toBeDisabled();
    expect(busyButton).toHaveAttribute("aria-busy", "true");
    held.answer();
    expect(
      await screen.findByRole("heading", { name: "You're in." }),
    ).toBeInTheDocument();
  });

  it.each(["server error", "network error"] as const)(
    "keeps her on the page with an alert and a pressable button, focused, after a %s on the press",
    async (failure) => {
      // arrange
      const user = userEvent.setup();
      const button = await openReadyLink();
      failConfirmationWith(failure);

      // act
      await user.click(button);

      // assert
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Something went wrong on our end. Try again in a moment.",
      );
      expect(
        screen.getByRole("heading", { level: 1, name: "Confirm your email" }),
      ).toBeInTheDocument();
      const retry = screen.getByRole("button", { name: "Confirm my email" });
      expect(retry).toBeEnabled();
      expect(retry).toHaveFocus();
      expect(screen.queryByText(ROUTE_FAILURE_PROBE)).not.toBeInTheDocument();
    },
  );

  it("lets her press again after a failed press and confirms", async () => {
    // arrange
    const user = userEvent.setup();
    const button = await openReadyLink();
    failConfirmationWith("server error");
    await user.click(button);
    await screen.findByRole("alert");
    answerConfirmation("reserved");

    // act
    await user.click(screen.getByRole("button", { name: "Confirm my email" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "You're in." }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each(["server error", "network error"] as const)(
    "shows the failure page with Try again after a %s on opening, never the route's error page",
    async (failure) => {
      // arrange
      failResolutionWith(failure);

      // act
      openLink();

      // assert
      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Something went wrong on our end.",
        }),
      ).toBeInTheDocument();
      expect(screen.getByText("Try again in a moment.")).toBeInTheDocument();
      expect(screen.queryByText(ROUTE_FAILURE_PROBE)).not.toBeInTheDocument();
    },
  );

  it("opens the link again when she presses Try again", async () => {
    // arrange
    const user = userEvent.setup();
    failResolutionWith("server error");
    openLink();
    const tryAgain = await screen.findByRole("button", { name: "Try again" });
    answerResolution("ready");

    // act
    await user.click(tryAgain);

    // assert
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Confirm your email" }),
      ).toBeInTheDocument();
    });
    expect(resolutionRequests).toEqual([{ token: TOKEN }]);
  });
});
