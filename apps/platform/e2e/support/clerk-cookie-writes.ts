import { performance } from "node:perf_hooks";

import {
  type APIRequestContext,
  expect,
  type Page,
  type Request,
  type Response,
  type Route,
} from "@playwright/test";

const QUIET_AFTER_ANSWER_MS = 100;
const STILL_FOR_MS = 300;
const ANSWER_DUE_WITHIN_MS = 1_500;
const LONGEST_HOLD_MS = 5_000;
const POLL_INTERVAL_MS = 10;
const DEV_BROWSER = "__clerk_db_jwt";
const CLIENT_ACTIVITY = "__client_uat";
const SESSION = "__session";
const CLERK_COOKIE_FAMILIES = [DEV_BROWSER, CLIENT_ACTIVITY, SESSION] as const;
const SIGNED_OUT_CLIENT_ACTIVITY = "0";
const FIRST_REDIRECT_STATUS = 300;
const FIRST_NON_REDIRECT_STATUS = 400;
export const SUBMIT_ATTEMPTS = 4;
const REQUEST_HOLD_TIMED_OUT = `A page.request call was sent after ${LONGEST_HOLD_MS} ms although Clerk was not idle.`;
const APP_HOLD_TIMED_OUT = `An app request was sent after ${LONGEST_HOLD_MS} ms although Clerk's cookies had not settled.`;
const AUTHENTICATED_RESOURCE_TYPES = new Set(["document", "fetch", "xhr"]);
const DEV_SERVER_ASSET_PATH = /^\/(?:src\/|@|node_modules\/|__manifest)/;
const BROWSER_API_REQUEST_METHODS = [
  "fetch",
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "head",
] as const;

type BrowserCookie = { name: string; value: string };

type DevBrowserHistory = { devBrowserSeen: boolean };

// Clerk's development browser rewrites its cookies after every Frontend API
// answer by removing them and setting them again, suffixed first. A request
// the app receives in between reads as signed out.
export function clerkCookiesWhole(
  cookies: readonly Pick<BrowserCookie, "name">[],
  history: DevBrowserHistory,
): boolean {
  const has = (name: string) => cookies.some((cookie) => cookie.name === name);
  const hasSuffixed = (family: string) =>
    cookies.some((cookie) => cookie.name.startsWith(`${family}_`));

  const everySuffixedHasItsPlain = CLERK_COOKIE_FAMILIES.every(
    (family) => !hasSuffixed(family) || has(family),
  );
  const devBrowserKept = !history.devBrowserSeen || has(DEV_BROWSER);
  const sessionHasActivity = !has(SESSION) || has(CLIENT_ACTIVITY);

  return everySuffixedHasItsPlain && devBrowserKept && sessionHasActivity;
}

// Clerk rewrites its cookies from an answer, so only an answer opens a gap. The
// browser reads the cookies for a request only once its hold ends, and answers
// to requests Clerk sent together land a few milliseconds apart, so the quiet
// time after one can end just as the next lands. A request the app sends
// therefore also waits for the answers due to requests awaited when it was
// sent, but not for requests Clerk asks later: its chained token refreshes
// would stall the app. An answer still missing after ANSWER_DUE_WITHIN_MS no
// longer lands with its batch, and one that never comes must not hold the app.
// A request the test sends waits out every answer still to come: idle.
export class ClerkFrontendActivity {
  private lastAnsweredAt = Number.NEGATIVE_INFINITY;
  private readonly awaitingAnswerSince = new Map<unknown, number>();

  asked(request: unknown, at: number): void {
    this.awaitingAnswerSince.set(request, at);
  }

  awaitedNow(): ReadonlySet<unknown> {
    return new Set(this.awaitingAnswerSince.keys());
  }

  hasNoAnswerDue(
    requests: ReadonlySet<unknown>,
    dueWithinMs: number,
    at: number,
  ): boolean {
    return [...requests].every(
      (request) => !this.isAnswerDue(request, dueWithinMs, at),
    );
  }

  private isAnswerDue(
    request: unknown,
    dueWithinMs: number,
    at: number,
  ): boolean {
    const askedAt = this.awaitingAnswerSince.get(request);
    return askedAt !== undefined && at - askedAt < dueWithinMs;
  }

  answered(request: unknown, at: number): void {
    this.awaitingAnswerSince.delete(request);
    this.lastAnsweredAt = at;
  }

