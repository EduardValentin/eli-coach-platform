import { describe, expect, it, vi } from "vitest";

import { FindPublishedCoverUseCase } from "./find-published-cover-use-case";
import { FindPublishedProductUseCase } from "./find-published-product-use-case";
import { ListPublishedProductsUseCase } from "./list-published-products-use-case";
import { OfferedCatalog } from "./offered-catalog";
import { PublishedProduct } from "./product";
import { ProductPricing } from "./product-pricing";
import type { StoreCatalogPort } from "./store-catalog-port";

const product = PublishedProduct.reconstitute({
  id: 7,
  slug: "hormone-harmony",
  displayOrder: 1,
  pricing: ProductPricing.free(),
  version: {
    id: 11,
    sequence: 2,
    title: "Hormone Harmony",
    creatorName: "Evoa Fitness",
    cardSummary: "A practical cycle-aware guide.",
    detailDescription: "Learn how energy and recovery change across the cycle.",
    includedItems: ["Phase-by-phase guidance"],
    cover: {
      assetKey: "covers/hormone-harmony.webp",
      alt: "Hormone Harmony guide cover",
      mimeType: "image/webp",
      sizeBytes: 96,
      sha256: "c".repeat(64),
    },
    assets: [
      {
        assetKey: "products/hormone-harmony.pdf",
        customerFilename: "hormone-harmony.pdf",
        mimeType: "application/pdf",
        sizeBytes: 128,
        sha256: "a".repeat(64),
      },
    ],
    types: [{ slug: "e-books", label: "E-Books", displayOrder: 3 }],
    goals: [{ slug: "wellness", label: "Wellness", displayOrder: 3 }],
    publishedAt: new Date("2026-07-30T10:00:00.000Z"),
  },
});

function createCatalog(
  storeCatalogPort: Partial<StoreCatalogPort> = {},
): StoreCatalogPort {
  return {
    getPublishedCatalog: vi.fn().mockResolvedValue([product]),
    getPublishedProductBySlug: vi.fn().mockResolvedValue(product),
    getPublishedCoverByAssetKey: vi.fn().mockResolvedValue(null),
    ...storeCatalogPort,
  };
}

const paidProduct = PublishedProduct.reconstitute({
  ...product,
  id: 8,
  slug: "fat-loss-30",
  pricing: ProductPricing.reconstitute({
    kind: "paid",
    eurCents: 3900,
    usdCents: 4500,
  }),
});

function offeringPaidProducts(storeCatalogPort: StoreCatalogPort) {
  return new OfferedCatalog({
    storeCatalogPort,
    paidProductsOfferPort: { areOffered: vi.fn().mockResolvedValue(true) },
  });
}

function decliningPaidProducts(storeCatalogPort: StoreCatalogPort) {
  return new OfferedCatalog({
    storeCatalogPort,
    paidProductsOfferPort: { areOffered: vi.fn().mockResolvedValue(false) },
  });
}

describe("ListPublishedProductsUseCase", () => {
  it("returns the database-authoritative published catalog", async () => {
    // arrange
    const listPublishedProductsUseCase = new ListPublishedProductsUseCase({
      offeredCatalog: offeringPaidProducts(createCatalog()),
    });

    // act
    const result = await listPublishedProductsUseCase.execute();

    // assert
    expect(result).toEqual({
      status: "available",
      products: [product],
      paidProductsOffered: true,
    });
  });

  it("says paid products are not offered and lists only the free ones", async () => {
    // arrange
    const listPublishedProductsUseCase = new ListPublishedProductsUseCase({
      offeredCatalog: decliningPaidProducts(
        createCatalog({
          getPublishedCatalog: vi
            .fn()
            .mockResolvedValue([product, paidProduct]),
        }),
      ),
    });

    // act
    const result = await listPublishedProductsUseCase.execute();

    // assert
    expect(result).toEqual({
      status: "available",
      products: [product],
      paidProductsOffered: false,
    });
  });

  it("keeps an infrastructure failure distinct from an empty catalog", async () => {
    // arrange
    const storeCatalogPort = createCatalog({
      getPublishedCatalog: vi
        .fn()
        .mockRejectedValue(new Error("database unavailable")),
    });
    const listPublishedProductsUseCase = new ListPublishedProductsUseCase({
      offeredCatalog: offeringPaidProducts(storeCatalogPort),
    });

    // act
    const result = await listPublishedProductsUseCase.execute();

    // assert
    expect(result).toEqual({ status: "unavailable" });
  });
});

