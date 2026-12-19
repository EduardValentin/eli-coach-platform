import { describe, expect, it } from "vitest";

import { Product } from "./product";
import type { ProductAssetDigestPort } from "./product-asset-digest-port";
import { ProductPricing, type ProductPricingInput } from "./product-pricing";
import { ProductPriceChange } from "./product-price-change";

const contentDigestPort: ProductAssetDigestPort = {
  sha256: (bytes) => new TextDecoder().decode(bytes),
};

const publication = {
  id: 52,
  operation: "reprice_product" as const,
  productId: 7,
  productSlug: "glute-growth-guide",
  productVersionId: null,
  publishedAt: new Date("2026-11-08T12:00:00.000Z"),
};

function product(
  options: {
    currentPricing?: ProductPricing;
    lifecycleStatus?: "archived" | "published";
  } = {},
): Product {
  return Product.reconstitute({
    currentPricing: options.currentPricing ?? ProductPricing.free(),
    displayOrder: 2,
    id: 7,
    latestVersionSequence: 3,
    lifecycleStatus: options.lifecycleStatus ?? "published",
    slug: "glute-growth-guide",
  });
}

const FREE: ProductPricingInput = { kind: "free" };

function changeOf(
  pricing: ProductPricingInput,
  productId = 7,
): ProductPriceChange {
  return ProductPriceChange.from({ pricing, productId });
}

describe("ProductPriceChange.requestDigest", () => {
  it("is stable for equal input", () => {
    // arrange
    const change = changeOf({
      kind: "paid",
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });

    // act
    const first = change.requestDigest(contentDigestPort);
    const second = changeOf({
      kind: "paid",
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    }).requestDigest(contentDigestPort);

    // assert
    expect(first).toBe(second);
  });

  it.each<[string, ProductPricingInput, ProductPricingInput]>([
    [
      "the product turns free",
      { kind: "paid", ronCents: 19900, eurCents: 3900, usdCents: 4500 },
      FREE,
    ],
    ["a paid pricing without amounts replaces free", FREE, { kind: "paid" }],
    [
      "the amounts swap currencies",
      { kind: "paid", eurCents: 3900 },
      { kind: "paid", usdCents: 3900 },
    ],
    [
      "only the lei amount changes",
      { kind: "paid", ronCents: 19900, eurCents: 3900, usdCents: 4500 },
      { kind: "paid", ronCents: 24900, eurCents: 3900, usdCents: 4500 },
    ],
  ])("changes when %s", (_label, before, after) => {
    // arrange
    const original = changeOf(before);
    const changed = changeOf(after);

    // act
    const originalDigest = original.requestDigest(contentDigestPort);
    const changedDigest = changed.requestDigest(contentDigestPort);

    // assert
    expect(changedDigest).not.toBe(originalDigest);
  });

  it("changes when the change targets another product", () => {
    // arrange
    const original = changeOf(FREE, 7);
    const retargeted = changeOf(FREE, 8);

    // act
    const originalDigest = original.requestDigest(contentDigestPort);
    const retargetedDigest = retargeted.requestDigest(contentDigestPort);

    // assert
    expect(retargetedDigest).not.toBe(originalDigest);
  });
});

describe("ProductPriceChange.settle", () => {
  it("replays a stored publication recorded for the same payload", () => {
    // arrange
    const change = changeOf(FREE);

    // act
    const settled = change.settle(
      { payloadDigest: "digest-1", publication },
      "digest-1",
    );

    // assert
    expect(settled).toEqual({ status: "replayed", publication });
  });

  it("reports a key reused with a different payload as a conflict", () => {
    // arrange
    const change = changeOf(FREE);

    // act
    const settled = change.settle(
      { payloadDigest: "digest-1", publication },
      "digest-2",
    );

    // assert
    expect(settled).toEqual({ status: "idempotency_conflict" });
  });

  it("leaves an unseen key unsettled", () => {
    // arrange
    const change = changeOf(FREE);

    // act
    const settled = change.settle(null, "digest-1");

    // assert
    expect(settled).toBeNull();
  });
});

describe("ProductPriceChange.plan", () => {
  it("plans a free product turning paid", () => {
    // arrange
    const change = changeOf({
      kind: "paid",
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });

    // act
    const result = change.plan(product());

    // assert
    expect(result).toEqual({
      status: "valid",
      plan: {
        pricing: ProductPricing.reconstitute({
          kind: "paid",
          ronCents: 19900,
          eurCents: 3900,
          usdCents: 4500,
        }),
        productId: 7,
        productSlug: "glute-growth-guide",
      },
    });
  });

  it("plans a paid product turning free", () => {
    // arrange
    const change = changeOf(FREE);

    // act
    const result = change.plan(
      product({
        currentPricing: ProductPricing.reconstitute({
          kind: "paid",
          ronCents: 19900,
          eurCents: 3900,
          usdCents: 4500,
        }),
      }),
    );

    // assert
    expect(result).toEqual({
      status: "valid",
      plan: {
        pricing: ProductPricing.free(),
        productId: 7,
        productSlug: "glute-growth-guide",
      },
    });
  });

  it("reports an unknown product", () => {
    // arrange
    const change = changeOf({
      kind: "paid",
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });

    // act
    const result = change.plan(null);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [{ code: "product_not_found" }],
    });
  });

  it("names the price rule an amount breaks", () => {
    // arrange
    const change = changeOf({
      kind: "paid",
      ronCents: 19900,
      eurCents: 39.5,
      usdCents: 4500,
    });

    // act
    const result = change.plan(product());

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [{ code: "price_not_whole_minor_units", currency: "EUR" }],
    });
  });

  it.each([
    [
      "a retired product",
      product({ lifecycleStatus: "archived" }),
      "product_retired",
    ],
    ["free to free", product(), "price_unchanged"],
  ])("refuses %s", (_label, target, code) => {
    // arrange
    const change = changeOf(FREE);

    // act
    const result = change.plan(target);

    // assert
    expect(result).toEqual({ status: "invalid", issues: [{ code }] });
  });
});

describe("ProductPriceChange.persistCommand", () => {
  it("carries the planned price and the request identity into the port command", () => {
    // arrange
    const change = changeOf({
      kind: "paid",
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });
    const result = change.plan(product());
    const plan = result.status === "valid" ? result.plan : null;

    // act
    const command = change.persistCommand(plan!, {
      idempotencyKey: "reprice-1",
      payloadDigest: "digest-1",
      publishedBy: { kind: "machine", id: "management-agent" },
    });

    // assert
    expect(command).toEqual({
      idempotencyKey: "reprice-1",
      payloadDigest: "digest-1",
      pricing: {
        kind: "paid",
        ronCents: 19900,
        eurCents: 3900,
        usdCents: 4500,
      },
      productId: 7,
      productSlug: "glute-growth-guide",
      publishedBy: { kind: "machine", id: "management-agent" },
    });
  });
});
