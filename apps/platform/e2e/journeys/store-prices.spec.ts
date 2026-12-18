import { STORE_PATH } from "~/bounded-contexts/sales/public/paths";
import { STORE_CURRENCY_COOKIE_NAME } from "~/bounded-contexts/sales/store/public/store-currency";
import type { ProductPricingRequest } from "~/bounded-contexts/sales/store/public/store-management";

import { expect, test } from "../support/fixtures";
import { resolveRunId } from "../support/run-id";
import type { StoreProductFields } from "../support/store-product-requests";

const RUN_ID = resolveRunId();
const PLAN_PRICING: ProductPricingRequest = {
  kind: "paid",
  ronCents: 19900,
  eurCents: 3900,
  usdCents: 4500,
};
const RAISED_PLAN_PRICING: ProductPricingRequest = {
  kind: "paid",
  ronCents: 24900,
  eurCents: 4900,
  usdCents: 5500,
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

test.describe("a visitor in Romania", () => {
  test.use({ timezoneId: "Europe/Bucharest" });

  test(
    "a visitor sees a paid plan in her chosen currency across the store, the product page and the cart",
    { tag: "@critical" },
    async ({
      page,
      scenarioTag,
      storeCartDrawer,
      storeCatalog,
      storeProduct,
      storeProductRequests,
    }) => {
      // arrange
      const plan = storeProductFieldsOf(
        "Glute Plan",
        scenarioTag,
        PLAN_PRICING,
      );
      const guide = storeProductFieldsOf(
        "Mobility Guide",
        scenarioTag,
        FREE_PRICING,
      );
      await storeProductRequests.publishAccepted(plan);
      await storeProductRequests.publishAccepted(guide);

      // act
      await storeCatalog.open();

      // assert
      await storeCatalog.expectPlanAt(plan.title, "199.00 lei");
      await storeCatalog.expectCurrency("RON");

      // act
      await storeCatalog.chooseCurrency("USD");

      // assert
      await storeCatalog.expectPlanAt(plan.title, "$45.00");

      // act
      await page.reload();

      // assert
      await storeCatalog.expectPlanAt(plan.title, "$45.00");

      // act
      await storeProduct.open(plan);

      // assert
      await storeProduct.expectPrice("$45.00");

      // act
      await storeProduct.addToCart(plan.title);
      await storeCartDrawer.close();
      await storeCatalog.open();
      await storeCatalog.getForFree(guide.title);

      // assert
      await storeCartDrawer.expectLinePrice(plan.title, "$45.00");
      await storeCartDrawer.expectFreeLine(guide.title);
      await storeCartDrawer.expectTotal("$45.00");
    },
  );

  test(
    "a price change moves a product from the plans to the free resources and back",
    { tag: "@completeness" },
    async ({ page, scenarioTag, storeCatalog, storeProductRequests }) => {
      // arrange
      const plan = storeProductFieldsOf(
        "Hormone Plan",
        scenarioTag,
        PLAN_PRICING,
      );
      const productId = await storeProductRequests.publishAccepted(plan);

      // act
      await storeCatalog.open();

      // assert
      await storeCatalog.expectPlanAt(plan.title, "199.00 lei");

      // act
      await storeProductRequests.changePricingAccepted(productId, FREE_PRICING);
      await page.reload();

      // assert
      await storeCatalog.expectFreeResource(plan.title);

      // act
      await storeProductRequests.changePricingAccepted(
        productId,
        RAISED_PLAN_PRICING,
      );
      await page.reload();

      // assert
      await storeCatalog.expectPlanAt(plan.title, "249.00 lei");
    },
  );
});

test.describe("a visitor elsewhere in Europe", () => {
  test.use({ timezoneId: "Europe/Berlin" });

  test(
    "a visitor elsewhere in Europe sees euros without choosing, and nothing is saved",
    { tag: "@completeness" },
    async ({
      page,
      scenarioTag,
      storeCatalog,
      storeProduct,
      storeProductRequests,
    }) => {
      // arrange
      const plan = storeProductFieldsOf(
        "Mobility Plan",
        scenarioTag,
        PLAN_PRICING,
      );
      await storeProductRequests.publishAccepted(plan);
      const consoleErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") {
          consoleErrors.push(message.text());
        }
      });

      // act
      await storeCatalog.open();

      // assert
      await storeCatalog.expectPlanAt(plan.title, "€39.00");
      await storeCatalog.expectCurrency("EUR");

      // act
      await storeProduct.open(plan);

      // assert
      await storeProduct.expectPrice("€39.00");
      const cookies = await page.context().cookies();
      expect(
        cookies.some((cookie) => cookie.name === STORE_CURRENCY_COOKIE_NAME),
      ).toBe(false);
      expect(consoleErrors.filter((text) => /hydrat/i.test(text))).toEqual([]);
      const firstHtml = await (await page.request.get(STORE_PATH)).text();
      expect(firstHtml).toContain("199.00 lei");
    },
  );
});
