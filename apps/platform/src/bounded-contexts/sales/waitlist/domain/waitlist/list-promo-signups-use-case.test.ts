import { describe, expect, it, vi } from "vitest";

import { ListPromoSignupsUseCase } from "./list-promo-signups-use-case";
import type { PromoSignupRecord, PromoSignupsPort } from "./promo-signups-port";

const PROMO_NAME_BY_CAMPAIGN_SLUG = {
  "all-bundles-launch-1": "Launch waitlist",
};

function recordOf(overrides: Partial<PromoSignupRecord>): PromoSignupRecord {
  return {
    id: 1,
    email: "ana@example.com",
    campaignSlug: "all-bundles-launch-1",
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    confirmedAt: null,
    pricing: "regular",
    ...overrides,
  };
}

function createUseCase(promoSignupsPort: PromoSignupsPort) {
  const waitlistIncidentsPort = { promoSignupsReadFailed: vi.fn() };
  const useCase = new ListPromoSignupsUseCase({
    promoNameByCampaignSlug: PROMO_NAME_BY_CAMPAIGN_SLUG,
    promoSignupsPort,
    waitlistIncidentsPort,
  });

  return { useCase, waitlistIncidentsPort };
}

describe("ListPromoSignupsUseCase", () => {
  it("carries each entry's sign-up status", async () => {
    // arrange
    const { useCase } = createUseCase({
      listPromoSignups: async () => [
        recordOf({
          id: 2,
          confirmedAt: new Date("2026-12-01T10:00:00.000Z"),
          pricing: "reduced",
        }),
        recordOf({ id: 1, confirmedAt: null, pricing: "reduced" }),
      ],
    });

    // act
    const listing = await useCase.execute();

    // assert
    expect(listing).toMatchObject({
      status: "listed",
      signups: [
        { id: 2, status: "reduced-price" },
        { id: 1, status: "not-confirmed" },
      ],
    });
  });

  it("names a promo from PROMO_NAME_BY_CAMPAIGN_SLUG and falls back to its slug", async () => {
    // arrange
    const { useCase } = createUseCase({
      listPromoSignups: async () => [
        recordOf({ id: 2, campaignSlug: "all-bundles-launch-1" }),
        recordOf({ id: 1, campaignSlug: "spring-reset-1" }),
      ],
    });

    // act
    const listing = await useCase.execute();

    // assert
    expect(listing).toMatchObject({
      signups: [
        { promo: { id: "all-bundles-launch-1", name: "Launch waitlist" } },
        { promo: { id: "spring-reset-1", name: "spring-reset-1" } },
      ],
    });
  });

  it("answers unavailable and reports the incident when the read throws", async () => {
    // arrange
    const { useCase, waitlistIncidentsPort } = createUseCase({
      listPromoSignups: async () => {
        throw new Error("database down");
      },
    });

    // act
    const listing = await useCase.execute();

    // assert
    expect(listing).toEqual({ status: "unavailable" });
    expect(waitlistIncidentsPort.promoSignupsReadFailed).toHaveBeenCalledOnce();
  });
});
