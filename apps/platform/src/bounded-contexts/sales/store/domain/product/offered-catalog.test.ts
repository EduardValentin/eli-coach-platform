import { describe, expect, it, vi } from "vitest";

import { OfferedCatalog } from "./offered-catalog";
import type { PaidProductsOfferPort } from "./paid-products-offer-port";
import { PublishedProduct } from "./product";
import { ProductPricing } from "./product-pricing";
import type { StoreCatalogPort } from "./store-catalog-port";

function publishedProduct(options: {
  id: number;
  slug: string;
  pricing: ProductPricing;
}): PublishedProduct {
  return PublishedProduct.reconstitute({
    id: options.id,
    slug: options.slug,
    displayOrder: options.id,
    pricing: options.pricing,
    version: {
      id: options.id * 10,
      sequence: 1,
      title: options.slug,
      creatorName: "Evoa Fitness",
      cardSummary: "Summary.",
      detailDescription: "Description.",
      includedItems: [],
      cover: {
        assetKey: `covers/${options.slug}.webp`,
        alt: "Cover",
        mimeType: "image/webp",
        sizeBytes: 1,
        sha256: "c".repeat(64),
      },
      assets: [],
      types: [],
      goals: [],
      publishedAt: new Date("2026-12-14T10:00:00.000Z"),
    },
  });
}

const freeGuide = publishedProduct({
  id: 1,
  slug: "hormone-harmony",
  pricing: ProductPricing.free(),
});
const paidPlan = publishedProduct({
  id: 2,
  slug: "fat-loss-30",
  pricing: ProductPricing.reconstitute({
    kind: "paid",
    ronCents: 19900,
    eurCents: 3900,
    usdCents: 4500,
  }),
});

function createStoreCatalog(): StoreCatalogPort {
  return {
    getPublishedCatalog: vi.fn().mockResolvedValue([freeGuide, paidPlan]),
    getPublishedProductBySlug: vi.fn(
      async (slug: string) =>
        [freeGuide, paidPlan].find((product) => product.slug === slug) ?? null,
    ),
    getPublishedCoverByAssetKey: vi.fn().mockResolvedValue(null),
  };
}

function offering(): PaidProductsOfferPort {
  return { areOffered: vi.fn().mockResolvedValue(true) };
}

function declining(): PaidProductsOfferPort {
  return { areOffered: vi.fn().mockResolvedValue(false) };
}

describe("OfferedCatalog", () => {
  it("lists every published product and says paid products are offered when the port offers them", async () => {
    // arrange
    const offeredCatalog = new OfferedCatalog({
      storeCatalogPort: createStoreCatalog(),
      paidProductsOfferPort: offering(),
    });

    // act
    const offered = await offeredCatalog.list();

    // assert
    expect(offered).toEqual({
      products: [freeGuide, paidPlan],
      paidProductsOffered: true,
    });
  });

  it("lists only free products and says paid products are not offered when the port declines", async () => {
    // arrange
    const offeredCatalog = new OfferedCatalog({
      storeCatalogPort: createStoreCatalog(),
      paidProductsOfferPort: declining(),
    });

    // act
    const offered = await offeredCatalog.list();

    // assert
    expect(offered.paidProductsOffered).toBe(false);
    expect(offered.products.map((product) => product.slug)).toEqual([
      "hormone-harmony",
    ]);
  });

  it("rejects the listing when the catalog read rejects", async () => {
    // arrange
    const storeCatalogPort = createStoreCatalog();
    vi.mocked(storeCatalogPort.getPublishedCatalog).mockRejectedValue(
      new Error("database unavailable"),
    );
    const offeredCatalog = new OfferedCatalog({
      storeCatalogPort,
      paidProductsOfferPort: offering(),
    });

    // act
    const listing = offeredCatalog.list();

    // assert
    await expect(listing).rejects.toThrow("database unavailable");
  });

  it("finds a paid product only while paid products are offered", async () => {
    // arrange
    const declined = new OfferedCatalog({
      storeCatalogPort: createStoreCatalog(),
      paidProductsOfferPort: declining(),
    });
    const offered = new OfferedCatalog({
      storeCatalogPort: createStoreCatalog(),
      paidProductsOfferPort: offering(),
    });

    // act
    const whileDeclined = await declined.findBySlug("fat-loss-30");
    const whileOffered = await offered.findBySlug("fat-loss-30");

    // assert
    expect(whileDeclined).toBeNull();
    expect(whileOffered).toBe(paidPlan);
  });

  it("finds a free product either way", async () => {
    // arrange
    const declined = new OfferedCatalog({
      storeCatalogPort: createStoreCatalog(),
      paidProductsOfferPort: declining(),
    });
    const offered = new OfferedCatalog({
      storeCatalogPort: createStoreCatalog(),
      paidProductsOfferPort: offering(),
    });

    // act
    const whileDeclined = await declined.findBySlug("hormone-harmony");
    const whileOffered = await offered.findBySlug("hormone-harmony");

    // assert
    expect(whileDeclined).toBe(freeGuide);
    expect(whileOffered).toBe(freeGuide);
  });
});
