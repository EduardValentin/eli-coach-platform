import { expect, type Locator, type Page } from "@playwright/test";

export class CoachMealPlanPage {
  constructor(private readonly page: Page) {}

  private get panelToggle(): Locator {
    return this.page.getByRole("button", {
      name: "Meals & times",
      exact: true,
    });
  }

  private get drawer(): Locator {
    return this.page.getByRole("dialog", { name: "Meals & times" });
  }

  private name(meal: string): Locator {
    return this.page.getByRole("textbox", {
      name: `Name of ${meal}`,
      exact: true,
    });
  }

  private time(meal: string): Locator {
    return this.page.getByRole("combobox", {
      name: `Time of ${meal}`,
      exact: true,
    });
  }

  async openFromSections(): Promise<void> {
    await this.page
      .getByRole("button", { name: "Meal plan", exact: true })
      .click();
  }

  async openPanel(): Promise<void> {
    await this.panelToggle.click();
  }

  async expectWeek(columns: readonly string[]): Promise<void> {
    await expect(
      this.page.getByRole("columnheader").filter({ hasText: /\d{2}:\d{2}/ }),
    ).toHaveText(columns.map((column) => new RegExp(column)));
    await expect(this.page.getByRole("rowheader")).toHaveCount(7);
  }

  async rename(meal: string, name: string): Promise<void> {
    await this.name(meal).fill(name);
    await this.name(meal).press("Enter");
  }

  async retime(meal: string, time: string): Promise<void> {
    await this.time(meal).click();
    await this.page.getByRole("option", { name: time, exact: true }).click();
    await expect(this.page.getByRole("listbox")).toHaveCount(0);
  }

  async addMealNamed(name: string): Promise<void> {
    await this.page.getByRole("button", { name: "Add meal" }).click();
    await expect(this.name("New meal")).toBeFocused();
    await this.page.keyboard.type(name);
    await this.page.keyboard.press("Enter");
  }

  async remove(meal: string): Promise<void> {
    await this.page
      .getByRole("button", { name: `Remove ${meal}`, exact: true })
      .click();
  }

  async expectProblem(problem: string): Promise<void> {
    await expect(
      this.page.getByRole("alert").filter({ hasText: problem }),
    ).toBeVisible();
  }

  async typeName(meal: string, text: string): Promise<void> {
    await this.name(meal).fill(text);
  }

  async pressEscapeInName(meal: string): Promise<void> {
    await this.name(meal).press("Escape");
  }

  async expectName(meal: string): Promise<void> {
    await expect(this.name(meal)).toHaveValue(meal);
  }

  async expectDrawerOpen(): Promise<void> {
    await expect(this.drawer).toBeVisible();
  }

  async expectDrawerClosedWithFocusOnToggle(): Promise<void> {
    await expect(this.drawer).toHaveCount(0);
    await expect(this.panelToggle).toBeFocused();
  }
}
