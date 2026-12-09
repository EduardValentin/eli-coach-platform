import { describe, expect, it } from "vitest";

import { Waitlist, type WaitlistOffer } from "./waitlist";

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} satisfies WaitlistOffer;

describe("Waitlist reduced pricing offer", () => {
  it.each([
    [0, "offered"],
    [9, "offered"],
    [10, "not-offered"],
    [11, "not-offered"],
  ] as const)("answers %i allocations with %s", (count, expected) => {
    // arrange
    const waitlist = Waitlist.configure({ offer: activeOffer });

    // act
    const reducedPricing = waitlist.reducedPricingOffer(count);

    // assert
    expect(reducedPricing).toBe(expected);
  });
});

describe("Waitlist confirmed outcome", () => {
  it.each([
    ["reduced", "reserved"],
    ["regular", "regular"],
  ] as const)("confirms %s pricing as %s", (pricing, expected) => {
    // arrange
    // act
    const outcome = Waitlist.confirmedOutcomeOf(pricing);

    // assert
    expect(outcome).toBe(expected);
  });
});

describe("Waitlist reduced pricing places", () => {
  it.each([
    [0, 10],
    [7, 3],
    [8, 2],
    [9, 1],
    [10, 0],
    [11, 0],
  ])("leaves %i signups with %i of 10 places", (count, remaining) => {
    // arrange
    const waitlist = Waitlist.configure({ offer: activeOffer });

    // act
    const places = waitlist.reducedPricingPlaces(count);

    // assert
    expect(places).toEqual({ remaining, total: 10 });
  });
});
