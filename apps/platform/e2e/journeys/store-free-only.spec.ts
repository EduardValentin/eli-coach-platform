import type { ProductPricingRequest } from "~/bounded-contexts/sales/store/public/store-management";

import { test } from "../support/fixtures";
import { resolveRunId } from "../support/run-id";
import type { StoreProductFields } from "../support/store-product-requests";

const RUN_ID = resolveRunId();
const PLAN_PRICING: ProductPricingRequest = {
  kind: "paid",
  ronCents: 19900,
  eurCents: 3900,
  usdCents: 4500,
};
const FREE_PRICING: ProductPricingRequest = { kind: "free" };

function storeProductFieldsOf(
  name: string,
  scenarioTag: string,
  pricing: ProductPricingRequest,
): StoreProductFields {
  return {
    slug: `${name.toLowerCase().replaceAll(" ", "-")}-${RUN_ID}-${scenarioTag}`,
    title: `${name} ${scenarioTag}`,
    pricing,
  };
}

test(
  "a visitor sees only free resources and cannot open a paid product while paid products are off",
  { tag: "@critical" },
  async ({
    scenarioTag,
    storeCartDrawer,
    storeCatalog,
    storeProduct,
    storeProductRequests,
    visitorEmail,
  }) => {
    // arrange
    const plan = storeProductFieldsOf("Lean Plan", scenarioTag, PLAN_PRICING);
    const guide = storeProductFieldsOf(
      "Posture Guide",
      scenarioTag,
      FREE_PRICING,
    );
    await storeProductRequests.publishAccepted(plan);
    await storeProductRequests.publishAccepted(guide);

    // act
    await storeCatalog.openFreeOnly();

    // assert
    await storeCatalog.expectFreeGetAction(guide.title);
    await storeCatalog.expectNoCurrencyChoice();
    await storeCatalog.expectNoProductTitled(plan.title);

    // act
    await storeProduct.expectNotFound(plan);
    await storeCatalog.openFreeOnly();
    await storeCatalog.getForFree(guide.title);
    await storeCartDrawer.sendFreeResources(visitorEmail);
  },
);
