// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { PropsWithChildren } from "react";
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

import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

import { BOOK_PATH } from "~/bounded-contexts/scheduling/public/paths";

// The shell composes AuthNavActions, which renders Clerk's SignInButton /
// SignOutButton. Those clone their child and wire an onClick into a live
// Clerk instance (see @clerk/react-router), which this shell integration
// test has no reason to stand up — none of these scenarios exercise sign-in,
// so the mock renders the child directly instead.
vi.mock("@clerk/react-router", () => ({
  SignInButton: ({ children }: PropsWithChildren) => children,
  SignOutButton: ({ children }: PropsWithChildren) => children,
}));

import { COACHING_BUNDLES } from "~/bounded-contexts/sales/subscriptions/domain/coaching-bundle";
import { presentBundleCards } from "~/bounded-contexts/sales/subscriptions/public/bundle-cards";
import { TURNSTILE_TEST_RESPONSE_TOKEN } from "~/shared/submission-checks/bot-detection-settings";
import type { WaitlistSnapshot } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import {
  RECORDING_ANSWER_STORAGE_KEY,
  storeRecordingAnswer,
} from "~/shared/visitor-analytics/recording-answer";
import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";
import type {
  UmamiPayload,
  UmamiTracker,
} from "~/shared/visitor-analytics/visitor-events";
import HomeRoute from "~/surfaces/public-site/pages/home/home";
import PricingRoute from "~/surfaces/public-site/pages/pricing/pricing";
import TermsRoute from "~/bounded-contexts/legal/legal/ui/public/terms-page";
import {
  WAITLIST_API_PATH,
  waitlistApiUrl,
} from "~/bounded-contexts/sales/waitlist/ui/public/api-client";

import PublicLayoutRoute, { shouldRevalidate } from "./layout";

const server = setupServer();
const uiIntegrationWait = { timeout: 5_000 } as const;
let shellLoadCount = 0;

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const VISITOR_ANALYTICS = {
  scriptSrc: "/_va/script.js",
  recorderSrc: "/_va/recorder.js",
  websiteId: "11111111-1111-4111-8111-111111111111",
} satisfies VisitorAnalyticsConfig;

const MIDDLE_LINE_MARGIN = "-50% 0px -50% 0px";

type DomSettings = { handleDisabledFileLoadingAsSuccess: boolean };

const intersectionObservers: IntersectionObserverStub[] = [];
const domSettings = (
  window as unknown as { happyDOM: { settings: DomSettings } }
).happyDOM.settings;

class IntersectionObserverStub {
  readonly observed: Element[] = [];

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options: IntersectionObserverInit = {},
  ) {
    intersectionObservers.push(this);
  }

  disconnect() {}

  observe(target: Element) {
    this.observed.push(target);
  }

  takeRecords() {
    return [];
  }

  unobserve() {}
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  server.resetHandlers();
  shellLoadCount = 0;
  intersectionObservers.length = 0;
  domSettings.handleDisabledFileLoadingAsSuccess = false;
  vi.unstubAllGlobals();
  localStorage.removeItem(RECORDING_ANSWER_STORAGE_KEY);
  for (const script of recorderScripts()) {
    script.remove();
  }
});

afterAll(() => {
  server.close();
});

function createWaitlist(
  overrides?: Partial<WaitlistSnapshot>,
): WaitlistSnapshot {
  return {
    reducedPricingPlaces: { remaining: 10, total: 10 },
    enabled: true,
    offer: activeOffer,
    ...overrides,
  };
}

function renderPublicShell(
  initialEntry: "/" | "/pricing" | "/terms" | `/?${string}`,
  waitlist: WaitlistSnapshot,
  visitorAnalytics: VisitorAnalyticsConfig = null,
) {
  const router = createMemoryRouter(
    [
      {
        children: [
          { index: true, element: <HomeRoute /> },
          {
            element: <PricingRoute />,
            loader: () => ({
              cards: presentBundleCards(COACHING_BUNDLES, "regular"),
              waitlist: presentWaitlist(waitlist),
            }),
            path: "pricing",
          },
          { element: <TermsRoute />, path: "terms" },
        ],
        element: <PublicLayoutRoute />,
        loader: () => {
          shellLoadCount += 1;

          return {
            botDetection: STATIC_BOT_DETECTION,
            session: { kind: "anonymous" },
            savedStoreCurrency: null,
            storePath: "/store",
            visitorAnalytics,
            waitlist: presentWaitlist(waitlist),
          };
        },
        path: "/",
        shouldRevalidate,
      },
      { element: <h1>Portal</h1>, path: "/client" },
      {
        action: async ({ request }) => fetch(request),
        path: WAITLIST_API_PATH,
      },
    ],
    { initialEntries: [initialEntry] },
  );

  render(<RouterProvider router={router} />);

  return router;
}

