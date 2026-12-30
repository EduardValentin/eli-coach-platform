import { expect, type Locator, type Page } from "@playwright/test";

export type CyclePhaseName =
  "Menstrual" | "Follicular" | "Ovulatory" | "Luteal";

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
    await this.page
      .getByRole("button", { name: "Daily targets", exact: true })
      .click();
    await expect(
      this.page.getByRole("heading", { name: "Daily targets", exact: true }),
    ).toBeVisible();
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
}
