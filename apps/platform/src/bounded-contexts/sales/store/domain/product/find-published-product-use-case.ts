import type { OfferedCatalog } from "./offered-catalog";
import type { PublishedProduct } from "./product";

export type PublishedProductResult =
  | { status: "available"; product: PublishedProduct }
  | { status: "not_found" }
  | { status: "unavailable" };

export class FindPublishedProductUseCase {
  constructor(private readonly options: { offeredCatalog: OfferedCatalog }) {}

  async execute(slug: string): Promise<PublishedProductResult> {
    try {
      const product = await this.options.offeredCatalog.findBySlug(slug);

      return product
        ? { status: "available", product }
        : { status: "not_found" };
    } catch {
      return { status: "unavailable" };
    }
  }
}
