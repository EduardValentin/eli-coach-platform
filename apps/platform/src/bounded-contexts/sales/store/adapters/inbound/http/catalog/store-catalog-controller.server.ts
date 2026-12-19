import { joinBasePath } from "~/shared/http/base-path";
import type {
  FindPublishedProductUseCase,
  ListPublishedProductsUseCase,
  PublishedProduct,
} from "~/bounded-contexts/sales/store/domain/product";
import {
  storeCatalogResponseSchema,
  storeProductSchema,
  type StoreProduct,
} from "~/bounded-contexts/sales/store/public/store";

type StoreCatalogControllerOptions = {
  appBasePath: string;
  findPublishedProductUseCase: FindPublishedProductUseCase;
  listPublishedProductsUseCase: ListPublishedProductsUseCase;
};

const UNAVAILABLE_MESSAGE = "The store is temporarily unavailable.";

export class StoreCatalogController {
  constructor(private readonly options: StoreCatalogControllerOptions) {}

  async getPublishedCatalog(): Promise<Response> {
    const result = await this.options.listPublishedProductsUseCase.execute();

    if (result.status === "unavailable") {
      return Response.json(
        storeCatalogResponseSchema.parse({
          error: {
            code: "server_error",
            message: UNAVAILABLE_MESSAGE,
          },
          success: false,
        }),
        { status: 503 },
      );
    }

    return Response.json(
      storeCatalogResponseSchema.parse({
        paidProductsOffered: result.paidProductsOffered,
        products: result.products.map((product) =>
          this.toStoreProduct(product),
        ),
        success: true,
      }),
    );
  }

  async getPublishedProductBySlug(slug: string): Promise<Response> {
    const result = await this.options.findPublishedProductUseCase.execute(slug);

    if (result.status === "not_found") {
      return new Response("Not Found", { status: 404 });
    }

    if (result.status === "unavailable") {
      return new Response(UNAVAILABLE_MESSAGE, { status: 503 });
    }

    return Response.json(this.toStoreProduct(result.product));
  }

  private toStoreProduct(product: PublishedProduct): StoreProduct {
    return storeProductSchema.parse({
      cardSummary: product.version.cardSummary,
      cover: {
        alt: product.version.cover.alt,
        url: joinBasePath(
          this.options.appBasePath,
          `/api/store/covers/${encodeURIComponent(
            product.version.cover.assetKey,
          )}`,
        ),
      },
      creatorName: product.version.creatorName,
      detailDescription: product.version.detailDescription,
      goals: product.version.goals,
      includedItems: product.version.includedItems,
      price: this.catalogPrice(product),
      slug: product.slug,
      title: product.version.title,
      types: product.version.types,
    });
  }

  private catalogPrice(product: PublishedProduct): StoreProduct["price"] {
    const pricing = product.pricing.toSnapshot();

    return pricing.kind === "paid"
      ? {
          ronCents: pricing.ronCents,
          eurCents: pricing.eurCents,
          usdCents: pricing.usdCents,
        }
      : null;
  }
}
