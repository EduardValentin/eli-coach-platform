// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { StrictMode } from "react";
import {
  createMemoryRouter,
  RouterContextProvider,
  RouterProvider,
  type LoaderFunctionArgs,
} from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { RuntimeConfig } from "~/composition-root/platform-composition.server";
import { fetcherOutcomeOf } from "~/shared/http";
import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";
import type {
  UmamiPayload,
  UmamiTracker,
} from "~/shared/visitor-analytics/visitor-events";
import { WAITLIST_CONFIRMATION_API_PATHS } from "~/bounded-contexts/sales/waitlist/public/paths";

import { meta } from "./waitlist-confirmation";

const TOKEN = "tok_waitlist_confirmation_token";
const STORAGE_KEY = "waitlist:confirmation";
const CONFIRM_ROUTE = "/waitlist/confirm";
const ROUTE_FAILURE_PROBE = "route error boundary";
const VISITOR_ANALYTICS = {
  scriptSrc: "/_va/script.js",
  recorderSrc: "/_va/recorder.js",
  websiteId: "11111111-1111-4111-8111-111111111111",
} satisfies VisitorAnalyticsConfig;
const TRACKER_PROPS = {
  referrer: `https://mail.example/inbox?id=${TOKEN}`,
  title: "Tracker title",
  url: `${CONFIRM_ROUTE}#${TOKEN}`,
} satisfies UmamiPayload;

type Answer = "ready" | "reserved" | "regular" | "invalid";

type DomSettings = { handleDisabledFileLoadingAsSuccess: boolean };

const server = setupServer();
const track = vi.fn<UmamiTracker["track"]>();
const domSettings = (
  window as unknown as { happyDOM: { settings: DomSettings } }
).happyDOM.settings;

