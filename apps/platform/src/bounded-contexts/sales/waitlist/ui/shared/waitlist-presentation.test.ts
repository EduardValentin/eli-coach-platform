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
      availabilityStatus: null,
      isClosed: false,
      isUnavailable: false,
      mode: "disabled",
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
      availabilityStatus: {
        label: "Reduced-price spots available",
        tone: "open",
      },
      isClosed: false,
      isUnavailable: false,
      mode: "open",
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
      availabilityStatus: { label: "Limited spots", tone: "open" },
      isClosed: false,
      isUnavailable: false,
      mode: "limited",
      reducedPricingPlaces: { remaining: 1, total: 10 },
      showsAuthControls: false,
      showsBundleOffer: true,
    },
    name: "limited",
    waitlist: {
      availability: "limited",
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 1, total: 10 },
    },
  },
  {
    expected: {
      availabilityStatus: {
        label: "Reduced-price spots closed",
        tone: "closed",
      },
      isClosed: true,
      isUnavailable: false,
      mode: "closed",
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
      availabilityStatus: null,
      isClosed: false,
      isUnavailable: true,
      mode: "unavailable",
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
