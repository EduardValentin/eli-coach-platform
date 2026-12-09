import type { WaitlistConfig } from "~/bounded-contexts/sales/waitlist/config.server";
import type { DatabaseClient } from "~/shared/database";
import { createEmailAcceptance } from "~/shared/submission-checks/email-address";
import { InMemoryProductEmailAdapter } from "~/shared/email/index.server";
import { handleHttpErrorResponse } from "~/shared/http/index.server";
import { describe, expect, it, vi } from "vitest";

import { composeWaitlistFeature } from "./composition.server";

function createDatabaseStub(): DatabaseClient {
  return {
    select: () => {
      throw new Error("database down");
    },
  } as unknown as DatabaseClient;
}

function createWaitlistConfig(): WaitlistConfig {
  return {
    WAITLIST_ACTIVE_CAMPAIGN_SLUG: "all-bundles-launch-1",
    WAITLIST_ACTIVE_OFFER_PLAN: "all-bundles",
  };
}

type WaitlistFeatureHandles = Parameters<typeof composeWaitlistFeature>[0];

function createHandles(
  overrides: Partial<WaitlistFeatureHandles>,
): WaitlistFeatureHandles {
  return {
    appBasePath: "/",
    botVerifierPort: {
      verifySubmission: async () => ({ status: "verified" }),
    },
    clockPort: { now: () => new Date("2026-12-09T10:00:00.000Z") },
    contactEmail: "contact@evoa.fit",
    database: createDatabaseStub(),
    emailAcceptancePort: createEmailAcceptance("allowed"),
    featureFlagsFacade: { isOn: async () => false },
    linkTokens: {
      generator: {
        create: () => ({ rawToken: "raw", sha256: "a".repeat(64) }),
      },
      hasher: { sha256: () => "a".repeat(64) },
    },
    loggerPort: { error: () => {}, warn: () => {}, info: () => {} },
    privacyEmail: "privacy@evoa.fit",
    productEmailPort: new InMemoryProductEmailAdapter(),
    publicAppUrl: "https://evoa.fit",
    waitlist: createWaitlistConfig(),
    ...overrides,
  };
}

describe("composeWaitlistFeature", () => {
  it("answers the waitlist snapshot when the repository is unreachable", async () => {
    // arrange
    const { feature } = composeWaitlistFeature(
      createHandles({
        featureFlagsFacade: {
          isOn: async () => {
            throw new Error("database down");
          },
        },
      }),
    );

    // act
    const waitlist = await feature.waitlistController.getWaitlist();

    // assert
    expect(waitlist).toMatchObject({
      enabled: true,
      reducedPricingPlaces: null,
    });
  });

  it("answers the waitlist read with the degraded snapshot when the repository is unreachable", async () => {
    // arrange
    const { feature } = composeWaitlistFeature(
      createHandles({ featureFlagsFacade: { isOn: async () => true } }),
    );

    // act
    const response = await feature.waitlistController.respondWithWaitlist();

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      enabled: true,
      reducedPricingPlaces: null,
    });
  });

  it("hands subscriptions the pricing eligibility the waitlist entries earn", async () => {
    // arrange
    const { handles } = composeWaitlistFeature(
      createHandles({ database: createDatabaseWithReducedAllocation() }),
    );

    // act
    const tier =
      await handles.pricingEligibilitySourceFacade.tierForEmail(
        "ana@example.com",
      );

    // assert
    expect(tier).toBe("reduced");
  });

  it("hands the subaddress policy to the waitlist join", async () => {
    // arrange
    const { feature } = composeWaitlistFeature(
      createHandles({ emailAcceptancePort: createEmailAcceptance("refused") }),
    );

    // act
    const response = await handleHttpErrorResponse(() =>
      feature.waitlistController.join(
        new Request("http://localhost/api/waitlist", {
          body: new URLSearchParams({ email: "eli+launch@example.com" }),
          headers: { "content-type": "application/x-www-form-urlencoded" },
          method: "POST",
        }),
      ),
    );
    const body = await response.json();

    // assert
    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      success: false,
      error: { code: "email_subaddress_refused" },
    });
  });

  it("answers a confirmation link resolution the repository cannot read with a server error", async () => {
    // arrange
    const errorLogger = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { feature } = composeWaitlistFeature(createHandles({}));

    // act
    const response = await handleHttpErrorResponse(() =>
      feature.waitlistController.resolveConfirmationLink(
        new Request("http://localhost/api/waitlist/confirmation/resolution", {
          body: JSON.stringify({ token: "raw" }),
          headers: { "content-type": "application/json" },
          method: "POST",
        }),
      ),
    );

    // assert
    expect(response.status).toBe(500);
    errorLogger.mockRestore();
  });
});

function createDatabaseWithReducedAllocation(): DatabaseClient {
  const selection = {
    from: () => selection,
    where: () => selection,
    limit: () => Promise.resolve([{ id: 1 }]),
  };

  return { select: () => selection } as unknown as DatabaseClient;
}
