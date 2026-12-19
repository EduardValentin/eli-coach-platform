import { describe, expect, it } from "vitest";

import { ProductPricing } from "~/bounded-contexts/sales/store/domain/product";

import { StoredProductPricing } from "./stored-product-pricing.server";

describe("StoredProductPricing.fromColumns", () => {
  it("reads three stored amounts as a paid pricing", () => {
    // arrange
    const columns = { ronCents: 19900, eurCents: 3900, usdCents: 4500 };

    // act
    const pricing = StoredProductPricing.fromColumns(columns).toPricing();

    // assert
    expect(pricing).toEqual(
      ProductPricing.reconstitute({ kind: "paid", ...columns }),
    );
  });

  it("reads empty stored amounts as free", () => {
    // arrange
    const columns = { ronCents: null, eurCents: null, usdCents: null };

    // act
    const pricing = StoredProductPricing.fromColumns(columns).toPricing();

    // assert
    expect(pricing).toEqual(ProductPricing.free());
  });
});

describe("StoredProductPricing.fromColumns without a lei amount", () => {
  it("reads euro and dollar amounts without a lei amount as a price the store cannot offer", () => {
    // arrange
    const columns = { ronCents: null, eurCents: 3900, usdCents: 4500 };

    // act
    const pricing = StoredProductPricing.fromColumns(columns).toPricing();

    // assert
    expect(pricing).toBeNull();
  });
});

describe("StoredProductPricing.fromColumns with a partial set of amounts", () => {
  it.each([
    ["a lei amount only", { ronCents: 100, eurCents: null, usdCents: null }],
    [
      "a lei and euro amount",
      { ronCents: 100, eurCents: 3900, usdCents: null },
    ],
    [
      "a lei and dollar amount",
      { ronCents: 100, eurCents: null, usdCents: 4500 },
    ],
    ["a euro amount only", { ronCents: null, eurCents: 3900, usdCents: null }],
    [
      "a dollar amount only",
      { ronCents: null, eurCents: null, usdCents: 4500 },
    ],
  ])("does not read %s as free", (_label, columns) => {
    // arrange
    // act
    const pricing = StoredProductPricing.fromColumns(columns).toPricing();

    // assert
    expect(pricing).toBeNull();
  });
});

describe("StoredProductPricing.fromPricing", () => {
  it.each([
    [
      "a paid pricing as its amounts",
      {
        kind: "paid",
        ronCents: 19900,
        eurCents: 3900,
        usdCents: 4500,
      } as const,
      { ronCents: 19900, eurCents: 3900, usdCents: 4500 },
    ],
    [
      "a free pricing as empty amounts",
      { kind: "free" } as const,
      { ronCents: null, eurCents: null, usdCents: null },
    ],
  ])("stores %s", (_label, pricing, columns) => {
    // arrange
    // act
    const stored = StoredProductPricing.fromPricing(pricing).toSnapshot();

    // assert
    expect(stored).toEqual(columns);
  });

  it.each([
    [{ kind: "free" } as const],
    [
      {
        kind: "paid",
        ronCents: 19900,
        eurCents: 3900,
        usdCents: 4500,
      } as const,
    ],
  ])("reads back the pricing it stored for %o", (pricing) => {
    // arrange
    const columns = StoredProductPricing.fromPricing(pricing).toSnapshot();

    // act
    const readBack = StoredProductPricing.fromColumns(columns).toPricing();

    // assert
    expect(readBack?.toSnapshot()).toEqual(pricing);
  });
});
