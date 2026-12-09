import { describe, expect, it } from "vitest";

import { Waitlist, type WaitlistOffer } from "./waitlist";

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} satisfies WaitlistOffer;

describe("Waitlist availability", () => {
  it.each([
    [0, "available"],
    [7, "available"],
    [8, "available"],
    [9, "available"],
    [10, "closed"],
    [11, "closed"],
  ] as const)("maps a reduced count of %i to %s", (count, expected) => {
    // arrange
    const waitlist = Waitlist.configure({ offer: activeOffer });

    // act
    const availability = waitlist.availability(count);

    // assert
    expect(availability).toBe(expected);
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
