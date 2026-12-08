import { performance } from "node:perf_hooks";

import { expect, type Frame, type Page } from "@playwright/test";

import {
  type ClerkFrontendActivity,
  trackClerkFrontendActivity,
} from "./clerk-cookie-writes";

// Every test email is a Clerk `+clerk_test` address (see fixtures.ts), so the
// hosted Account Portal always accepts this fixed code instead of sending a
// real one — https://clerk.com/docs/guides/development/testing/test-emails-and-phones.
const CLERK_TEST_OTP_CODE = "424242";

// The hosted Account Portal runs an invisible bot-protection challenge
// (this Clerk instance's "captcha ON" setting) that finishes its async setup
// on its own schedule. Submitting before it settles has Continue silently
// drop the request: no error, no network call, the step just doesn't
// change. There's no readiness signal to wait on from outside Clerk's
// bundle, so this retries the submit a few times, each with a real wait for
// the *next* step's own content — not just any URL change, since Clerk's
// hosted pages rewrite query params (session nonces) on their own schedule
// too, which would satisfy a same-URL-or-not check without the user having
// moved anywhere.
const SUBMIT_ATTEMPTS = 4;
const ADVANCE_TIMEOUT_MS = 8_000;
const SIGN_UP_HAND_OFF_TIMEOUT_MS = 30_000;
const CLERK_ANSWER_POLL_MS = 50;
// Hosted-page answers took up to 2.3 s in the kept traces; one still missing
// after 4 s has never come, and waiting on it only uses up the step's time.
export const HOSTED_PAGE_ANSWER_DUE_WITHIN_MS = 4_000;

const VERIFICATION_STEP = /verify/;

const SUFFIXED_SESSION = /^__session_.+$/;
const SUFFIXED_DEV_BROWSER = /^__clerk_db_jwt_.+$/;
const SUFFIXED_CLIENT_ACTIVITY = /^__client_uat_.+$/;
const SIGNED_OUT_CLIENT_ACTIVITY = "0";

type BrowserCookie = { name: string; value: string };

// Back on the app, Clerk rewrites its development cookies one by one, and a
// request sent between two writes reads as signed out, so a sign-in ends only
// once the suffixed cookies of a signed-in session are all in place.
export function clerkSignInSettled(cookies: readonly BrowserCookie[]): boolean {
  const valueOf = (name: RegExp) =>
    cookies.find((cookie) => name.test(cookie.name))?.value;
  const clientActivity = valueOf(SUFFIXED_CLIENT_ACTIVITY);

  return (
    valueOf(SUFFIXED_SESSION) !== undefined &&
    valueOf(SUFFIXED_DEV_BROWSER) !== undefined &&
    clientActivity !== undefined &&
    clientActivity !== SIGNED_OUT_CLIENT_ACTIVITY
  );
}

function isAccountPortalHost(hostname: string): boolean {
  return hostname.endsWith(".accounts.dev");
}

function isAccountPortalUrl(url: URL): boolean {
  return isAccountPortalHost(url.hostname);
}

function isOffAccountPortal(url: URL): boolean {
  return !isAccountPortalUrl(url);
}

export function hostedPageHasNoAnswerDue(
  activity: ClerkFrontendActivity,
  at: number,
): boolean {
  return (
    activity.hasNoAnswerDueWithin(HOSTED_PAGE_ANSWER_DUE_WITHIN_MS, at) &&
    activity.isQuiet(at)
  );
}

export type PortalStep = {
  fill: () => Promise<void>;
  submit: () => Promise<void>;
  waitForAdvance: () => Promise<boolean>;
  hasAdvanced: () => Promise<boolean>;
  untilClerkAnswered: () => Promise<void>;
};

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

export type SignUpHandOff = { expectReached: () => Promise<void> };

export class AccountPortal {
  private readonly clerkActivity: ClerkFrontendActivity;

  constructor(private readonly page: Page) {
    this.clerkActivity = trackClerkFrontendActivity(page);
  }

  private get emailField() {
    return this.page.getByRole("textbox", { name: "Email address" });
  }

  private get continueButton() {
    return this.page.getByRole("button", { name: "Continue" });
  }

  private get codeField() {
    return this.page.getByRole("textbox", { name: "Enter verification code" });
  }

  // A user-visible signal that the visitor has landed on the hosted Account
  // Portal's email step rather than anywhere in this app, which renders no
  // such form of its own.
  async expectEmailStepVisible(): Promise<void> {
    await expect(this.emailField).toBeVisible();
  }

