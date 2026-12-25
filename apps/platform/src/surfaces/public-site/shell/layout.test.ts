import { ClientJourney } from "~/bounded-contexts/clients/clients/domain/client-journey";
import type { LoaderFunctionArgs } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";

import { clientPortalStandingContext } from "~/bounded-contexts/clients/public/request-context";
import {
  waitlistContext,
  type WaitlistFeature,
} from "~/bounded-contexts/sales/public/request-context";
import { STORE_CURRENCY_COOKIE_NAME } from "~/bounded-contexts/sales/store/public/store-currency";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { runtimeConfigContext } from "~/composition-root/guards/runtime-config-context.server";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";
import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";

import { loader, shouldRevalidate } from "./layout";

const liveWaitlist = {
  reducedPricingPlaces: { remaining: 2, total: 10 },
  enabled: true,
  offer: {
    plan: "all-bundles",
    campaignSlug: "all-bundles-launch-1",
  },
} as const;

const botDetectionConfig = {
  provider: "static",
  token: "XXXX.DUMMY.TOKEN.XXXX",
} as const;

describe("public layout loader", () => {
  it("serves the live waitlist and bot-detection configuration from the request context", async () => {
    // arrange
    const args = createLoaderArgs({ session: { kind: "anonymous" } });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData).toEqual({
      botDetection: botDetectionConfig,
      session: { kind: "anonymous" },
      savedStoreCurrency: null,
      storePath: "/store",
      visitorAnalytics: null,
      waitlist: presentWaitlist(liveWaitlist),
    });
  });

  it("hands the shell the visitor analytics configuration when it is set", async () => {
    // arrange
    const visitorAnalytics = {
      websiteId: "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b",
      scriptSrc: "/_va/script.js",
      recorderSrc: "/_va/recorder.js",
    };
    const args = createLoaderArgs({
      session: { kind: "anonymous" },
      visitorAnalytics,
    });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData.visitorAnalytics).toEqual(visitorAnalytics);
  });

  it("hands the shell the currency the visitor's cookie chose", async () => {
    // arrange
    const args = createLoaderArgs({
      cookie: `${STORE_CURRENCY_COOKIE_NAME}=USD`,
      session: { kind: "anonymous" },
    });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData.savedStoreCurrency).toBe("USD");
  });

  it("hands the shell no saved currency for a cookie naming one the store does not offer", async () => {
    // arrange
    const args = createLoaderArgs({
      cookie: `${STORE_CURRENCY_COOKIE_NAME}=GBP`,
      session: { kind: "anonymous" },
    });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData.savedStoreCurrency).toBeNull();
  });

  it("points the coach's nav at her portal and never carries the account id", async () => {
    // arrange
    const account = buildAccount({ id: "acct_should_not_leak", role: "COACH" });
    const args = createLoaderArgs({
      session: { account, kind: "authenticated" },
    });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData.session).toEqual({
      kind: "authenticated",
      portalDestination: { href: "/coach", label: "Coach Portal" },
    });
    expect(JSON.stringify(loaderData)).not.toContain("acct_should_not_leak");
  });

  it("points a client before her onboarding at the step she is on", async () => {
    // arrange
    const args = createLoaderArgs({
      journey: ClientJourney.from({
        clientId: "client_1",
        firstName: "Ana",
        gender: "female",
        lastName: "Popescu",
        welcomeSeenAt: null,
        onboardingSubmittedAt: null,
        reviewOpenedAt: null,
        detailsRequestedAt: null,
        detailsAnsweredAt: null,
        answersApprovedAt: null,
        standing: {
          status: "not-started",
          accessEndsAt: null,
          refundDue: false,
          bundleMonths: null,
          programStartsAt: null,
          paidThrough: null,
        },
      }),
      session: {
        account: buildAccount({ role: "CLIENT" }),
        kind: "authenticated",
      },
    });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData.session).toEqual({
      kind: "authenticated",
      portalDestination: {
        href: "/client/welcome",
        label: "Finish your onboarding",
      },
    });
  });

  it("points a client account with no journey at the client portal", async () => {
    // arrange
    const args = createLoaderArgs({
      session: {
        account: buildAccount({ role: "CLIENT" }),
        kind: "authenticated",
      },
    });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData.session).toEqual({
      kind: "authenticated",
      portalDestination: { href: "/client", label: "Client Portal" },
    });
  });

  it("joins the store path under a non-root base path", async () => {
    // arrange
    const args = createLoaderArgs({
      appBasePath: "/app",
      session: { kind: "anonymous" },
    });

    // act
    const loaderData = await loader(args);

    // assert
    expect(loaderData.storePath).toBe("/app/store");
  });
});

