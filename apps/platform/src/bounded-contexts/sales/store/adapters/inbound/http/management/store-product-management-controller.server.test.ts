import {
  MAX_PUBLICATION_BYTES,
  type ChangeProductPriceUseCase,
  type PlanNewProductUseCase,
  type PlanProductRevisionUseCase,
  type PublishNewProductUseCase,
  type PublishProductVersionUseCase,
  type RetireProductUseCase,
} from "~/bounded-contexts/sales/store/domain/product";
import type {
  ManagementAuthenticationResult,
  ManagementAuthenticatorPort,
  ManagementAuthConfig,
} from "~/bounded-contexts/sales/store/adapters/inbound/http/management/management-auth/management-authenticator-port.server";
import { describe, expect, it, vi } from "vitest";

import { StoreProductManagementController } from "./store-product-management-controller.server";

const PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PDF_BYTES = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
const PRINCIPAL = { kind: "user", id: "account-coach" } as const;

const metadata = {
  cardSummary: "A practical guide to glute training.",
  coverAlt: "Cover of Glute Growth Guide.",
  creatorName: "Eli Lungu",
  detailDescription: "Anatomy, exercise selection, and an example workout.",
  downloads: [{ field: "file0", customerFilename: "GluteGrowthGuide.pdf" }],
  goalSlugs: ["muscle-building"],
  idempotencyKey: "publish-1",
  includedItems: ["The three glute muscles"],
  pricing: { kind: "free" },
  slug: "glute-growth-guide",
  title: "Glute Growth Guide",
  typeSlugs: ["e-books"],
};

const PAID_PRICING = {
  kind: "paid",
  ronCents: 19900,
  eurCents: 3900,
  usdCents: 4500,
};

const publication = {
  id: 41,
  operation: "create_product" as const,
  productId: 7,
  productSlug: "glute-growth-guide",
  productVersionId: 91,
  publishedAt: new Date("2026-08-13T12:00:00.000Z"),
};

function createAuthenticator(
  result: ManagementAuthenticationResult = {
    status: "authenticated",
    principal: PRINCIPAL,
  },
): ManagementAuthenticatorPort {
  return { authenticate: vi.fn().mockResolvedValue(result) };
}

const repricedPublication = {
  id: 52,
  operation: "reprice_product" as const,
  productId: 7,
  productSlug: "glute-growth-guide",
  productVersionId: null,
  publishedAt: new Date("2026-11-08T12:00:00.000Z"),
};

type PublicationUseCases = {
  changeProductPriceUseCase: ChangeProductPriceUseCase;
  planNewProductUseCase: PlanNewProductUseCase;
  planProductRevisionUseCase: PlanProductRevisionUseCase;
  publishNewProductUseCase: PublishNewProductUseCase;
  publishProductVersionUseCase: PublishProductVersionUseCase;
  retireProductUseCase: RetireProductUseCase;
};

function useCaseReturning<UseCase>(result: unknown): UseCase {
  return {
    execute: vi.fn().mockResolvedValue(result),
  } as unknown as UseCase;
}

function createUseCases(
  overrides: Partial<PublicationUseCases> = {},
): PublicationUseCases {
  return {
    changeProductPriceUseCase: useCaseReturning({
      status: "published",
      publication: repricedPublication,
    }),
    planNewProductUseCase: useCaseReturning({ status: "valid", plan: {} }),
    planProductRevisionUseCase: useCaseReturning({ status: "valid", plan: {} }),
    publishNewProductUseCase: useCaseReturning({
      status: "published",
      publication,
    }),
    publishProductVersionUseCase: useCaseReturning({
      status: "published",
      publication,
    }),
    retireProductUseCase: useCaseReturning({ status: "retired", productId: 7 }),
    ...overrides,
  };
}

function createController(options: {
  managementAuthenticatorPort?: ManagementAuthenticatorPort;
  transportPolicy?: ManagementAuthConfig["transportPolicy"];
  useCases?: PublicationUseCases;
}): StoreProductManagementController {
  return new StoreProductManagementController({
    authConfig: { transportPolicy: options.transportPolicy ?? "any" },
    managementAuthenticatorPort:
      options.managementAuthenticatorPort ?? createAuthenticator(),
    ...(options.useCases ?? createUseCases()),
  });
}

function publicationRequest(
  overrides: { metadata?: unknown; url?: string } = {},
): Request {
  const formData = new FormData();

  formData.set(
    "metadata",
    typeof overrides.metadata === "string"
      ? overrides.metadata
      : JSON.stringify(overrides.metadata ?? metadata),
  );
  formData.set("cover", new File([PNG_BYTES], "cover.png"));
  formData.set("file0", new File([PDF_BYTES], "guide.pdf"));

  return new Request(
    overrides.url ?? "https://example.test/api/management/store/products",
    { body: formData, method: "POST" },
  );
}

