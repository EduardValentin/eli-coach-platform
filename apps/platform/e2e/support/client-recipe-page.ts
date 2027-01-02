import { expect, type Locator, type Page } from "@playwright/test";

import { CLIENT_RECIPES_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

import { tabTo } from "./keyboard";
import { expectMacroTiles, type MacroValues } from "./macro-tiles";

type IngredientRow = { name: string; method: string; grams: string };

export class ClientRecipePage {
  constructor(private readonly page: Page) {}

  private get main(): Locator {
    return this.page.getByRole("main");
  }

  private title(recipe: string): Locator {
    return this.main.getByRole("heading", { name: recipe, exact: true });
  }

  private card(name: "Ingredients" | "Method"): Locator {
    return this.page.getByRole("region", { name, exact: true });
  }

  private get backLink(): Locator {
    return this.main.getByRole("link", { name: "Program", exact: true });
  }

  private mealRow(recipe: string): Locator {
    return this.main.getByRole("link", {
      name: new RegExp(`^${recipe}\\s+\\d+ min$`),
    });
  }

  async openFromMeal(recipe: string): Promise<void> {
    await this.mealRow(recipe).click();
    await this.expectOpen(recipe);
  }

  async openFromMealByKeyboard(recipe: string): Promise<void> {
    await tabTo(this.page, this.mealRow(recipe));
    await this.page.keyboard.press("Enter");
    await this.expectOpen(recipe);
    await expect(this.title(recipe)).toBeFocused();
  }

  async openAt(address: string): Promise<void> {
    await this.page.goto(`${CLIENT_RECIPES_PATH}/${address}`);
  }

  async expectOpen(recipe: string): Promise<void> {
    await expect(this.page).toHaveURL((url) =>
      url.pathname.startsWith(`${CLIENT_RECIPES_PATH}/`),
    );
    await expect(this.title(recipe)).toBeVisible();
    await expect(this.page).toHaveTitle(`${recipe} | Evoa`);
  }

  async expectVersion(version: number): Promise<void> {
    await expect(this.page).toHaveURL(
      (url) => url.searchParams.get("version") === String(version),
    );
  }

  async expectPlacement(place: string, amount: string): Promise<void> {
    await expect(this.main.getByText(place, { exact: true })).toBeVisible();
    await expect(this.main.getByText(amount, { exact: true })).toBeVisible();
  }

  async expectMacros(macros: MacroValues): Promise<void> {
    await expectMacroTiles(this.main, macros);
  }

  async expectIngredients(rows: readonly IngredientRow[]): Promise<void> {
    await expect(this.card("Ingredients").getByRole("listitem")).toHaveText(
      rows.map(({ name, method, grams }) => `${name} ${method} ${grams}`),
      { useInnerText: true },
    );
  }

  async expectOneStep(step: string): Promise<void> {
    await expect(this.card("Method").getByRole("paragraph")).toHaveText(step);
    await expect(this.card("Method").getByRole("list")).toHaveCount(0);
  }

  async goBackByLink(): Promise<void> {
    await this.backLink.click();
  }

  async expectNotFound(): Promise<void> {
    await expect(
      this.main.getByText("We couldn't find this recipe", { exact: true }),
    ).toBeVisible();
    await expect(
      this.main.getByRole("link", { name: "Go to your program" }),
    ).toBeVisible();
  }
}
