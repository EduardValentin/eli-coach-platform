import type { PaidProductsOfferPort } from "~/bounded-contexts/sales/store/domain/product";
import { STORE_PAID_PRODUCTS_FEATURE_FLAG } from "~/bounded-contexts/operations/public/feature-flags";
import { type FeatureFlagsFacade } from "~/bounded-contexts/operations/public/feature-flags-facade";

export class OperationsPaidProductsOfferAdapter implements PaidProductsOfferPort {
  constructor(private readonly featureFlagsFacade: FeatureFlagsFacade) {}

  async areOffered(): Promise<boolean> {
    try {
      return await this.featureFlagsFacade.isOn(
        STORE_PAID_PRODUCTS_FEATURE_FLAG,
      );
    } catch {
      return false;
    }
  }
}
