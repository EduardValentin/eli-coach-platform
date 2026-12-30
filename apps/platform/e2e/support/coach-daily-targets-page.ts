import { expect, type Locator, type Page } from "@playwright/test";

import { clickUntil } from "./locator-text";

export type FormulaEntry = {
  name: string;
  weight: string;
  height: string;
  age: string;
  constant: string;
};

export class CoachDailyTargetsPage {
  constructor(private readonly page: Page) {}

  private get formula(): Locator {
    return this.page.getByRole("combobox", { name: "Formula", exact: true });
  }

  private get dialog(): Locator {
    return this.page.getByRole("dialog");
  }

  private field(name: string): Locator {
    return this.dialog.getByRole("textbox", { name, exact: true });
  }

  async openFromSections(): Promise<void> {
    await clickUntil(
      this.page
        .getByRole("navigation", { name: "Program sections" })
        .getByRole("button", { name: "Daily targets", exact: true }),
      () => expect(this.formula).toBeVisible(),
    );
  }

  private async pick(option: string): Promise<void> {
    await this.formula.click();
    await this.page.getByRole("option", { name: option, exact: true }).click();
  }

  async choose(formula: string): Promise<void> {
    await this.pick(formula);
  }

  async fillNewFormula(entry: FormulaEntry): Promise<void> {
    await this.pick("New formula");
    await this.field("Formula name").fill(entry.name);
    await this.field("Weight (kg) ×").fill(entry.weight);
    await this.field("Height (cm) ×").fill(entry.height);
    await this.field("Age (years) ×").fill(entry.age);
    await this.field("Constant").fill(entry.constant);
  }

  async saveAndUse(): Promise<void> {
    await this.dialog.getByRole("button", { name: "Save and use" }).click();
    await expect(this.dialog).toBeHidden();
  }

  async changeConstant(formula: string, constant: string): Promise<void> {
    await this.pick("Manage formulas");
    await this.dialog
      .getByRole("button", { name: `Edit ${formula}`, exact: true })
      .click();
    await this.field("Constant").fill(constant);
    await this.dialog
      .getByRole("button", { name: "Save", exact: true })
      .click();
    await this.dialog.getByRole("button", { name: "Close" }).click();
  }

  async deleteOnlyFormula(formula: string): Promise<void> {
    await this.pick("Manage formulas");
    await this.dialog
      .getByRole("button", { name: `Delete ${formula}`, exact: true })
      .click();
    await this.dialog.getByRole("button", { name: "Delete formula" }).click();
    await expect(this.dialog).toBeHidden();
  }

  async expectPreview(figure: string): Promise<void> {
    await expect(this.dialog.getByRole("status")).toContainText(figure);
  }

  async expectSaveRefused(reason: string): Promise<void> {
    await expect(this.dialog.getByRole("status")).toContainText(reason);
    await expect(
      this.dialog.getByRole("button", { name: "Save and use" }),
    ).toHaveAttribute("aria-disabled", "true");
  }

  async expectChosen(formula: string): Promise<void> {
    await expect(this.formula).toHaveText(formula);
  }

  async expectRestingRate(figure: string): Promise<void> {
    await expect(
      this.page
        .getByRole("region", { name: "Calories", exact: true })
        .getByText(figure, { exact: true }),
    ).toBeVisible();
  }

  async expectNote(note: string): Promise<void> {
    await expect(this.formula).toHaveAccessibleDescription(note);
  }
}