describe("FindPublishedProductUseCase", () => {
  it("returns the published product for a known slug", async () => {
    // arrange
    const findPublishedProductUseCase = new FindPublishedProductUseCase({
      offeredCatalog: offeringPaidProducts(createCatalog()),
    });

    // act
    const result = await findPublishedProductUseCase.execute("hormone-harmony");

    // assert
    expect(result).toEqual({ status: "available", product });
  });

  it("returns a genuine not-found result for an unpublished slug", async () => {
    // arrange
    const storeCatalogPort = createCatalog({
      getPublishedProductBySlug: vi.fn().mockResolvedValue(null),
    });
    const findPublishedProductUseCase = new FindPublishedProductUseCase({
      offeredCatalog: offeringPaidProducts(storeCatalogPort),
    });

    // act
    const result = await findPublishedProductUseCase.execute("unpublished");

    // assert
    expect(result).toEqual({ status: "not_found" });
  });

  it("answers not found for a paid product while paid products are not offered", async () => {
    // arrange
    const findPublishedProductUseCase = new FindPublishedProductUseCase({
      offeredCatalog: decliningPaidProducts(
        createCatalog({
          getPublishedProductBySlug: vi.fn().mockResolvedValue(paidProduct),
        }),
      ),
    });

    // act
    const result = await findPublishedProductUseCase.execute("fat-loss-30");

    // assert
    expect(result).toEqual({ status: "not_found" });
  });

  it("keeps an infrastructure failure distinct from a not-found slug", async () => {
    // arrange
    const storeCatalogPort = createCatalog({
      getPublishedProductBySlug: vi
        .fn()
        .mockRejectedValue(new Error("database unavailable")),
    });
    const findPublishedProductUseCase = new FindPublishedProductUseCase({
      offeredCatalog: offeringPaidProducts(storeCatalogPort),
    });

    // act
    const result = await findPublishedProductUseCase.execute("hormone-harmony");

    // assert
    expect(result).toEqual({ status: "unavailable" });
  });
});

describe("FindPublishedCoverUseCase", () => {
  const cover = {
    assetKey: "covers/hormone-harmony.webp",
    alt: "Hormone Harmony guide cover",
    mimeType: "image/webp",
    sizeBytes: 96,
    sha256: "c".repeat(64),
  };

  it("returns the published cover for a known asset key", async () => {
    // arrange
    const storeCatalogPort = createCatalog({
      getPublishedCoverByAssetKey: vi.fn().mockResolvedValue(cover),
    });
    const findPublishedCoverUseCase = new FindPublishedCoverUseCase({
      storeCatalogPort,
    });

    // act
    const result = await findPublishedCoverUseCase.execute(cover.assetKey);

    // assert
    expect(result).toEqual({ status: "available", cover });
  });

  it("returns a genuine not-found result for an unknown asset key", async () => {
    // arrange
    const findPublishedCoverUseCase = new FindPublishedCoverUseCase({
      storeCatalogPort: createCatalog(),
    });

    // act
    const result = await findPublishedCoverUseCase.execute(
      "covers/unknown.webp",
    );

    // assert
    expect(result).toEqual({ status: "not_found" });
  });

  it("keeps an infrastructure failure distinct from a not-found cover", async () => {
    // arrange
    const storeCatalogPort = createCatalog({
      getPublishedCoverByAssetKey: vi
        .fn()
        .mockRejectedValue(new Error("database unavailable")),
    });
    const findPublishedCoverUseCase = new FindPublishedCoverUseCase({
      storeCatalogPort,
    });

    // act
    const result = await findPublishedCoverUseCase.execute(cover.assetKey);

    // assert
    expect(result).toEqual({ status: "unavailable" });
  });
});
