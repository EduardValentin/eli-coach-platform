import {
  ProductPricing,
  type ProductPricingSnapshot,
} from "~/bounded-contexts/sales/store/domain/product";

export type StoredProductPricingSnapshot = {
  ronCents: number | null;
  eurCents: number | null;
  usdCents: number | null;
};

export class StoredProductPricing {
  private constructor(private readonly columns: StoredProductPricingSnapshot) {}

  static fromColumns(
    columns: StoredProductPricingSnapshot,
  ): StoredProductPricing {
    return new StoredProductPricing({
      ronCents: columns.ronCents,
      eurCents: columns.eurCents,
      usdCents: columns.usdCents,
    });
  }

  static fromPricing(pricing: ProductPricingSnapshot): StoredProductPricing {
    return pricing.kind === "paid"
      ? new StoredProductPricing({
          ronCents: pricing.ronCents,
          eurCents: pricing.eurCents,
          usdCents: pricing.usdCents,
        })
      : new StoredProductPricing({
          ronCents: null,
          eurCents: null,
          usdCents: null,
        });
  }

  toPricing(): ProductPricing | null {
    const { ronCents, eurCents, usdCents } = this.columns;

    if (ronCents === null && eurCents === null && usdCents === null) {
      return ProductPricing.free();
    }

    if (ronCents === null || eurCents === null || usdCents === null) {
      return null;
    }

    return ProductPricing.reconstitute({
      kind: "paid",
      ronCents,
      eurCents,
      usdCents,
    });
  }

  toSnapshot(): StoredProductPricingSnapshot {
    return { ...this.columns };
  }
}
