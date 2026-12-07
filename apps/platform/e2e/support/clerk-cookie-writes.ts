import { performance } from "node:perf_hooks";

import {
  type APIRequestContext,
  expect,
  type Page,
  type Request,
  type Route,
} from "@playwright/test";

export const QUIET_AFTER_ANSWER_MS = 100;
export const STILL_FOR_MS = 300;
const LONGEST_HOLD_MS = 5_000;
const POLL_INTERVAL_MS = 10;
const DEV_BROWSER = "__clerk_db_jwt";
const CLIENT_ACTIVITY = "__client_uat";
const SESSION = "__session";
const CLERK_COOKIE_FAMILIES = [DEV_BROWSER, CLIENT_ACTIVITY, SESSION] as const;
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

type BrowserCookie = { name: string };

type DevBrowserHistory = { devBrowserSeen: boolean };

// Clerk's development browser rewrites its cookies after every Frontend API
// answer by removing them and setting them again, suffixed first. A request
// the app receives in between reads as signed out.
export function clerkCookiesWhole(
  cookies: readonly BrowserCookie[],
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

// Clerk rewrites its cookies from an answer, so only an answer opens a gap. A
// request still waiting for one leaves the cookies whole, and holding for it
// would stall the app behind Clerk's slow token refreshes.
export class ClerkFrontendActivity {
  private lastAnsweredAt = Number.NEGATIVE_INFINITY;

  answered(at: number): void {
    this.lastAnsweredAt = at;
  }

  isQuiet(at: number): boolean {
    return at - this.lastAnsweredAt >= QUIET_AFTER_ANSWER_MS;
  }
}

// A rewrite gap lasts milliseconds. Cookies that stay the same for longer are
// not being rewritten, whatever shape they are in: a test cleared them, or a
// sign-out left them that way.
export class ClerkCookieStillness {
  private signature = "";
  private since = Number.POSITIVE_INFINITY;

  observe(cookies: readonly BrowserCookie[], at: number): void {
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

function frontendApiHost(): string | undefined {
  return process.env.CLERK_FAPI;
}

function isFrontendApiRequest(request: Request): boolean {
  return new URL(request.url()).host === frontendApiHost();
}

function isAuthenticatedAppRequest(request: Request): boolean {
  return (
    AUTHENTICATED_RESOURCE_TYPES.has(request.resourceType()) &&
    !DEV_SERVER_ASSET_PATH.test(new URL(request.url()).pathname)
  );
}

// Requests sent through `page.request` carry the browser's cookies, but no
// route sees them, so they are held here instead.
export function holdBrowserApiRequestsUntil(
  request: APIRequestContext,
  untilSettled: () => Promise<void>,
): void {
  for (const method of BROWSER_API_REQUEST_METHODS) {
    const send = request[method].bind(request) as (
      ...args: unknown[]
    ) => Promise<unknown>;

    Object.assign(request, {
      [method]: async (...args: unknown[]) => {
        await untilSettled();
        return send(...args);
      },
    });
  }
}

// Holds each request the app authenticates until Clerk has no Frontend API
// answer to write cookies from and its cookies are whole, so the request is
// sent with the session the browser really has.
export async function holdAppRequestsWhileClerkWritesCookies(
  page: Page,
  appUrl: string,
): Promise<void> {
  const activity = new ClerkFrontendActivity();
  const history: DevBrowserHistory = { devBrowserSeen: false };

  const answered = (request: Request): void => {
    if (isFrontendApiRequest(request)) activity.answered(performance.now());
  };
  page.on("requestfinished", answered);
  page.on("requestfailed", answered);
  page.on("response", (response) => answered(response.request()));

  const stillness = new ClerkCookieStillness();

  const cookiesWhole = async (): Promise<boolean> => {
    const cookies = await page.context().cookies(appUrl);
    stillness.observe(cookies, performance.now());

    history.devBrowserSeen ||= cookies.some(
      (cookie) => cookie.name === DEV_BROWSER,
    );

    return (
      clerkCookiesWhole(cookies, history) ||
      stillness.isStill(performance.now())
    );
  };

  const untilClerkCookiesSettle = async (): Promise<void> => {
    await expect
      .poll(async () => activity.isQuiet(performance.now()) && cookiesWhole(), {
        intervals: [POLL_INTERVAL_MS],
        timeout: LONGEST_HOLD_MS,
      })
      .toBe(true)
      .catch(() => undefined);
  };

  await page.route(`${appUrl}/**`, async (route: Route, request) => {
    if (isAuthenticatedAppRequest(request)) {
      await untilClerkCookiesSettle();
    }

    if (!page.isClosed()) {
      await route.fallback();
    }
  });

  holdBrowserApiRequestsUntil(page.request, untilClerkCookiesSettle);
}