  documentReplaced(): void {
    this.awaitingAnswerSince.clear();
  }

  isQuiet(at: number): boolean {
    return at - this.lastAnsweredAt >= QUIET_AFTER_ANSWER_MS;
  }

  isIdle(at: number): boolean {
    return this.awaitingAnswerSince.size === 0 && this.isQuiet(at);
  }
}

// A rewrite gap lasts milliseconds. Cookies that stay the same for longer are
// not being rewritten, whatever shape they are in: a test cleared them, or a
// sign-out left them that way.
export class ClerkCookieStillness {
  private signature = "";
  private since = Number.POSITIVE_INFINITY;

  observe(cookies: readonly Pick<BrowserCookie, "name">[], at: number): void {
    const signature = cookies
      .map((cookie) => cookie.name)
      .sort()
      .join("|");

    if (signature === this.signature) return;

    this.signature = signature;
    this.since = at;
  }

  isStill(at: number): boolean {
    return at - this.since >= STILL_FOR_MS;
  }
}

function isAuthenticatedAppRequest(request: Request): boolean {
  return (
    AUTHENTICATED_RESOURCE_TYPES.has(request.resourceType()) &&
    !DEV_SERVER_ASSET_PATH.test(new URL(request.url()).pathname)
  );
}

export function isRedirect(status: number): boolean {
  return status >= FIRST_REDIRECT_STATUS && status < FIRST_NON_REDIRECT_STATUS;
}

function bringsNewDocument(page: Page, response: Response): boolean {
  const request = response.request();

  return (
    request.isNavigationRequest() &&
    request.frame() === page.mainFrame() &&
    !isRedirect(response.status())
  );
}

// Clerk's testing token fetches each Frontend API answer itself, and a request
// a new document cut off mid-fetch is never reported finished or failed, but it
// can no longer write cookies either.
const activities = new WeakMap<Page, ClerkFrontendActivity>();

export function clerkActivityOf(page: Page): ClerkFrontendActivity {
  const known = activities.get(page);
  if (known) return known;

  const activity = trackClerkFrontendActivity(page);
  activities.set(page, activity);
  return activity;
}

function trackClerkFrontendActivity(page: Page): ClerkFrontendActivity {
  const activity = new ClerkFrontendActivity();
  const frontendApiHost = process.env.CLERK_FAPI;
  const isFrontendApiRequest = (request: Request): boolean =>
    new URL(request.url()).host === frontendApiHost;

  const asked = (request: Request): void => {
    if (isFrontendApiRequest(request)) {
      activity.asked(request, performance.now());
    }
  };
  const answered = (request: Request): void => {
    if (isFrontendApiRequest(request)) {
      activity.answered(request, performance.now());
    }
  };
  page.on("request", asked);
  page.on("requestfinished", answered);
  page.on("requestfailed", answered);
  page.on("response", (response) => {
    answered(response.request());
    if (bringsNewDocument(page, response)) activity.documentReplaced();
  });

  return activity;
}

export class ClerkCookieProbe {
  private readonly stillness = new ClerkCookieStillness();
  private readonly history: DevBrowserHistory = { devBrowserSeen: false };

  constructor(
    private readonly page: Page,
    private readonly appUrl: string,
  ) {}

  async areWhole(): Promise<boolean> {
    const cookies = await this.page.context().cookies(this.appUrl);
    this.stillness.observe(cookies, performance.now());

    this.history.devBrowserSeen ||= cookies.some(
      (cookie) => cookie.name === DEV_BROWSER,
    );

    return (
      clerkCookiesWhole(cookies, this.history) ||
      this.stillness.isStill(performance.now())
    );
  }
}

function releaseAfterLongestHold(
  settled: () => Promise<boolean>,
  reportTimedOut: () => void,
): () => Promise<void> {
  return async () => {
    await expect
      .poll(settled, {
        intervals: [POLL_INTERVAL_MS],
        timeout: LONGEST_HOLD_MS,
      })
      .toBe(true)
      .catch(reportTimedOut);
  };
}

async function holdAuthenticatedAppRequestsUntil(
  page: Page,
  appUrl: string,
  untilSettled: () => Promise<void>,
): Promise<void> {
  await page.route(`${appUrl}/**`, async (route: Route, request) => {
    if (isAuthenticatedAppRequest(request)) {
      await untilSettled();
    }

    if (!page.isClosed()) {
      await route.fallback();
    }
  });
}

