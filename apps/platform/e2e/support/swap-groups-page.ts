import { expect, type Locator, type Page } from "@playwright/test";

import { tabTo } from "./keyboard";
import { HYDRATION_RETRY_TIMEOUT_MS } from "./locator-text";

export type ListedSwapGroup = {
  name: string;
  foodCount: string;
};

export class SwapGroupsPage {
  constructor(private readonly page: Page) {}

  private get opener(): Locator {
    return this.page.getByRole("button", { name: "Swap groups", exact: true });
  }

  private dialog(title: string): Locator {
    return this.page.getByRole("dialog", { name: title, exact: true });
  }

  private title(name: string): Locator {
    return this.page.getByRole("heading", { name, exact: true });
  }

  private get newSwapGroupButton(): Locator {
    return this.page.getByRole("button", { name: "New swap group" });
  }

  private get nameField(): Locator {
    return this.page.getByRole("textbox", { name: "Group name" });
  }

  private get saveButton(): Locator {
    return this.page.getByRole("button", { name: "Save group" });
  }

  private food(name: string): Locator {
    return this.page.getByRole("checkbox", { name, exact: true });
  }

  private actionsOf(name: string): Locator {
    return this.page.getByRole("button", {
      name: `Actions for ${name}`,
      exact: true,
    });
  }

  private confirmationOf(name: string): Locator {
    return this.page.getByRole("group", {
      name: `Delete “${name}”?`,
      exact: true,
    });
  }

  private async chooseFrom(name: string, action: string): Promise<void> {
    await this.actionsOf(name).click();
    await this.page.getByRole("menuitem", { name: action }).click();
  }

  async open(): Promise<void> {
    await expect(async () => {
      await this.opener.click();
      await expect(this.dialog("Swap groups")).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async openWithKeyboard(): Promise<void> {
    await expect(async () => {
      await this.title("Nutrition").click({ position: { x: 1, y: 1 } });
      await tabTo(this.page, this.opener);
      await this.page.keyboard.press("Enter");
      await expect(this.dialog("Swap groups")).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
    await expect(this.title("Swap groups")).toBeFocused();
  }

  async expectNoGroups(): Promise<void> {
    await expect(
      this.page.getByText("No swap groups yet", { exact: true }),
    ).toBeVisible();
  }

  async startNewGroup(): Promise<void> {
    await this.newSwapGroupButton.click();
    await expect(this.nameField).toBeFocused();
  }

  async editGroup(name: string): Promise<void> {
    await this.chooseFrom(name, "Edit");
    await expect(this.title("Edit swap group")).toBeFocused();
  }

  async enterName(name: string): Promise<void> {
    await this.nameField.fill(name);
  }

  async toggleFoods(names: readonly string[]): Promise<void> {
    for (const name of names) await this.food(name).click();
  }

  async expectMoveNotice(food: string, fromGroup: string): Promise<void> {
    await expect(this.food(food)).toBeChecked();
    await expect(this.food(food)).toHaveAccessibleDescription(
      new RegExp(`Moves here from “${fromGroup}” when you save$`),
    );
    await expect(
      this.page.getByText(`Moves here from “${fromGroup}” when you save`, {
        exact: true,
      }),
    ).toBeVisible();
  }

  async save(): Promise<void> {
    await this.saveButton.click();
  }

  async createWithKeyboard(
    name: string,
    foods: readonly string[],
  ): Promise<void> {
    await tabTo(this.page, this.newSwapGroupButton);
    await this.page.keyboard.press("Enter");
    await expect(this.nameField).toBeFocused();
    await this.page.keyboard.type(name);
    for (const food of foods) {
      await tabTo(this.page, this.food(food));
      await this.page.keyboard.press("Space");
      await expect(this.food(food)).toBeChecked();
    }
    await tabTo(this.page, this.saveButton);
    await this.page.keyboard.press("Enter");
  }

  async expectNameRefused(
    problem: string,
    entries: { name: string; foods: readonly string[] },
  ): Promise<void> {
    await expect(this.page.getByText(problem, { exact: true })).toBeVisible();
    await expect(this.nameField).toHaveAttribute("aria-invalid", "true");
    await expect(this.nameField).toHaveAccessibleDescription(
      new RegExp(`${problem}$`),
    );
    await expect(this.nameField).toBeFocused();
    await expect(this.nameField).toHaveValue(entries.name);
    for (const food of entries.foods) {
      await expect(this.food(food)).toBeChecked();
    }
  }

  async cancel(): Promise<void> {
    await this.page.getByRole("button", { name: "Cancel" }).click();
  }

  async expectListed(groups: readonly ListedSwapGroup[]): Promise<void> {
    await expect(this.dialog("Swap groups").getByRole("listitem")).toHaveText(
      groups.map(({ name, foodCount }) => `${name}${foodCount}`),
    );
  }

  async expectActionsFocused(name: string): Promise<void> {
    await expect(this.actionsOf(name)).toBeFocused();
  }

  async deleteGroup(name: string): Promise<void> {
    await this.chooseFrom(name, "Delete");
    const confirmation = this.confirmationOf(name);

    await expect(confirmation).toHaveAccessibleDescription(
      "Its foods stay in your library.",
    );
    await expect(
      confirmation.getByRole("button", { name: "Cancel" }),
    ).toBeFocused();
    await confirmation.getByRole("button", { name: "Delete group" }).click();
    await expect(confirmation).toBeHidden();
  }

  async close(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.dialog("Swap groups")).toBeHidden();
    await expect(this.opener).toBeFocused();
  }
}