  async expectNoSignUpOffered(): Promise<void> {
    await this.expectEmailStepVisible();
    await expect(this.page.getByRole("link", { name: "Sign up" })).toHaveCount(
      0,
    );
  }

  async signInWithEmail(email: string): Promise<void> {
    await this.completeStep({
      fill: () => this.emailField.fill(email),
      waitForAdvance: () =>
        this.codeField.waitFor({
          state: "visible",
          timeout: ADVANCE_TIMEOUT_MS,
        }),
      hasAdvanced: () => this.codeField.isVisible(),
    });
  }

  async completeEmailOtp(): Promise<void> {
    await this.completeStep({
      fill: () => this.codeField.fill(CLERK_TEST_OTP_CODE),
      // Success here is Clerk redirecting back to `redirect_url` — off the
      // hosted domain and onto this app. The step has moved on once the app's
      // page is committed; that page then loads like any other navigation.
      waitForAdvance: () =>
        this.page.waitForURL(isOffAccountPortal, {
          timeout: ADVANCE_TIMEOUT_MS,
          waitUntil: "commit",
        }),
      hasAdvanced: async () => isOffAccountPortal(new URL(this.page.url())),
    });
    await this.page.waitForLoadState("load");
    await this.waitForSignedInCookies();
  }

  // The pages that turn a signed-in user away (access denied, sign-in failed)
  // never load Clerk's script, so the suffixed cookies never arrive there; the
  // journey's own assertions judge that outcome.
  private async waitForSignedInCookies(): Promise<void> {
    await expect
      .poll(async () =>
        clerkSignInSettled(await this.page.context().cookies(this.page.url())),
      )
      .toBe(true)
      .catch(() => undefined);
  }

  async signUpFromInvitation(
    startSignUpHandOff: () => Promise<unknown>,
  ): Promise<void> {
    const portalPaths: string[] = [];
    const recordPortalPath = (frame: Frame) => {
      const url = new URL(frame.url());

      if (isAccountPortalHost(url.hostname)) {
        portalPaths.push(url.pathname);
      }
    };

    this.page.on("framenavigated", recordPortalPath);
    await startSignUpHandOff();
    await expect
      .poll(() => portalPaths.length, { timeout: SIGN_UP_HAND_OFF_TIMEOUT_MS })
      .toBeGreaterThan(0);
    await this.page.waitForURL((url) => !isAccountPortalHost(url.hostname));
    this.page.off("framenavigated", recordPortalPath);

    expect(portalPaths.filter((path) => VERIFICATION_STEP.test(path))).toEqual(
      [],
    );
  }

  async stopAtSignUpHandOff(): Promise<SignUpHandOff> {
    let handedOffTo: string | null = null;

    await this.page.route(isAccountPortalUrl, async (route) => {
      if (!route.request().isNavigationRequest()) {
        await route.fallback();
        return;
      }

      handedOffTo = route.request().url();
      await route.fulfill({ body: "", contentType: "text/html" });
    });

    return {
      expectReached: async () => {
        await expect
          .poll(() => handedOffTo, { timeout: SIGN_UP_HAND_OFF_TIMEOUT_MS })
          .not.toBeNull();
        await this.page.unroute(isAccountPortalUrl);
      },
    };
  }

  private async completeStep(step: {
    fill: () => Promise<void>;
    waitForAdvance: () => Promise<unknown>;
    hasAdvanced: () => Promise<boolean>;
  }): Promise<void> {
    await this.page.waitForLoadState("networkidle");

    const advanced = await submitUntilAdvanced({
      fill: step.fill,
      hasAdvanced: step.hasAdvanced,
      untilClerkAnswered: () => this.untilClerkAnswered(),
      submit: () =>
        this.continueButton.click({ timeout: 2_000 }).catch(() => {}),
      waitForAdvance: () =>
        step.waitForAdvance().then(
          () => true,
          () => false,
        ),
    });

    if (!advanced) {
      throw new Error(
        `Clerk hosted Account Portal step did not advance after ${SUBMIT_ATTEMPTS} submit attempts — ` +
          "likely the bot-protection challenge never settled. Rerun, or check the instance's captcha config.",
      );
    }
  }

  private async untilClerkAnswered(): Promise<void> {
    await expect
      .poll(
        () => hostedPageHasNoAnswerDue(this.clerkActivity, performance.now()),
        {
          message: "Clerk's hosted page still awaited a Frontend API answer",
          intervals: [CLERK_ANSWER_POLL_MS],
          timeout: ADVANCE_TIMEOUT_MS,
        },
      )
      .toBe(true);
  }
}
