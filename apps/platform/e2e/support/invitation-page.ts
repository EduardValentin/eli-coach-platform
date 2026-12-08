import type { Page } from "@playwright/test";

import { untilClerkButtonsRespond } from "./clerk-buttons";

export class InvitationPage {
  constructor(private readonly page: Page) {}

  private get signOutButton() {
    return this.page.getByRole("button", { name: "Sign out" });
  }

  async signOut(): Promise<void> {
    await untilClerkButtonsRespond(this.page);
    await this.signOutButton.click();
  }
}