describe("StoreProductManagementController authorization", () => {
  it.each([
    ["unauthenticated", { status: "unauthenticated" }, 401, "unauthorized"],
    ["forbidden", { status: "forbidden" }, 403, "forbidden"],
    ["unavailable", { status: "unavailable" }, 503, "auth_unavailable"],
  ])(
    "maps %s to its own status without consuming the upload",
    async (_label, authResult, status, code) => {
      // arrange
      const storeProductManagementController = createController({
        managementAuthenticatorPort: createAuthenticator(
          authResult as ManagementAuthenticationResult,
        ),
      });
      const request = publicationRequest();

      // act
      const response =
        await storeProductManagementController.publishProduct(request);

      // assert
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({
        success: false,
        error: { code },
      });
      expect(request.bodyUsed).toBe(false);
    },
  );

  it("refuses plaintext transport before authenticating at all", async () => {
    // arrange
    const managementAuthenticatorPort = createAuthenticator();
    const storeProductManagementController = createController({
      managementAuthenticatorPort,
      transportPolicy: "https_required",
    });

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({
        url: "http://example.test/api/management/store/products",
      }),
    );

    // assert
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { code: "insecure_transport" },
    });
    expect(managementAuthenticatorPort.authenticate).not.toHaveBeenCalled();
  });

  it("accepts a proxied HTTPS request when the edge forwards the protocol", async () => {
    // arrange
    const storeProductManagementController = createController({
      transportPolicy: "https_required",
    });
    const request = new Request(
      "http://example.test/api/management/store/products",
      {
        body: (() => {
          const formData = new FormData();

          formData.set("metadata", JSON.stringify(metadata));
          formData.set("cover", new File([PNG_BYTES], "cover.png"));
          formData.set("file0", new File([PDF_BYTES], "guide.pdf"));

          return formData;
        })(),
        headers: { "x-forwarded-proto": "https" },
        method: "POST",
      },
    );

    // act
    const response =
      await storeProductManagementController.publishProduct(request);

    // assert
    expect(response.status).toBe(201);
  });
});

describe("StoreProductManagementController payload handling", () => {
  it("rejects an upload beyond the publication ceiling", async () => {
    // arrange
    const storeProductManagementController = createController({});
    const request = new Request(
      "https://example.test/api/management/store/products",
      {
        body: new Uint8Array(MAX_PUBLICATION_BYTES + 1),
        headers: { "content-type": "multipart/form-data; boundary=oversized" },
        method: "POST",
      },
    );

    // act
    const response =
      await storeProductManagementController.publishProduct(request);

    // assert
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({
      error: { code: "payload_too_large" },
    });
  });

  it("rejects metadata that is not valid JSON", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({ metadata: "{not json" }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
  });

  it("rejects metadata that does not match the publication schema", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({ metadata: { ...metadata, typeSlugs: [] } }),
    );

    // assert
    expect(response.status).toBe(400);
  });

  it("rejects a customer filename carrying a path separator", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({
        metadata: {
          ...metadata,
          downloads: [
            { field: "file0", customerFilename: "../../escaped.pdf" },
          ],
        },
      }),
    );

    // assert
    expect(response.status).toBe(400);
  });

  it("rejects a descriptor whose named file is absent", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({
        metadata: {
          ...metadata,
          downloads: [{ field: "missing", customerFilename: "guide.pdf" }],
        },
      }),
    );

    // assert
    expect(response.status).toBe(400);
  });
});

