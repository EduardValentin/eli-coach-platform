import type { OfferedCatalog } from "./offered-catalog";
import type { PublishedProduct } from "./product";

export type PublishedCatalogResult =
  | {
      status: "available";
      products: readonly PublishedProduct[];
      paidProductsOffered: boolean;
    }
  | { status: "unavailable" };

export class ListPublishedProductsUseCase {
  constructor(private readonly options: { offeredCatalog: OfferedCatalog }) {}

  async execute(): Promise<PublishedCatalogResult> {
    try {
      return {
        status: "available",
        ...(await this.options.offeredCatalog.list()),
      };
    } catch {
      return { status: "unavailable" };
    }
  }
}
