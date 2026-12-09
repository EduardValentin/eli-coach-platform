import { describe, expect, it, vi } from "vitest";

import {
  subscriptionsContext,
  type SubscriptionsFeature,
  waitlistContext,
  type WaitlistFeature,
} from "~/bounded-contexts/sales/public/request-context";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";

import { loader } from "./pricing";

const activeOffer = {
  campaignSlug: "all-bundles-launch-1",
  plan: "all-bundles",
} as const;

describe("pricing page loader", () => {
  it.each([2, 10])(
    "presents the reduced cards under waitlist pricing with %i spots left",
    async (remaining) => {
      // arrange
      const { args, loadPricingCards } = createLoaderArguments({
        availability: "available",
        enabled: true,
        offer: activeOffer,
        reducedPricingPlaces: { remaining, total: 10 },
      });

      // act
      const page = await loader(args);

      // assert
      expect(loadPricingCards).toHaveBeenCalledWith({ tier: "reduced" });
      expect(page).toMatchObject({ cards: ["reduced cards"] });
    },
  );

  it.each([
    { availability: "closed", enabled: true },
    { availability: null, enabled: true },
    { availability: "available", enabled: false },
  ] as const)(
    "presents the regular cards when the waitlist offers no bundle price ($availability, enabled $enabled)",
    async (waitlist) => {
      // arrange
      const { args, loadPricingCards } = createLoaderArguments({
        ...waitlist,
        offer: activeOffer,
        reducedPricingPlaces:
          waitlist.availability === null ? null : { remaining: 0, total: 10 },
      });

      // act
      const page = await loader(args);

      // assert
      expect(loadPricingCards).toHaveBeenCalledWith({ tier: "regular" });
      expect(page).toMatchObject({ cards: ["regular cards"] });
    },
  );

  it("presents the whole page from a single waitlist read", async () => {
    // arrange
    const { args, getWaitlist } = createLoaderArguments({
      availability: "available",
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 2, total: 10 },
    });

    // act
    const page = await loader(args);

    // assert
    expect(getWaitlist).toHaveBeenCalledTimes(1);
    expect(page.waitlist).toMatchObject({
      mode: "open",
      placesRemaining: 2,
      reducedPricingPlaces: { remaining: 2, total: 10 },
      showsBundleOffer: true,
    });
  });
});

function createLoaderArguments(waitlist: unknown) {
  const loadPricingCards = vi.fn(({ tier }: { tier: string }) => [
    `${tier} cards`,
  ]);
  const subscriptions = {
    checkoutsController: { loadPricingCards },
  } as unknown as SubscriptionsFeature;
  const getWaitlist = vi.fn().mockResolvedValue(waitlist);
  const waitlistFeature = {
    waitlistController: { getWaitlist },
  } as unknown as WaitlistFeature;

  return {
    args: createRequestArgs({
      contexts: [
        contextEntry(subscriptionsContext, subscriptions),
        contextEntry(waitlistContext, waitlistFeature),
      ],
      request: new Request("http://localhost/pricing"),
    }),
    getWaitlist,
    loadPricingCards,
  };
}