describe("StoreProductManagementController outcomes", () => {
  it("returns 201 for a new publication and 200 for a replay", async () => {
    // arrange
    const controller = createController({});
    const replayController = createController({
      useCases: createUseCases({
        publishNewProductUseCase: useCaseReturning({
          status: "replayed",
          publication,
        }),
      }),
    });

    // act
    const created = await controller.publishProduct(publicationRequest());
    const replayed =
      await replayController.publishProduct(publicationRequest());

    // assert
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({
      publication: { replayed: false },
    });
    expect(replayed.status).toBe(200);
    expect(await replayed.json()).toMatchObject({
      publication: { replayed: true },
    });
  });

  it("reports a reused idempotency key with a different payload as a conflict", async () => {
    // arrange
    const storeProductManagementController = createController({
      useCases: createUseCases({
        publishNewProductUseCase: useCaseReturning({
          status: "idempotency_conflict",
        }),
      }),
    });

    // act
    const response =
      await storeProductManagementController.publishProduct(
        publicationRequest(),
      );

    // assert
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "idempotency_conflict" },
    });
  });

  it("returns the domain issues behind a rejected payload", async () => {
    // arrange
    const storeProductManagementController = createController({
      useCases: createUseCases({
        publishNewProductUseCase: useCaseReturning({
          status: "invalid",
          issues: [
            {
              code: "unknown_type",
              slug: "meal-prep",
              acceptedSlugs: ["e-books"],
            },
          ],
        }),
      }),
    });

    // act
    const response =
      await storeProductManagementController.publishProduct(
        publicationRequest(),
      );

    // assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: {
        code: "validation_failed",
        issues: [{ code: "unknown_type", acceptedSlugs: ["e-books"] }],
      },
    });
  });

  it("maps a missing product to 404 rather than a validation failure", async () => {
    // arrange
    const storeProductManagementController = createController({
      useCases: createUseCases({
        publishProductVersionUseCase: useCaseReturning({
          status: "invalid",
          issues: [{ code: "product_not_found" }],
        }),
      }),
    });

    const { slug: _slug, pricing: _pricing, ...revisionMetadata } = metadata;

    // act
    const response =
      await storeProductManagementController.publishProductVersion(
        publicationRequest({ metadata: revisionMetadata }),
        "404",
      );

    // assert
    expect(response.status).toBe(404);
  });

  it.each([["abc"], ["0"], ["-1"], [undefined]])(
    "rejects the product id %j as unknown",
    async (productId) => {
      // arrange
      const storeProductManagementController = createController({});

      // act
      const response = await storeProductManagementController.retireProduct(
        new Request("https://example.test/api/management/store/products/x", {
          method: "PATCH",
        }),
        productId,
      );

      // assert
      expect(response.status).toBe(404);
    },
  );

  it("retires a product", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.retireProduct(
      new Request("https://example.test/api/management/store/products/7", {
        method: "PATCH",
      }),
      "7",
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      product: { id: 7, lifecycleStatus: "archived" },
    });
  });

  it("reports infrastructure failure as unavailable rather than a business outcome", async () => {
    // arrange
    const storeProductManagementController = createController({
      useCases: createUseCases({
        retireProductUseCase: useCaseReturning({ status: "unavailable" }),
      }),
    });

    // act
    const response = await storeProductManagementController.retireProduct(
      new Request("https://example.test/api/management/store/products/7", {
        method: "PATCH",
      }),
      "7",
    );

    // assert
    expect(response.status).toBe(503);
  });

  it("requires the dry run to name either a new slug or a revision target", async () => {
    // arrange
    const storeProductManagementController = createController({});
    const { slug: _slug, idempotencyKey: _key, ...withoutTarget } = metadata;

    // act
    const response = await storeProductManagementController.validate(
      publicationRequest({ metadata: withoutTarget }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
  });

  it("rejects a dry run naming both a new slug and a revision target", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });
    const { idempotencyKey: _key, ...base } = metadata;

    // act
    const response = await storeProductManagementController.validate(
      publicationRequest({
        metadata: { ...base, targetProductSlug: "glute-growth-guide" },
      }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(useCases.planNewProductUseCase.execute).not.toHaveBeenCalled();
    expect(useCases.planProductRevisionUseCase.execute).not.toHaveBeenCalled();
  });

  it("routes a dry run naming a target product to the revision plan", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });
    const {
      slug: _slug,
      idempotencyKey: _key,
      pricing: _pricing,
      ...base
    } = metadata;

    // act
    await storeProductManagementController.validate(
      publicationRequest({
        metadata: { ...base, targetProductSlug: "glute-growth-guide" },
      }),
    );

    // assert
    expect(useCases.planProductRevisionUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ productSlug: "glute-growth-guide" }),
    );
    expect(useCases.planNewProductUseCase.execute).not.toHaveBeenCalled();
  });
});

function priceChangeRequest(
  body: unknown,
  overrides: { headers?: HeadersInit } = {},
): Request {
  return new Request(
    "https://example.test/api/management/store/products/7/prices",
    {
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json", ...overrides.headers },
      method: "POST",
    },
  );
}