function renderPublicHomeShell(waitlist: WaitlistSnapshot = createWaitlist()) {
  renderPublicShell("/", waitlist);
}

function mockWaitlistSubmit(
  handler: (request: Request) => Response | Promise<Response>,
) {
  server.use(http.post(waitlistApiUrl(), ({ request }) => handler(request)));
}

function getFooterCta() {
  return within(getPublicFooter()).getByRole("region", { name: /\S/ });
}

function getPublicFooter() {
  const publicFooters = screen.getAllByRole("contentinfo");

  expect(publicFooters).toHaveLength(1);

  return publicFooters[0];
}

function getWaitlistForms() {
  const forms = screen
    .queryAllByRole("textbox", { name: /\S/ })
    .map((textbox) => textbox.closest("form"))
    .filter(
      (form): form is HTMLFormElement =>
        form instanceof HTMLFormElement &&
        form.getAttribute("action") === "/api/waitlist",
    );

  return Array.from(new Set(forms));
}

function getFormEmailInput(form: HTMLFormElement) {
  return within(form).getByRole("textbox", { name: /\S/ }) as HTMLInputElement;
}

function getSubmitButton(form: HTMLFormElement) {
  return within(form).getByRole("button", { name: /\S/ }) as HTMLButtonElement;
}

function sectionsOfEachWatcher() {
  return intersectionObservers
    .filter(({ options }) => options.rootMargin === MIDDLE_LINE_MARGIN)
    .map(({ observed }) =>
      observed.map((section) => section.getAttribute("data-visitor-section")),
    );
}

async function openPublicPage(
  initialEntry: "/" | "/pricing",
  visitorAnalytics: VisitorAnalyticsConfig,
) {
  cleanup();
  intersectionObservers.length = 0;
  const router = renderPublicShell(
    initialEntry,
    createWaitlist(),
    visitorAnalytics,
  );
  await screen.findByRole("contentinfo", {}, uiIntegrationWait);
  await act(async () => {});

  return router;
}

function recorderScripts(): HTMLScriptElement[] {
  return Array.from(
    document.querySelectorAll<HTMLScriptElement>(
      `script[src="${VISITOR_ANALYTICS.recorderSrc}"]`,
    ),
  );
}

function moveMiddleLineOnto(name: string) {
  const observer = intersectionObservers.find(
    ({ options }) => options.rootMargin === MIDDLE_LINE_MARGIN,
  );
  const target = observer?.observed.find(
    (section) => section.getAttribute("data-visitor-section") === name,
  );

  if (observer === undefined || target === undefined) {
    throw new Error(`Expected the ${name} section to be watched.`);
  }

  act(() => {
    observer.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      observer as unknown as IntersectionObserver,
    );
  });
}

function getLinksByHref(container: HTMLElement, href: string) {
  return within(container)
    .queryAllByRole("link", { name: /\S/ })
    .filter((link) => link.getAttribute("href") === href);
}

