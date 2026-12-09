import { performance } from "node:perf_hooks";

import { expect, type Frame, type Page } from "@playwright/test";

import {
  type ClerkFrontendActivity,
  type ClerkHoldReport,
  clerkSignInSettled,
  submitUntilAdvanced,
  SUBMIT_ATTEMPTS,
} from "./clerk-cookie-writes";

// Every test email is a Clerk `+clerk_test` address (see fixtures.ts), so the
// hosted Account Portal always accepts this fixed code instead of sending a
// real one — https://clerk.com/docs/guides/development/testing/test-emails-and-phones.
const CLERK_TEST_OTP_CODE = "424242";

const ADVANCE_TIMEOUT_MS = 8_000;
const SIGN_UP_HAND_OFF_TIMEOUT_MS = 30_000;
const CLERK_ANSWER_POLL_MS = 50;
// Hosted-page answers took up to 2.3 s in the kept traces; one still missing
// after 4 s has never come, and waiting on it only uses up the step's time.
const HOSTED_PAGE_ANSWER_DUE_WITHIN_MS = 4_000;

const VERIFICATION_STEP = /verify/;

function isAccountPortalHost(hostname: string): boolean {
  return hostname.endsWith(".accounts.dev");
}

function isAccountPortalUrl(url: URL): boolean {
  return isAccountPortalHost(url.hostname);
}

function isOffAccountPortal(url: URL): boolean {
  return !isAccountPortalUrl(url);
}

export type SignUpHandOff = { expectReached: () => Promise<void> };

export class AccountPortal {
  constructor(
    private readonly page: Page,
    private readonly clerk: {
      activity: ClerkFrontendActivity;
      reportTimedOutHold: ClerkHoldReport;
    },
  ) {}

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
      .catch(() =>
        this.clerk.reportTimedOutHold(
          "The signed-in cookies had not arrived when the wait ended.",
        ),
      );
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
    const { activity } = this.clerk;

    await expect
      .poll(
        () =>
          activity.hasNoAnswerDue(
            activity.awaitedNow(),
            HOSTED_PAGE_ANSWER_DUE_WITHIN_MS,
            performance.now(),
          ) && activity.isQuiet(performance.now()),
        {
          message: "Clerk's hosted page still awaited a Frontend API answer",
          intervals: [CLERK_ANSWER_POLL_MS],
          timeout: ADVANCE_TIMEOUT_MS,
        },
      )
      .toBe(true);
  }
}