describe("StoreProductManagementController strict publication schemas", () => {
  it("rejects an unknown top-level field on a new product", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({ metadata: { ...metadata, price: 3900 } }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
    expect(useCases.publishNewProductUseCase.execute).not.toHaveBeenCalled();
  });

  it("rejects an unknown field inside a download descriptor", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({
        metadata: {
          ...metadata,
          downloads: [
            {
              field: "file0",
              customerFilename: "GluteGrowthGuide.pdf",
              mimeType: "application/pdf",
            },
          ],
        },
      }),
    );

    // assert
    expect(response.status).toBe(400);
  });

  it.each([
    ["omits the pricing", { pricing: undefined }],
    ["sends a null pricing", { pricing: null }],
    ["sends an unknown kind", { pricing: { kind: "discounted" } }],
    [
      "sends amounts on a free pricing",
      {
        pricing: {
          kind: "free",
          ronCents: 19900,
          eurCents: 3900,
          usdCents: 4500,
        },
      },
    ],
    [
      "sends an unknown field inside a paid pricing",
      { pricing: { ...PAID_PRICING, gbpCents: 3300 } },
    ],
    ["sends the retired prices field", { prices: PAID_PRICING }],
  ])("rejects a new product that %s", async (_label, pricingFields) => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });

    // act
    const response = await storeProductManagementController.publishProduct(
      publicationRequest({ metadata: { ...metadata, ...pricingFields } }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
    expect(useCases.publishNewProductUseCase.execute).not.toHaveBeenCalled();
  });

  it("rejects a new-product dry run without a pricing", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });
    const { pricing: _pricing, ...withoutPricing } = metadata;

    // act
    const response = await storeProductManagementController.validate(
      publicationRequest({ metadata: withoutPricing }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(useCases.planNewProductUseCase.execute).not.toHaveBeenCalled();
  });

  it("rejects a pricing sent on a content revision", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });
    const { slug: _slug, ...revisionMetadata } = metadata;

    // act
    const response =
      await storeProductManagementController.publishProductVersion(
        publicationRequest({ metadata: revisionMetadata }),
        "7",
      );

    // assert
    expect(response.status).toBe(400);
    expect(
      useCases.publishProductVersionUseCase.execute,
    ).not.toHaveBeenCalled();
  });

  it("rejects a pricing on a dry run of a revision", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });
    const { slug: _slug, idempotencyKey: _key, ...base } = metadata;

    // act
    const response = await storeProductManagementController.validate(
      publicationRequest({
        metadata: { ...base, targetProductSlug: "glute-growth-guide" },
      }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(useCases.planProductRevisionUseCase.execute).not.toHaveBeenCalled();
  });

  it.each([
    ["free", { kind: "free" }],
    ["paid", PAID_PRICING],
    ["unvalidated paid", { kind: "paid", ronCents: 19900, eurCents: 39.5 }],
  ])(
    "passes a new product's %s pricing to the publication as submitted",
    async (_label, pricing) => {
      // arrange
      const useCases = createUseCases();
      const storeProductManagementController = createController({ useCases });

      // act
      await storeProductManagementController.publishProduct(
        publicationRequest({ metadata: { ...metadata, pricing } }),
      );

      // assert
      expect(useCases.publishNewProductUseCase.execute).toHaveBeenCalledWith(
        expect.objectContaining({ pricing }),
      );
    },
  );

  it("dry-runs a new paid product with its pricing and the key it ignores", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });

    // act
    const response = await storeProductManagementController.validate(
      publicationRequest({ metadata: { ...metadata, pricing: PAID_PRICING } }),
    );

    // assert
    expect(response.status).toBe(200);
    expect(useCases.planNewProductUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        pricing: PAID_PRICING,
        slug: "glute-growth-guide",
      }),
    );
  });
});

describe("StoreProductManagementController dry-run response", () => {
  it("reports the planned pricing as planned", async () => {
    // arrange
    const storeProductManagementController = createController({
      useCases: createUseCases({
        planNewProductUseCase: useCaseReturning({
          status: "valid",
          plan: {
            operation: "create_product",
            pricing: PAID_PRICING,
            productSlug: "glute-growth-guide",
          },
        }),
      }),
    });

    // act
    const response =
      await storeProductManagementController.validate(publicationRequest());

    // assert
    expect(await response.json()).toEqual({
      success: true,
      plan: {
        operation: "create_product",
        pricing: PAID_PRICING,
        productSlug: "glute-growth-guide",
      },
    });
  });
});

