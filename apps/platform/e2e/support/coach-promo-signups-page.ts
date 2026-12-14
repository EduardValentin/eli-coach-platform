import { expect, type Page } from "@playwright/test";

import {
  actUntil,
  escapedPattern,
  HYDRATION_RETRY_TIMEOUT_MS,
} from "./locator-text";

const PROMOS_PATH = "/coach/promos";

export class CoachPromoSignupsPage {
  constructor(private readonly page: Page) {}

  private get searchField() {
    return this.page.getByRole("searchbox", { name: "Search sign-ups" });
  }

  private get statusFilter() {
    return this.page.getByRole("combobox", { name: "Status" });
  }

  private get signupRows() {
    return this.page
      .getByRole("row")
      .filter({ has: this.page.getByRole("cell") });
  }

  async open(): Promise<void> {
    await this.page.goto(PROMOS_PATH);
  }

  async openFromNavigation(): Promise<void> {
    await this.page
      .getByRole("navigation", { name: "Coach portal navigation" })
      .getByRole("link", { name: "Promos" })
      .click();
    await expect(this.page).toHaveURL(new RegExp(`${PROMOS_PATH}$`));
  }

  async rowEmails(): Promise<string[]> {
    return this.signupRows.locator("td:first-child").allInnerTexts();
  }

  async search(text: string): Promise<void> {
    await expect(async () => {
      await this.searchField.fill(text);
      await expect(this.page).toHaveURL(
        (url) => url.searchParams.get("q") === text,
        { timeout: HYDRATION_RETRY_TIMEOUT_MS },
      );
    }).toPass();
  }

  async chooseStatus(label: string): Promise<void> {
    const option = this.page.getByRole("option", {
      name: new RegExp(`^${escapedPattern(label)} \\d+$`),
    });

    await actUntil(
      () => this.statusFilter.click(),
      (within) => expect(option).toBeVisible(within),
    );
    await option.click();
  }

  async expectRows(emails: readonly string[]): Promise<void> {
    await expect(this.signupRows).toHaveText(
      emails.map((email) => new RegExp(escapedPattern(email))),
    );
  }

  async expectRowBadge(email: string, label: string): Promise<void> {
    await expect(
      this.signupRows
        .filter({ hasText: email })
        .getByText(label, { exact: true }),
    ).toBeVisible();
  }

  async expectCount(text: string): Promise<void> {
    await expect(this.page.getByText(text, { exact: true })).toBeVisible();
  }
}
