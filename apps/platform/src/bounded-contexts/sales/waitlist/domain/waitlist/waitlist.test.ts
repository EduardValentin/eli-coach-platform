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

describe("Waitlist sign-up status", () => {
  const confirmedAt = new Date("2026-12-09T10:00:00.000Z");

  it("labels an unconfirmed entry not-confirmed even when its pricing reads reduced", () => {
    // arrange
    const entry = { confirmedAt: null, pricing: "reduced" } as const;

    // act
    const status = Waitlist.signupStatusOf(entry);

    // assert
    expect(status).toBe("not-confirmed");
  });

  it.each([
    ["reduced", "reduced-price"],
    ["regular", "regular-price"],
  ] as const)("labels a confirmed %s entry %s", (pricing, expected) => {
    // arrange
    const entry = { confirmedAt, pricing };

    // act
    const status = Waitlist.signupStatusOf(entry);

    // assert
    expect(status).toBe(expected);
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