// Requests sent through `page.request` carry the browser's cookies, but no
// route sees them, so they are held here instead.
export function holdBrowserApiRequestsUntil(
  requestContext: APIRequestContext,
  untilSettled: () => Promise<void>,
): void {
  for (const method of BROWSER_API_REQUEST_METHODS) {
    const send = requestContext[method].bind(requestContext) as (
      ...args: unknown[]
    ) => Promise<unknown>;

    Object.assign(requestContext, {
      [method]: async (...args: unknown[]) => {
        await untilSettled();
        return send(...args);
      },
    });
  }
}

export type ClerkHoldReport = (description: string) => void;

// Holds each request the app authenticates until Clerk has no Frontend API
// answer to write cookies from and its cookies are whole, so the request is
// sent with the session the browser really has.
export async function holdAppRequestsWhileClerkWritesCookies(
  page: Page,
  guard: { appUrl: string; reportTimedOutHold: ClerkHoldReport },
): Promise<void> {
  const { appUrl, reportTimedOutHold } = guard;
  const activity = clerkActivityOf(page);
  const probe = new ClerkCookieProbe(page, appUrl);

  const untilClerkCookiesSettle = async () => {
    const awaitedWhenSent = activity.awaitedNow();
    await releaseAfterLongestHold(
      async () =>
        activity.hasNoAnswerDue(
          awaitedWhenSent,
          ANSWER_DUE_WITHIN_MS,
          performance.now(),
        ) &&
        activity.isQuiet(performance.now()) &&
        probe.areWhole(),
      () => reportTimedOutHold(APP_HOLD_TIMED_OUT),
    )();
  };
  const untilClerkIdle = releaseAfterLongestHold(
    async () => activity.isIdle(performance.now()) && probe.areWhole(),
    () => reportTimedOutHold(REQUEST_HOLD_TIMED_OUT),
  );

  await holdAuthenticatedAppRequestsUntil(
    page,
    appUrl,
    untilClerkCookiesSettle,
  );
  holdBrowserApiRequestsUntil(page.request, untilClerkIdle);
}

// Back on the app, Clerk rewrites its development cookies one by one, and a
// request sent between two writes reads as signed out, so a sign-in ends only
// once the suffixed cookies of a signed-in session are all in place.
export function clerkSignInSettled(cookies: readonly BrowserCookie[]): boolean {
  const valueOfSuffixed = (family: string) =>
    cookies.find((cookie) => cookie.name.startsWith(`${family}_`))?.value;
  const clientActivity = valueOfSuffixed(CLIENT_ACTIVITY);

  return (
    valueOfSuffixed(SESSION) !== undefined &&
    valueOfSuffixed(DEV_BROWSER) !== undefined &&
    clientActivity !== undefined &&
    clientActivity !== SIGNED_OUT_CLIENT_ACTIVITY
  );
}

export type PortalStep = {
  fill: () => Promise<void>;
  submit: () => Promise<void>;
  waitForAdvance: () => Promise<boolean>;
  hasAdvanced: () => Promise<boolean>;
  untilClerkAnswered: () => Promise<void>;
};

// The hosted Account Portal runs an invisible bot-protection challenge
// (this Clerk instance's "captcha ON" setting) that finishes its async setup
// on its own schedule. Submitting before it settles has Continue silently
// drop the request: no error, no network call, the step just doesn't
// change. There's no readiness signal to wait on from outside Clerk's
// bundle, so this retries the submit a few times, each with a real wait for
// the *next* step's own content, not just any URL change, since Clerk's
// hosted pages rewrite query params (session nonces) on their own schedule
// too, which would satisfy a same-URL-or-not check without the user having
// moved anywhere.
//
// A step can move on just after its wait ran out. Its field is then gone for
// good, and filling it again would wait for the test's whole time limit.
// The hosted page shows the code field while its request to send the code is
// still unanswered; a code accepted before that answer lands is undone by it,
// so a field is filled only once Clerk has answered everything still due.
export async function submitUntilAdvanced(step: PortalStep): Promise<boolean> {
  for (let attempt = 1; attempt <= SUBMIT_ATTEMPTS; attempt += 1) {
    if (await step.hasAdvanced()) {
      return true;
    }

    await step.untilClerkAnswered();
    await step.fill();
    await step.submit();

    if (await step.waitForAdvance()) {
      return true;
    }
  }

  return step.hasAdvanced();
}
