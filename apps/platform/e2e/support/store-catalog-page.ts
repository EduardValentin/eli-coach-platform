import { expect, type Locator, type Page } from "@playwright/test";
import { STORE_PATH } from "~/bounded-contexts/sales/public/paths";
import type { StoreCurrency } from "~/bounded-contexts/sales/store/public/store-currency";

import { HYDRATION_RETRY_TIMEOUT_MS } from "./locator-text";
import { FREE_TAG, type StoreCartDrawer } from "./store-cart-drawer";

const PLANS = "Plans";

const FREE_RESOURCES = "Free resources";

export class StoreCatalogPage {
  constructor(
    private readonly page: Page,
    private readonly cartDrawer: StoreCartDrawer,
  ) {}

  private card(section: string, title: string): Locator {
    return this.page
      .getByRole("region", { name: section, exact: true })
      .getByRole("article")
      .filter({
        has: this.page.getByRole("heading", {
          name: title,
          exact: true,
        }),
      });
  }

  private currencyControl(): Locator {
    return this.page.getByRole("combobox", { name: "Currency" });
  }

  async open(): Promise<void> {
    await this.page.goto(STORE_PATH);
    await expect(
      this.page.getByRole("heading", {
        name: "Find the right plan",
        exact: true,
      }),
    ).toBeVisible();
  }

  async openFreeOnly(): Promise<void> {
    await this.page.goto(`${STORE_PATH}?ff.STORE_PAID_PRODUCTS=false`);
    await expect(
      this.page.getByRole("heading", { name: "Free resources", exact: true }),
    ).toBeVisible();
  }

  async expectNoCurrencyChoice(): Promise<void> {
    await expect(this.currencyControl()).toHaveCount(0);
  }

  async expectFreeGetAction(title: string): Promise<void> {
    await expect(
      this.page.getByRole("button", { name: `Get ${title} for free` }),
    ).toBeVisible();
  }

  async expectNoProductTitled(title: string): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: title, exact: true }),
    ).toHaveCount(0);
  }

  async chooseCurrency(currency: StoreCurrency): Promise<void> {
    const control = this.currencyControl();

    await expect(async () => {
      await control.click();
      await this.page
        .getByRole("option", { name: new RegExp(`^${currency} `) })
        .click();
      await expect(control).toContainText(currency, {
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async expectCurrency(currency: StoreCurrency): Promise<void> {
    await expect(this.currencyControl()).toContainText(currency);
  }

  async addToCart(title: string): Promise<void> {
    await this.cartDrawer.openThrough(
      this.page.getByRole("button", { name: `Add ${title} to cart` }),
    );
  }

  async getForFree(title: string): Promise<void> {
    await this.cartDrawer.openThrough(
      this.page.getByRole("button", { name: `Get ${title} for free` }),
    );
  }

  async expectPlanAt(title: string, price: string): Promise<void> {
    await expect(
      this.card(PLANS, title).getByText(price, { exact: true }),
    ).toBeVisible();
    await expect(this.card(FREE_RESOURCES, title)).toHaveCount(0);
  }

  async expectFreeResource(title: string): Promise<void> {
    await expect(
      this.card(FREE_RESOURCES, title).getByText(FREE_TAG, { exact: true }),
    ).toBeVisible();
    await expect(this.card(PLANS, title)).toHaveCount(0);
  }
}
