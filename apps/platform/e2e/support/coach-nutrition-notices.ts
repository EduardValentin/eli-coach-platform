import { expect, type Locator, type Page } from "@playwright/test";

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export class CoachNutritionNotices {
  constructor(private readonly page: Page) {}

  private get newWeight(): Locator {
    return this.page.getByRole("group", { name: "New weight", exact: true });
  }

  private get refitOffer(): Locator {
    return this.page.getByRole("group", {
      name: "Daily calories changed",
      exact: true,
    });
  }

  private get refitted(): Locator {
    return this.page.getByRole("group", {
      name: "Week refitted",
      exact: true,
    });
  }

  private get dialog(): Locator {
    return this.page.getByRole("dialog");
  }

  private get openSuggestion(): Locator {
    return this.newWeight.getByRole("button", {
      name: "See suggested targets",
    });
  }

  private get openRefit(): Locator {
    return this.refitOffer.getByRole("button", { name: "Refit the week" });
  }

  private get undo(): Locator {
    return this.refitted.getByRole("button", { name: "Undo" });
  }

  async setAdjustment(percent: string): Promise<void> {
    const field = this.page.getByRole("textbox", {
      name: "Adjustment",
      exact: true,
    });
    await field.fill(percent);
    await field.press("Tab");
  }

  async expectNewWeight(weights: string): Promise<void> {
    await expect(this.newWeight).toContainText(weights);
  }

  async expectNoNewWeight(): Promise<void> {
    await expect(this.openSuggestion).toHaveCount(0);
  }

  async expectRefitOffered(): Promise<void> {
    await expect(this.openRefit).toBeVisible();
  }

  async expectNoRefitNotice(): Promise<void> {
    await expect(this.refitOffer).toHaveCount(0);
    await expect(this.refitted).toHaveCount(0);
  }

  async openSuggestedTargets(): Promise<void> {
    await this.openSuggestion.press("Enter");
    await expect(this.dialog).toBeVisible();
  }

  async expectBothTargets(): Promise<void> {
    await expect(
      this.dialog.getByRole("region", { name: "Current targets" }),
    ).toBeVisible();
    await expect(
      this.dialog.getByRole("region", { name: "Suggested targets" }),
    ).toBeVisible();
  }

  async closeDialogWithEscape(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.dialog).toHaveCount(0);
  }

  async expectFocusOnSuggestionControl(): Promise<void> {
    await expect(this.openSuggestion).toBeFocused();
  }

  async useSuggestedTargets(): Promise<void> {
    await this.dialog
      .getByRole("button", { name: "Use suggested targets" })
      .press("Enter");
    await expect(this.openRefit).toBeFocused();
  }

  async dismissSuggestion(): Promise<void> {
    await this.newWeight
      .getByRole("button", { name: "Dismiss suggested targets" })
      .press("Enter");
  }

  async openRefitTheWeek(): Promise<void> {
    await this.openRefit.press("Enter");
    await expect(this.dialog).toBeVisible();
  }

  async expectEveryDayPreviewed(): Promise<void> {
    for (const day of WEEKDAYS) {
      await expect(
        this.dialog.getByRole("heading", { name: day, exact: true }),
      ).toBeVisible();
    }
  }

  async refitAllDays(): Promise<void> {
    await this.dialog
      .getByRole("button", { name: "Refit all 7 days" })
      .press("Enter");
    await expect(this.undo).toBeFocused();
  }

  async undoRefit(): Promise<void> {
    await this.undo.press("Enter");
    await expect(this.openRefit).toBeFocused();
  }
}
