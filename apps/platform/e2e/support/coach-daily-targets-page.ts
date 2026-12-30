import { expect, type Locator, type Page } from "@playwright/test";

import { clickUntil } from "./locator-text";

export type CyclePhaseName =
  "Menstrual" | "Follicular" | "Ovulatory" | "Luteal";

export type FormulaEntry = {
  name: string;
  weight: string;
  height: string;
  age: string;
  constant: string;
};

export class CoachDailyTargetsPage {
  constructor(private readonly page: Page) {}

  private get card(): Locator {
    return this.page.getByRole("region", { name: "Cycle phases", exact: true });
  }

  private get cycleAction(): Locator {
    return this.card.getByRole("button", { name: /edit cycle details$/ });
  }

  private get cycleDetails(): Locator {
    return this.page.getByRole("dialog", { name: "Cycle details" });
  }

  private get cycleLength(): Locator {
    return this.cycleDetails.getByRole("textbox", {
      name: "Cycle length (days)",
    });
  }

  private get formula(): Locator {
    return this.page.getByRole("combobox", { name: "Formula", exact: true });
  }

  private get dialog(): Locator {
    return this.page.getByRole("dialog");
  }

  private field(name: string): Locator {
    return this.dialog.getByRole("textbox", { name, exact: true });
  }

  private phase(phase: CyclePhaseName): Locator {
    return this.card
      .getByRole("listitem")
      .filter({ has: this.page.getByText(phase, { exact: true }) });
  }

  private change(phase: CyclePhaseName): Locator {
    return this.phase(phase).getByRole("textbox", {
      name: `${phase}, calories to add or remove`,
      exact: true,
    });
  }

  async openFromSections(): Promise<void> {
    await clickUntil(
      this.page
        .getByRole("navigation", { name: "Program sections" })
        .getByRole("button", { name: "Daily targets", exact: true }),
      () =>
        expect(
          this.page.getByRole("heading", {
            name: "Daily targets",
            exact: true,
          }),
        ).toBeVisible(),
    );
  }

  async setDailyCalories(kcal: string): Promise<void> {
    const field = this.page.getByRole("textbox", {
      name: "Daily calories",
      exact: true,
    });
    await field.fill(kcal);
    await field.press("Tab");
  }

  async changePhase(phase: CyclePhaseName, kcal: string): Promise<void> {
    await this.change(phase).fill(kcal);
    await this.change(phase).press("Tab");
  }

  async expectPhase(
    phase: CyclePhaseName,
    { change, calories }: { change: string; calories: string },
  ): Promise<void> {
    await expect(this.change(phase)).toHaveValue(change);
    await expect(this.phase(phase)).toContainText(`${calories} kcal`);
  }

  async expectPhaseProblem(
    phase: CyclePhaseName,
    problem: string,
  ): Promise<void> {
    await expect(this.phase(phase).getByRole("alert")).toHaveText(problem);
  }

  async openCycleDetails(): Promise<void> {
    await this.cycleAction.click();
    await expect(this.cycleDetails).toBeVisible();
  }

  async typeCycleLength(days: string): Promise<void> {
    await this.cycleLength.fill(days);
  }

  async expectCycleLength(days: string): Promise<void> {
    await expect(this.cycleLength).toHaveValue(days);
  }

  async expectTodayIn(phase: CyclePhaseName): Promise<void> {
    await expect(this.cycleDetails.getByRole("status")).toHaveText(
      new RegExp(`^Day \\d+ · ${phase}$`),
    );
  }

  async submitCycleDetails(): Promise<void> {
    await this.cycleDetails
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
  }

  async expectCycleDetailsProblem(problem: string): Promise<void> {
    await expect(this.cycleDetails.getByText(problem)).toBeVisible();
    await expect(this.cycleLength).toBeFocused();
  }

  async closeCycleDetailsByKeyboard(): Promise<void> {
    await this.page.keyboard.press("Escape");
  }

  async expectCycleDetailsClosed(): Promise<void> {
    await expect(this.cycleDetails).toHaveCount(0);
    await expect(this.cycleAction).toBeFocused();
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