describe("StoreProductManagementController price changes", () => {
  it("authorizes before reading the body", async () => {
    // arrange
    const storeProductManagementController = createController({
      managementAuthenticatorPort: createAuthenticator({
        status: "unauthenticated",
      }),
    });
    const request = priceChangeRequest({
      idempotencyKey: "reprice-1",
      pricing: { kind: "free" },
    });

    // act
    const response = await storeProductManagementController.changeProductPrice(
      request,
      "7",
    );

    // assert
    expect(response.status).toBe(401);
    expect(request.bodyUsed).toBe(false);
  });

  it("records a new price and answers with the reprice publication", async () => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });

    // act
    const response = await storeProductManagementController.changeProductPrice(
      priceChangeRequest({
        idempotencyKey: "reprice-1",
        pricing: PAID_PRICING,
      }),
      "7",
    );

    // assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      success: true,
      publication: {
        id: 52,
        operation: "reprice_product",
        pricing: PAID_PRICING,
        productId: 7,
        productSlug: "glute-growth-guide",
        productVersionId: null,
        publishedAt: "2026-11-08T12:00:00.000Z",
        replayed: false,
      },
    });
    expect(useCases.changeProductPriceUseCase.execute).toHaveBeenCalledWith({
      idempotencyKey: "reprice-1",
      pricing: PAID_PRICING,
      productId: 7,
      publishedBy: PRINCIPAL,
    });
  });

  it("answers a replayed free change with 200 and its free pricing", async () => {
    // arrange
    const storeProductManagementController = createController({
      useCases: createUseCases({
        changeProductPriceUseCase: useCaseReturning({
          status: "replayed",
          publication: repricedPublication,
        }),
      }),
    });

    // act
    const response = await storeProductManagementController.changeProductPrice(
      priceChangeRequest({
        idempotencyKey: "reprice-1",
        pricing: { kind: "free" },
      }),
      "7",
    );

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      publication: { pricing: { kind: "free" }, replayed: true },
    });
  });

  it.each([
    ["omits the pricing", { idempotencyKey: "reprice-1" }],
    ["sends a null pricing", { idempotencyKey: "reprice-1", pricing: null }],
    [
      "sends an unknown kind",
      { idempotencyKey: "reprice-1", pricing: { kind: "discounted" } },
    ],
    [
      "sends amounts on a free pricing",
      {
        idempotencyKey: "reprice-1",
        pricing: {
          kind: "free",
          ronCents: 19900,
          eurCents: 3900,
          usdCents: 4500,
        },
      },
    ],
    [
      "sends the retired prices field",
      {
        idempotencyKey: "reprice-1",
        prices: { ronCents: 5, eurCents: 1, usdCents: 1 },
      },
    ],
    ["omits the idempotency key", { pricing: { kind: "free" } }],
    [
      "carries an unknown field",
      {
        idempotencyKey: "reprice-1",
        pricing: { kind: "free" },
        productVersionId: 3,
      },
    ],
    [
      "carries an unknown field inside a paid pricing",
      {
        idempotencyKey: "reprice-1",
        pricing: { kind: "paid", ronCents: 5, eurCents: 1, usdCents: 1, x: 1 },
      },
    ],
    ["is not JSON", "{not json"],
  ])("rejects a body that %s", async (_label, body) => {
    // arrange
    const useCases = createUseCases();
    const storeProductManagementController = createController({ useCases });

    // act
    const response = await storeProductManagementController.changeProductPrice(
      priceChangeRequest(body),
      "7",
    );

    // assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
    expect(useCases.changeProductPriceUseCase.execute).not.toHaveBeenCalled();
  });

  it("rejects an oversized body", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.changeProductPrice(
      priceChangeRequest({
        idempotencyKey: "x".repeat(20_000),
        pricing: { kind: "free" },
      }),
      "7",
    );

    // assert
    expect(response.status).toBe(413);
  });

  it("reports a malformed product id as unknown", async () => {
    // arrange
    const storeProductManagementController = createController({});

    // act
    const response = await storeProductManagementController.changeProductPrice(
      priceChangeRequest({
        idempotencyKey: "reprice-1",
        pricing: { kind: "free" },
      }),
      "abc",
    );

    // assert
    expect(response.status).toBe(404);
  });

  it.each([
    [
      "an unknown product",
      { status: "invalid", issues: [{ code: "product_not_found" }] },
      404,
      "not_found",
    ],
    [
      "a reused key",
      { status: "idempotency_conflict" },
      409,
      "idempotency_conflict",
    ],
    [
      "an unchanged price",
      { status: "invalid", issues: [{ code: "price_unchanged" }] },
      400,
      "validation_failed",
    ],
    ["unavailable storage", { status: "unavailable" }, 503, "server_error"],
  ])("maps %s", async (_label, result, status, code) => {
    // arrange
    const storeProductManagementController = createController({
      useCases: createUseCases({
        changeProductPriceUseCase: useCaseReturning(result),
      }),
    });

    // act
    const response = await storeProductManagementController.changeProductPrice(
      priceChangeRequest({
        idempotencyKey: "reprice-1",
        pricing: { kind: "free" },
      }),
      "7",
    );

    // assert
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  });
});