describe("public layout revalidation", () => {
  it("stays put when a page changes only its query parameters", () => {
    // arrange
    const currentUrl = new URL("https://eli.example/store");
    const nextUrl = new URL("https://eli.example/store?type=workouts");

    // act
    const revalidates = shouldRevalidate(
      createRevalidationArguments(currentUrl, nextUrl),
    );

    // assert
    expect(revalidates).toBe(false);
  });

  it("defers to the framework when the URL did not change at all", () => {
    // arrange
    const currentUrl = new URL("https://eli.example/store?type=workouts");
    const nextUrl = new URL("https://eli.example/store?type=workouts");

    // act
    const revalidates = shouldRevalidate(
      createRevalidationArguments(currentUrl, nextUrl),
    );

    // assert
    expect(revalidates).toBe(true);
  });

  it("reloads the shell when the visitor opens another page", () => {
    // arrange
    const currentUrl = new URL("https://eli.example/store?type=workouts");
    const nextUrl = new URL("https://eli.example/blog");

    // act
    const revalidates = shouldRevalidate(
      createRevalidationArguments(currentUrl, nextUrl),
    );

    // assert
    expect(revalidates).toBe(true);
  });

  it("stays put after a form submission on the same page", () => {
    // arrange
    const currentUrl = new URL("https://eli.example/");
    const nextUrl = new URL("https://eli.example/");

    // act
    const revalidates = shouldRevalidate({
      ...createRevalidationArguments(currentUrl, nextUrl),
      formMethod: "POST",
    });

    // assert
    expect(revalidates).toBe(false);
  });
});

function createRevalidationArguments(currentUrl: URL, nextUrl: URL) {
  return {
    currentUrl,
    defaultShouldRevalidate: true,
    nextUrl,
  } as unknown as Parameters<typeof shouldRevalidate>[0];
}

function createLoaderArgs(options: {
  appBasePath?: string;
  cookie?: string;
  journey?: ClientJourney;
  session: ResolvedSession;
  visitorAnalytics?: VisitorAnalyticsConfig;
}): LoaderFunctionArgs {
  const standing = options.journey
    ? {
        step: options.journey.step(),
        portal: options.journey.onboardingSubmittedAt
          ? ("reachable" as const)
          : ("awaiting_onboarding" as const),
      }
    : null;

  const waitlist = {
    waitlistController: {
      getWaitlist: vi.fn().mockResolvedValue(liveWaitlist),
    },
  } as unknown as WaitlistFeature;

  return createRequestArgs({
    session: options.session,
    contexts: [
      contextEntry(runtimeConfigContext, {
        appBasePath: options.appBasePath ?? "/",
        botDetection: botDetectionConfig,
        publicAppUrl: "https://evoa.test",
        visitorAnalytics: options.visitorAnalytics ?? null,
        visitorAnalyticsDashboardOrigin: undefined,
      }),
      contextEntry(clientPortalStandingContext, standing),
      contextEntry(waitlistContext, waitlist),
    ],
    request: new Request("https://eli.example/", {
      headers: options.cookie ? { Cookie: options.cookie } : undefined,
    }),
  });
}

function buildAccount(overrides: Partial<SessionAccount>): SessionAccount {
  return {
    authSubjectId: "user_1",
    id: "acct_1",
    role: "CLIENT",
    ...overrides,
  };
}