describe("public layout UI integration", () => {
  it("sends the campaign tags of the landing link with a signup made on another page, storing none in the browser", async () => {
    // arrange
    const user = userEvent.setup();
    const submissions: FormData[] = [];
    mockWaitlistSubmit(async (request) => {
      submissions.push(await request.formData());

      return HttpResponse.json({ success: true }, { status: 201 });
    });
    const router = renderPublicShell(
      "/?utm_source=instagram&utm_campaign=launch%20week&fbclid=abc",
      createWaitlist(),
    );
    await screen.findByRole("contentinfo", {}, uiIntegrationWait);

    // act
    await user.click(screen.getAllByRole("link", { name: "Pricing" })[0]!);
    await waitFor(() => expect(getWaitlistForms()).toHaveLength(1));
    const [form] = getWaitlistForms();
    await user.type(getFormEmailInput(form!), "eli@example.com");
    await user.click(getSubmitButton(form!));
    await screen.findByText("One more step.");

    // assert
    expect(router.state.location).toMatchObject({
      pathname: "/pricing",
      search: "",
    });
    expect(
      [...submissions[0]!].filter(([name]) => name !== "cf-turnstile-response"),
    ).toEqual([
      ["email", "eli@example.com"],
      ["utm_source", "instagram"],
      ["utm_campaign", "launch week"],
    ]);
    expect(submissions).toHaveLength(1);
    expect(
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
    ).not.toContain("instagram");
    expect(document.cookie).not.toContain("instagram");
  });

  it("watches landing sections only on the landing page and only with analytics configured", async () => {
    // arrange
    vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);
    // happy-dom loads no script, and logs an error for the tracker's unless told to pass it.
    domSettings.handleDisabledFileLoadingAsSuccess = true;

    // act
    await openPublicPage("/", VISITOR_ANALYTICS);
    const watchersOnLanding = sectionsOfEachWatcher();
    await openPublicPage("/pricing", VISITOR_ANALYTICS);
    const watchersOnPricing = sectionsOfEachWatcher();
    await openPublicPage("/", null);
    const watchersWithoutAnalytics = sectionsOfEachWatcher();

    // assert
    expect(watchersOnLanding).toEqual([
      [
        "Hero",
        "App preview",
        "Workouts",
        "Nutrition",
        "Cycle nutrition",
        "About",
        "My method",
        "Footer sign-up",
      ],
    ]);
    expect(watchersOnPricing).toEqual([]);
    expect(watchersWithoutAnalytics).toEqual([]);
  });

  it("reports the last section's time when the visitor leaves the public site", async () => {
    // arrange
    const track = vi.fn<UmamiTracker["track"]>().mockResolvedValue(undefined);
    vi.stubGlobal("umami", { track });
    vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);
    domSettings.handleDisabledFileLoadingAsSuccess = true;
    const router = await openPublicPage("/", VISITOR_ANALYTICS);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    moveMiddleLineOnto("Workouts");
    act(() => vi.advanceTimersByTime(6000));
    track.mockClear();

    // act
    await act(() => router.navigate("/client"));

    // assert
    const trackerProps: UmamiPayload = { referrer: "", title: "", url: "" };
    expect(track.mock.calls.map(([build]) => build(trackerProps))).toEqual([
      expect.objectContaining({
        data: { seconds: 5 },
        name: "Section time: Workouts",
        url: "/",
      }),
    ]);
  });

  it("loads the recorder for a visitor who allowed it, once the page view was sent", async () => {
    // arrange
    const track = vi.fn<UmamiTracker["track"]>().mockResolvedValue(undefined);
    vi.stubGlobal("umami", { track });
    domSettings.handleDisabledFileLoadingAsSuccess = true;
    storeRecordingAnswer("allowed", new Date());

    // act
    await openPublicPage("/pricing", VISITOR_ANALYTICS);

    // assert
    await waitFor(
      () => expect(recorderScripts()).toHaveLength(1),
      uiIntegrationWait,
    );
    expect(recorderScripts()[0]).toHaveAttribute(
      "data-website-id",
      VISITOR_ANALYTICS.websiteId,
    );
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("loads no recorder for a visitor who allowed it when analytics is not configured", async () => {
    // arrange
    const track = vi.fn<UmamiTracker["track"]>().mockResolvedValue(undefined);
    vi.stubGlobal("umami", { track });
    storeRecordingAnswer("allowed", new Date());
    await openPublicPage("/pricing", null);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    // act
    act(() => vi.advanceTimersByTime(60_000));

    // assert
    expect(recorderScripts()).toEqual([]);
  });

  it.each(["/", "/pricing"] as const)(
    "asks about optional analytics after the footer of %s and offers the preferences in it",
    async (address) => {
      // arrange
      domSettings.handleDisabledFileLoadingAsSuccess = true;

      // act
      await openPublicPage(address, VISITOR_ANALYTICS);

      // assert
      const notice = await screen.findByRole(
        "region",
        { name: "Optional analytics" },
        uiIntegrationWait,
      );
      const publicFooter = getPublicFooter();
      const legalNavigation = within(publicFooter).getByRole("navigation", {
        name: "Legal",
      });
      expect(publicFooter.parentElement?.nextElementSibling).toBe(notice);
      expect(
        Array.from(legalNavigation.children, (item) => item.textContent),
      ).toEqual([
        "Privacy Policy",
        "Terms & Conditions",
        "Analytics preferences",
      ]);
    },
  );

  it("asks nothing about analytics and offers no preferences when analytics is not configured", async () => {
    // arrange
    await openPublicPage("/pricing", null);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    // act
    act(() => vi.advanceTimersByTime(60_000));

    // assert
    expect(
      screen.queryByRole("region", { name: "Optional analytics" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Analytics preferences" }),
    ).not.toBeInTheDocument();
  });

  it("holds the question back on a phone until the hero's video controls are clear of it", async () => {
    // arrange
    domSettings.handleDisabledFileLoadingAsSuccess = true;
    stubMatchMedia((query) => matchesNarrowerThan(query, 320));
    await openPublicPage("/", VISITOR_ANALYTICS);
    const heroVideoControls = screen.getByRole("button", {
      name: "Restart hero video",
    }).parentElement;

    if (heroVideoControls === null) {
      throw new Error("Expected the hero's video controls.");
    }

    const controlsBox = vi
      .spyOn(heroVideoControls, "getBoundingClientRect")
      .mockReturnValue({ bottom: 624 } as DOMRect);
    const notice = await screen.findByRole(
      "region",
      { name: "Optional analytics" },
      uiIntegrationWait,
    );
    const isHeldBackAtTheTop = notice.classList.contains("invisible");

    // act
    controlsBox.mockReturnValue({ bottom: 0 } as DOMRect);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });

    // assert
    expect(isHeldBackAtTheTop).toBe(true);
    expect(notice).not.toHaveClass("invisible");
  });

  it("renders the Legal footer without the homepage CTA on a non-home public route", async () => {
    // arrange
    // act
    renderPublicShell("/terms", createWaitlist());

    // assert
    expect(
      await screen.findByRole("article", {}, uiIntegrationWait),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);

    const publicFooter = getPublicFooter();
    const legalNavigation = within(publicFooter).getByRole("navigation", {
      name: /\S/,
    });

    expect(getLinksByHref(legalNavigation, "/privacy")).toHaveLength(1);
    expect(getLinksByHref(legalNavigation, "/terms")).toHaveLength(1);
    expect(within(publicFooter).queryByRole("region")).not.toBeInTheDocument();
  });

  it("renders the live availability from the loader", async () => {
    // arrange
    // act
    renderPublicHomeShell();

    // assert
    expect(
      await screen.findByRole("status", {}, uiIntegrationWait),
    ).toHaveTextContent("10 spots left");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
    expect(
      screen.getAllByRole("heading", { level: 2, name: /\S/ }).length,
    ).toBeGreaterThan(0);
    const publicFooter = getPublicFooter();
    const footerCta = within(publicFooter).getByRole("region", { name: /\S/ });
    const legalNavigation = within(publicFooter).getByRole("navigation", {
      name: /\S/,
    });

    expect(footerCta).toContainElement(legalNavigation);
    expect(getWaitlistForms()).toHaveLength(2);
    expect(
      getLinksByHref(screen.getByRole("main", { name: /\S/ }), BOOK_PATH),
    ).toHaveLength(0);
  });

  it("shows closed availability and keeps both forms usable", async () => {
    // arrange
    const user = userEvent.setup();

    // act
    renderPublicHomeShell(
      createWaitlist({
        reducedPricingPlaces: { remaining: 0, total: 10 },
      }),
    );

    await screen.findByRole("contentinfo", {}, uiIntegrationWait);
    const footer = getFooterCta();
    await screen.findByText("This round is full", {}, uiIntegrationWait);
    for (const form of getWaitlistForms()) {
      await user.type(getFormEmailInput(form), "visitor@example.com");
    }

    // assert
    expect(getWaitlistForms().some((form) => footer.contains(form))).toBe(true);
    expect(
      getWaitlistForms().every((form) => !getSubmitButton(form).disabled),
    ).toBe(true);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows normal footer CTA links when the loader disables waitlist mode", async () => {
    // arrange
    // act
    renderPublicHomeShell(
      createWaitlist({
        enabled: false,
        reducedPricingPlaces: { remaining: 0, total: 10 },
      }),
    );

    await screen.findByRole("contentinfo", {}, uiIntegrationWait);
    const footer = getFooterCta();

    // assert
    await waitFor(() => {
      expect(getWaitlistForms().some((form) => footer.contains(form))).toBe(
        false,
      );
    }, uiIntegrationWait);
    expect(getLinksByHref(footer, "/store")).toHaveLength(1);
    expect(getLinksByHref(footer, "/pricing")).toHaveLength(1);
  });

  it("submits the footer waitlist form without an immediate availability refetch", async () => {
    // arrange
    const user = userEvent.setup();
    const requests: string[] = [];
    let submittedEmail: FormDataEntryValue | null = null;

    mockWaitlistSubmit(async (request) => {
      requests.push("POST");
      submittedEmail = (await request.formData()).get("email");

      return HttpResponse.json({ success: true });
    });

    renderPublicHomeShell(
      createWaitlist({
        reducedPricingPlaces: { remaining: 2, total: 10 },
      }),
    );

    await screen.findByRole("status", {}, uiIntegrationWait);

    const footer = getFooterCta();

    // act
    const footerForm = footer.querySelector<HTMLFormElement>("form");

    if (!footerForm) {
      throw new Error(
        "Expected the footer call to action to contain a waitlist form.",
      );
    }

    await user.type(getFormEmailInput(footerForm), "footer@example.com");
    await user.click(getSubmitButton(footerForm));

    // assert
    await waitFor(() => {
      expect(requests).toEqual(["POST"]);
      expect(submittedEmail).toBe("footer@example.com");
      expect(getWaitlistForms().some((form) => footer.contains(form))).toBe(
        false,
      );
      expect(screen.getAllByRole("status")).toHaveLength(1);
      expect(shellLoadCount).toBe(1);
    }, uiIntegrationWait);
  });

  it("keeps forms usable when live data is unavailable", async () => {
    // arrange
    const user = userEvent.setup();

    // act
    renderPublicHomeShell(createWaitlist({ reducedPricingPlaces: null }));
    await screen.findByRole("main", { name: /\S/ }, uiIntegrationWait);
    const footer = getFooterCta();
    for (const form of getWaitlistForms()) {
      await user.type(getFormEmailInput(form), "visitor@example.com");
    }

    // assert
    await waitFor(() => {
      expect(screen.getAllByRole("alert")).toHaveLength(1);
    }, uiIntegrationWait);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(getWaitlistForms().some((form) => footer.contains(form))).toBe(true);
    expect(
      getWaitlistForms().every((form) => !getSubmitButton(form).disabled),
    ).toBe(true);
  });

  it("renders normal mode from the loader", async () => {
    // arrange
    // act
    renderPublicHomeShell(createWaitlist({ enabled: false }));
    const main = await screen.findByRole(
      "main",
      { name: /\S/ },
      uiIntegrationWait,
    );

    // assert
    await waitFor(() => {
      expect(getWaitlistForms()).toHaveLength(0);
    }, uiIntegrationWait);
    expect(getLinksByHref(main, BOOK_PATH).length).toBeGreaterThanOrEqual(2);
    expect(getLinksByHref(main, "/pricing").length).toBeGreaterThanOrEqual(1);
  });

  it("includes the platform capabilities section and swaps the phone view from the home shell", async () => {
    // arrange
    const user = userEvent.setup();

    renderPublicHomeShell();

    await waitFor(() => {
      expect(
        screen
          .getAllByRole("button", { name: /\S/ })
          .some((button) => button.getAttribute("aria-pressed") === "false"),
      ).toBe(true);
    }, uiIntegrationWait);
    const appCapabilitiesGroupCount = screen.getAllByRole("group", {
      name: /\S/,
    }).length;
    const capabilityButtons = screen
      .getAllByRole("button", { name: /\S/ })
      .filter((button) => button.hasAttribute("aria-pressed"));
    const previouslyPressedButton = capabilityButtons.find(
      (button) => button.getAttribute("aria-pressed") === "true",
    );
    const nextCapabilityButton = capabilityButtons.find(
      (button) => button.getAttribute("aria-pressed") === "false",
    );

    if (!previouslyPressedButton || !nextCapabilityButton) {
      throw new Error(
        "Expected active and inactive platform capability controls.",
      );
    }

    // act
    await user.click(nextCapabilityButton);

    // assert
    expect(appCapabilitiesGroupCount).toBeGreaterThanOrEqual(2);
    expect(previouslyPressedButton).toHaveAttribute("aria-pressed", "false");
    expect(nextCapabilityButton).toHaveAttribute("aria-pressed", "true");
  });
});
