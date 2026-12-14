import { describe, expect, it } from "vitest";

import { meta } from "./catalog-page";

describe("store catalog metadata", () => {
  it("names the page after the whole store, plans and free guides alike", () => {
    // arrange
    const args = {} as Parameters<typeof meta>[0];

    // act
    const metadata = meta(args);

    // assert
    expect(metadata).toEqual([
      { title: "Store | Evoa" },
      {
        content:
          "Workout and nutrition plans, plus free guides to get you started.",
        name: "description",
      },
    ]);
  });

  it("names the page after the free resources while paid products are not offered", () => {
    // arrange
    const args = {
      loaderData: { paidProductsOffered: false, products: [] },
    } as unknown as Parameters<typeof meta>[0];

    // act
    const metadata = meta(args);

    // assert
    expect(metadata).toEqual([
      { title: "Free resources | Evoa" },
      {
        content:
          "Free workout and nutrition guides from Evoa to get you started.",
        name: "description",
      },
    ]);
  });

  it("keeps the store title while paid products are offered", () => {
    // arrange
    const args = {
      loaderData: { paidProductsOffered: true, products: [] },
    } as unknown as Parameters<typeof meta>[0];

    // act
    const metadata = meta(args);

    // assert
    expect(metadata).toContainEqual({ title: "Store | Evoa" });
  });
});
