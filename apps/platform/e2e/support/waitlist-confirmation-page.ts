import { expect, type Locator, type Page } from "@playwright/test";

import { WAITLIST_CONFIRMATION_ROUTE_SEGMENT } from "~/bounded-contexts/sales/waitlist/public/paths";

import { escapedPattern } from "./locator-text";

export const WAITLIST_CONFIRMATION_LINK = new RegExp(
  `/${escapedPattern(WAITLIST_CONFIRMATION_ROUTE_SEGMENT)}#[\\w-]+$`,
);

export class WaitlistConfirmationPage {
  constructor(private readonly page: Page) {}

  private get confirmButton(): Locator {
    return this.page.getByRole("button", { name: "Confirm my email" });
  }

  private get confirmedHeading(): Locator {
    return this.page.getByRole("heading", { name: "You're in." });
  }

  async open(link: string): Promise<void> {
    await this.page.goto(link);
  }

  async expectAsksToConfirm(): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: "Confirm your email" }),
    ).toBeVisible();
    await expect(this.confirmButton).toBeEnabled();
  }

  async confirm(): Promise<void> {
    await this.confirmButton.click();
  }

  async expectConfirmed(): Promise<void> {
    await expect(this.confirmedHeading).toBeVisible();
    await expect(this.confirmedHeading).toBeFocused();
  }

  async expectConfirmedEarlier(): Promise<void> {
    await expect(this.confirmedHeading).toBeVisible();
    await expect(this.confirmButton).toHaveCount(0);
  }
}
