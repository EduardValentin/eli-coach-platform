import type { WaitlistSnapshot } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { describe, expect, it } from "vitest";

import { presentWaitlist } from "./waitlist-presentation";

const activeOffer = {
  campaignSlug: "all-bundles-launch-1",
  plan: "all-bundles",
} as const;

const scenarios = [
  {
    expected: {
      isClosed: false,
      isUnavailable: false,
      mode: "disabled",
      placesRemaining: null,
      reducedPricingPlaces: null,
      showsAuthControls: true,
      showsBundleOffer: false,
    },
    name: "disabled",
    waitlist: {
      availability: "available",
      enabled: false,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 10, total: 10 },
    },
  },
  {
    expected: {
      isClosed: false,
      isUnavailable: false,
      mode: "open",
      placesRemaining: 3,
      reducedPricingPlaces: { remaining: 3, total: 10 },
      showsAuthControls: false,
      showsBundleOffer: true,
    },
    name: "open",
    waitlist: {
      availability: "available",
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 3, total: 10 },
    },
  },
  {
    expected: {
      isClosed: false,
      isUnavailable: false,
      mode: "open",
      placesRemaining: 2,
      reducedPricingPlaces: { remaining: 2, total: 10 },
      showsAuthControls: false,
      showsBundleOffer: true,
    },
    name: "open with two of ten left",
    waitlist: {
      availability: "available",
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 2, total: 10 },
    },
  },
  {
    expected: {
      isClosed: true,
      isUnavailable: false,
      mode: "closed",
      placesRemaining: 0,
      reducedPricingPlaces: null,
      showsAuthControls: false,
      showsBundleOffer: false,
    },
    name: "closed",
    waitlist: {
      availability: "closed",
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 0, total: 10 },
    },
  },
  {
    expected: {
      isClosed: false,
      isUnavailable: true,
      mode: "unavailable",
      placesRemaining: null,
      reducedPricingPlaces: null,
      showsAuthControls: false,
      showsBundleOffer: false,
    },
    name: "unavailable",
    waitlist: {
      availability: null,
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: null,
    },
  },
] as const satisfies readonly {
  expected: unknown;
  name: string;
  waitlist: WaitlistSnapshot;
}[];

describe("presentWaitlist", () => {
  it.each(scenarios)("presents the $name mode", ({ expected, waitlist }) => {
    // arrange
    // act
    const presentation = presentWaitlist(waitlist);

    // assert
    expect(presentation).toEqual(expected);
  });
});
