import { expect, type Locator, type Page } from "@playwright/test";

const LANDING_PATH = "/?ff.WAITLIST_MODE=true";
const SPOTS_LEFT = /(\d+) spots? left/;

export class WaitlistLandingPage {
  constructor(private readonly page: Page) {}

  private get main(): Locator {
    return this.page.getByRole("main");
  }

  async open(): Promise<void> {
    await this.page.goto(LANDING_PATH);
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  async join(email: string): Promise<void> {
    await this.main.getByPlaceholder("Enter your email").fill(email);
    await this.main.getByRole("button", { name: "Join the list" }).click();
  }

  async expectOneMoreStep(): Promise<void> {
    await expect(this.main.getByText("One more step.")).toBeVisible();
  }

  async spotsLeft(): Promise<number> {
    const counter = this.main
      .getByRole("status")
      .filter({ hasText: SPOTS_LEFT });

    await expect(counter).toBeVisible();
    const [, spots] =
      SPOTS_LEFT.exec((await counter.textContent()) ?? "") ?? [];

    return Number(spots);
  }
}
