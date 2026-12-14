import type { PaidProductsOfferPort } from "./paid-products-offer-port";
import type { PublishedProduct } from "./product";
import type { StoreCatalogPort } from "./store-catalog-port";

export type OfferedProducts = {
  products: readonly PublishedProduct[];
  paidProductsOffered: boolean;
};

type OfferedCatalogPorts = {
  storeCatalogPort: StoreCatalogPort;
  paidProductsOfferPort: PaidProductsOfferPort;
};

export class OfferedCatalog {
  constructor(private readonly ports: OfferedCatalogPorts) {}

  async list(): Promise<OfferedProducts> {
    const [published, paidProductsOffered] = await Promise.all([
      this.ports.storeCatalogPort.getPublishedCatalog(),
      this.ports.paidProductsOfferPort.areOffered(),
    ]);

    return {
      products: paidProductsOffered
        ? published
        : published.filter((product) => !product.isPaid()),
      paidProductsOffered,
    };
  }

  async findBySlug(slug: string): Promise<PublishedProduct | null> {
    const product =
      await this.ports.storeCatalogPort.getPublishedProductBySlug(slug);

    if (product === null || !product.isPaid()) {
      return product;
    }

    return (await this.ports.paidProductsOfferPort.areOffered())
      ? product
      : null;
  }
}