let resolutionRequests: unknown[] = [];
let confirmationRequests: unknown[] = [];
let confirmationRoute: typeof import("./waitlist-confirmation");
let runtimeConfigContext: typeof import("~/composition-root/guards/runtime-config-context.server").runtimeConfigContext;

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(async () => {
  // The tracker remembers one document's visit, so each test loads it afresh.
  vi.resetModules();
  confirmationRoute = await import("./waitlist-confirmation");
  ({ runtimeConfigContext } =
    await import("~/composition-root/guards/runtime-config-context.server"));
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

function openLink(
  fragment = `#${TOKEN}`,
  visitorAnalytics: VisitorAnalyticsConfig = null,
) {
  render(
    <RouterProvider router={createLinkRouter(fragment, visitorAnalytics)} />,
  );
}

function createLinkRouter(
  fragment: string,
  visitorAnalytics: VisitorAnalyticsConfig,
) {
  window.history.replaceState(null, "", `${CONFIRM_ROUTE}${fragment}`);
  const { default: WaitlistConfirmationRoute, loader } = confirmationRoute;
  const context = new RouterContextProvider();
  context.set(runtimeConfigContext, { visitorAnalytics } as RuntimeConfig);

  return createMemoryRouter(
    [
      {
        Component: WaitlistConfirmationRoute,
        ErrorBoundary: () => <p>{ROUTE_FAILURE_PROBE}</p>,
        id: "confirmation",
        loader,
        path: CONFIRM_ROUTE,
      },
      { Component: () => <p>landing page</p>, path: "/" },
      answeredByTheServer(WAITLIST_CONFIRMATION_API_PATHS.resolution),
      answeredByTheServer(WAITLIST_CONFIRMATION_API_PATHS.confirmation),
    ],
    {
      getContext: () => context,
      hydrationData: {
        loaderData: {
          confirmation: loader({ context } as unknown as LoaderFunctionArgs),
        },
      },
      initialEntries: [`${CONFIRM_ROUTE}${fragment}`],
    },
  );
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
    ).toBeInTheDocument();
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

describe("visitor analytics on the waitlist confirmation page", () => {
  beforeEach(() => {
    // happy-dom loads no script, and logs an error for the tracker's unless told to pass it.
    domSettings.handleDisabledFileLoadingAsSuccess = true;
    track.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal("umami", { track });
    Object.defineProperty(document, "referrer", {
      configurable: true,
      value: TRACKER_PROPS.referrer,
    });
  });

  afterEach(() => {
    domSettings.handleDisabledFileLoadingAsSuccess = false;
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "referrer");

    expectNoTokenSent();
  });

  it("loads no tracker when analytics is not configured", async () => {
    // arrange
    const user = userEvent.setup();
    const scriptsBefore = Array.from(document.scripts);
    answerResolution("ready");
    answerConfirmation("reserved");

    // act
    openLink();
    await pressConfirm(user);
    await screen.findByRole("heading", { name: "You're in." });

    // assert
    expect(Array.from(document.scripts)).toEqual(scriptsBefore);
    expect(track).not.toHaveBeenCalled();
  });

  it("loads the tracker with the site id and automatic tracking off when analytics is configured", async () => {
    // arrange
    answerResolution("ready");

    // act
    await openTrackedLink("Confirm your email");

    // assert
    const script = document.querySelector(
      `script[src="${VISITOR_ANALYTICS.scriptSrc}"]`,
    );
    expect(script).toHaveAttribute(
      "data-website-id",
      VISITOR_ANALYTICS.websiteId,
    );
    expect(script).toHaveAttribute("data-auto-track", "false");
  });

  it("sends one page view for /waitlist/confirm", async () => {
    // arrange
    answerResolution("ready");

    // act
    await openTrackedLink("Confirm your email");

    // assert
    expect(sentPayloads()).toEqual([
      {
        referrer: "https://mail.example/inbox",
        title: document.title,
        url: CONFIRM_ROUTE,
      },
    ]);
  });

  it.each([
    ["reserved", "You're in.", "Reserved spot"],
    ["regular", "You're on the list.", "Regular pricing"],
  ] as const)(
    "reports a confirmed email with %s pricing after the press",
    async (state, heading, pricing) => {
      // arrange
      const user = userEvent.setup();
      answerResolution("ready");
      answerConfirmation(state);
      await openTrackedLink("Confirm your email");

      // act
      await pressConfirm(user);
      await screen.findByRole("heading", { name: heading });

      // assert
      expect(sentSignals()).toEqual([
        {
          data: { pricing },
          name: "Waitlist email confirmed",
          referrer: "",
          title: document.title,
          url: CONFIRM_ROUTE,
        },
      ]);
    },
  );

  it("reports one confirmed email when the press succeeds after a failed one", async () => {
    // arrange
    const user = userEvent.setup();
    answerResolution("ready");
    failConfirmationWith("server error");
    await openTrackedLink("Confirm your email");
    await pressConfirm(user);
    await screen.findByRole("alert");
    const signalsAfterFailure = sentSignals();
    answerConfirmation("reserved");

    // act
    await pressConfirm(user);
    await screen.findByRole("heading", { name: "You're in." });

    // assert
    expect(signalsAfterFailure).toEqual([]);
    expect(sentSignals()).toHaveLength(1);
  });

  it.each([
    ["reserved", "You're in."],
    ["regular", "You're on the list."],
    ["invalid", "This link isn't valid anymore."],
  ] as const)(
    "reports nothing when the link opens as already %s",
    async (state, heading) => {
      // arrange
      answerResolution(state);

      // act
      await openTrackedLink(heading);

      // assert
      expectOnlyThePageView();
    },
  );

  it.each(["server error", "network error"] as const)(
    "reports nothing for a %s on opening",
    async (failure) => {
      // arrange
      failResolutionWith(failure);

      // act
      await openTrackedLink("Something went wrong on our end.");

      // assert
      expectOnlyThePageView();
    },
  );

  it.each(["server error", "network error"] as const)(
    "reports nothing for a %s on the press",
    async (failure) => {
      // arrange
      const user = userEvent.setup();
      answerResolution("ready");
      failConfirmationWith(failure);
      await openTrackedLink("Confirm your email");

      // act
      await pressConfirm(user);
      await screen.findByRole("alert");

      // assert
      expectOnlyThePageView();
    },
  );

  it("reports nothing when the link stopped being valid before the press", async () => {
    // arrange
    const user = userEvent.setup();
    answerResolution("ready");
    answerConfirmation("invalid");
    await openTrackedLink("Confirm your email");

    // act
    await pressConfirm(user);
    await screen.findByRole("heading", {
      name: "This link isn't valid anymore.",
    });

    // assert
    expectOnlyThePageView();
  });

  it("never sends the token, even when the script loads after the press", async () => {
    // arrange
    const user = userEvent.setup();
    vi.stubGlobal("umami", undefined);
    answerResolution("ready");
    answerConfirmation("reserved");
    await openTrackedLink("Confirm your email");
    await pressConfirm(user);
    await screen.findByRole("heading", { name: "You're in." });

    // act
    vi.stubGlobal("umami", { track });
    document
      .querySelector(`script[src="${VISITOR_ANALYTICS.scriptSrc}"]`)
      ?.dispatchEvent(new Event("load"));

    // assert
    expect(sentPayloads()).toHaveLength(2);
    expectNoTokenSent();
  });

  it("sends one page view and one confirmed signal under StrictMode", async () => {
    // arrange
    const user = userEvent.setup();
    answerResolution("ready");
    answerConfirmation("reserved");
    render(
      <StrictMode>
        <RouterProvider
          router={createLinkRouter(`#${TOKEN}`, VISITOR_ANALYTICS)}
        />
      </StrictMode>,
    );

    // act
    await pressConfirm(user);
    await screen.findByRole("heading", { name: "You're in." });

    // assert
    expect(sentPayloads().map(({ name }) => name)).toEqual([
      undefined,
      "Waitlist email confirmed",
    ]);
  });
});

async function openTrackedLink(heading: string) {
  openLink(`#${TOKEN}`, VISITOR_ANALYTICS);
  await screen.findByRole("heading", { level: 1, name: heading });
}

async function pressConfirm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole("button", { name: "Confirm my email" }),
  );
}

function sentPayloads() {
  return track.mock.calls.map(([build]) => build(TRACKER_PROPS));
}

function sentSignals() {
  return sentPayloads().filter(({ name }) => name !== undefined);
}

function expectOnlyThePageView() {
  expect(sentPayloads()).toHaveLength(1);
  expect(sentSignals()).toEqual([]);
}

function expectNoTokenSent() {
  for (const payload of sentPayloads()) {
    const sent = JSON.stringify(payload);
    expect(sent).not.toContain(TOKEN);
    expect(sent).not.toContain("#");
  }
}
