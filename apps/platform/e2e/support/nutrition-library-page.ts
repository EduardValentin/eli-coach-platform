import { expect, type Locator, type Page } from "@playwright/test";

import { expectAccessRefused } from "./control-states";
import { tabTo } from "./keyboard";
import { HYDRATION_RETRY_TIMEOUT_MS } from "./locator-text";
import { expectMacroTiles, type MacroValues } from "./macro-tiles";

const FEATURE_FLAG_COOKIE = "__eli_feature_flags";

export type ListedFood = {
  name: string;
  category: string;
  kcal: string;
  protein: string;
  carb: string;
  fat: string;
  allergens: string;
  swapGroup?: string;
  tags: readonly string[];
};

export type RecipeCard = {
  name: string;
  minutes: string;
  macros: MacroValues;
  tags: readonly string[];
};

export type NutritionTab = "Foods" | "Recipes";

const LIBRARY_PATH = "/coach/nutrition";

const TAB_ADDRESSES: Readonly<Record<NutritionTab, RegExp>> = {
  Foods: /\/coach\/nutrition(\?.*)?$/,
  Recipes: /\/coach\/nutrition\?tab=recipes$/,
};

const TAB_ACTIONS: Readonly<Record<NutritionTab, string>> = {
  Foods: "New food",
  Recipes: "New recipe",
};

export class NutritionLibraryPage {
  constructor(private readonly page: Page) {}

  private get navigation() {
    return this.page.getByRole("navigation", {
      name: "Coach portal navigation",
    });
  }

  private get phoneMenu() {
    return this.page.getByRole("dialog", {
      name: "Coach portal mobile navigation",
    });
  }

  private get nutritionLink(): Locator {
    return this.navigation.getByRole("link", { name: "Nutrition" });
  }

  private get heading(): Locator {
    return this.page.getByRole("heading", { name: "Nutrition", exact: true });
  }

  private get newFoodLink(): Locator {
    return this.page.getByRole("link", { name: "New food" });
  }

  private get newRecipeLink(): Locator {
    return this.page.getByRole("link", { name: "New recipe" });
  }

  private get rows(): Locator {
    return this.page.getByRole("table").getByRole("row");
  }

  private get foodNames(): Locator {
    return this.rows.locator("td:first-child p:first-child");
  }

  private async expectNutritionRightAfterTrainingIn(
    menu: Locator,
  ): Promise<void> {
    const links = menu.getByRole("link");

    await expect(links.nth(1)).toHaveAccessibleName("Training");
    await expect(links.nth(2)).toHaveAccessibleName("Nutrition");
  }

  private rowOf(name: string): Locator {
    return this.rows.filter({
      has: this.page.getByText(name, { exact: true }),
    });
  }

  private actionsTriggerOf(name: string): Locator {
    return this.page.getByRole("button", { name: `Actions for ${name}` });
  }

  private tabOf(tab: NutritionTab): Locator {
    return this.page.getByRole("tab", { name: tab, exact: true });
  }

  private recipeCardOf(name: string): Locator {
    return this.page.getByRole("article", { name, exact: true });
  }

  private get recipeNames(): Locator {
    return this.page.getByRole("article").getByRole("heading");
  }

  private async chooseEditFrom(actionsTrigger: Locator): Promise<void> {
    const edit = this.page.getByRole("menuitem", { name: "Edit" });

    await expect(async () => {
      await actionsTrigger.click();
      await expect(edit).toBeVisible({ timeout: HYDRATION_RETRY_TIMEOUT_MS });
    }).toPass();
    await edit.click();
  }

  async open(): Promise<void> {
    await this.page.goto(LIBRARY_PATH);
  }

  async openWithTabParam(value: string): Promise<void> {
    await this.page.goto(`${LIBRARY_PATH}?tab=${value}`);
  }

  async openRecipes(): Promise<void> {
    await expect(async () => {
      await this.tabOf("Recipes").click();
      await expect(this.tabOf("Recipes")).toHaveAttribute(
        "aria-selected",
        "true",
        { timeout: HYDRATION_RETRY_TIMEOUT_MS },
      );
    }).toPass();
  }

  async expectTab(tab: NutritionTab): Promise<void> {
    await expect(this.page).toHaveURL(TAB_ADDRESSES[tab]);
    await expect(this.heading).toBeVisible();
    await expect(this.tabOf(tab)).toHaveAttribute("aria-selected", "true");
    await expect(
      this.page.getByRole("link", { name: TAB_ACTIONS[tab], exact: true }),
    ).toBeVisible();
  }

  async openRecipesWithKeyboard(): Promise<void> {
    await this.heading.click({ position: { x: 1, y: 1 } });
    await tabTo(this.page, this.tabOf("Foods"));
    await this.page.keyboard.press("ArrowRight");
    await expect(this.tabOf("Recipes")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  }

  async expectTabFocused(tab: NutritionTab): Promise<void> {
    await expect(this.tabOf(tab)).toBeFocused();
  }

  async startNewRecipe(): Promise<void> {
    await this.newRecipeLink.click();
  }

  async startNewRecipeWithKeyboard(): Promise<void> {
    await tabTo(this.page, this.newRecipeLink);
    await this.page.keyboard.press("Enter");
  }

  async expectRecipesEmpty(): Promise<void> {
    await expect(
      this.page.getByText("No recipes yet", { exact: true }),
    ).toBeVisible();
    await expect(
      this.page.getByText("Recipes you build appear here.", { exact: true }),
    ).toBeVisible();
    await expect(this.page.getByRole("article")).toHaveCount(0);
  }

  async expectRecipeCard(card: RecipeCard): Promise<void> {
    const listed = this.recipeCardOf(card.name);

    await expect(
      listed.getByRole("heading", { name: card.name, exact: true }),
    ).toBeVisible();
    await expect(listed.getByRole("img", { name: card.name })).toBeVisible();
    await expect(
      listed.getByText(`${card.minutes} min`, { exact: true }),
    ).toBeVisible();
    await expect(listed.getByText("Per recipe", { exact: true })).toBeVisible();
    await expectMacroTiles(listed, card.macros);
    await expect(listed.getByRole("listitem")).toHaveText([...card.tags]);
  }

  async expectRecipePhoto(name: string): Promise<void> {
    const photo = this.recipeCardOf(name).getByRole("img", { name });

    await expect(photo).toBeVisible();
    await expect
      .poll(() =>
        photo.evaluate(
          (element) =>
            element instanceof HTMLImageElement &&
            element.complete &&
            element.naturalWidth > 0,
        ),
      )
      .toBe(true);
  }

  async expectRecipeIcon(name: string): Promise<void> {
    const visual = this.recipeCardOf(name).getByRole("img", { name });

    await expect(visual).toBeVisible();
    await expect(visual).not.toHaveJSProperty("tagName", "IMG");
  }

  async blockRecipePhotos(): Promise<void> {
    await this.page.route(/\/api\/recipes\/[^/]+\/photo\/[^/]+$/, (route) =>
      route.abort("failed"),
    );
  }

  async forgetFeatureFlagOverrides(): Promise<void> {
    await this.page.context().clearCookies({ name: FEATURE_FLAG_COOKIE });
  }

  async recipePhotoPath(name: string): Promise<string> {
    await this.expectRecipePhoto(name);
    const source = await this.recipeCardOf(name)
      .getByRole("img", { name })
      .getAttribute("src");

    if (!source) throw new Error(`${name}'s card shows no photo.`);

    return new URL(source, this.page.url()).pathname;
  }

  async expectRecipesPerRow(count: number): Promise<void> {
    await expect
      .poll(() =>
        this.page.getByRole("article").evaluateAll((cards) => {
          const tops = cards.map((card) =>
            Math.round(card.getBoundingClientRect().top),
          );

          return tops.filter((top) => top === tops[0]).length;
        }),
      )
      .toBe(count);
  }

  async expectRecipeNames(names: readonly string[]): Promise<void> {
    await expect(this.recipeNames).toHaveText([...names]);
  }

  async editRecipe(name: string): Promise<void> {
    await this.chooseEditFrom(
      this.recipeCardOf(name).getByRole("button", {
        name: `Actions for ${name}`,
      }),
    );
  }

  async openFromNavigation(): Promise<void> {
    await this.nutritionLink.click();
    await this.expectOpen();
  }

  async expectOpen(): Promise<void> {
    await expect(this.page).toHaveURL(LIBRARY_PATH);
    await expect(this.heading).toBeVisible();
  }

  async expectNutritionRightAfterTraining(): Promise<void> {
    await this.expectNutritionRightAfterTrainingIn(this.navigation);
    await expect(this.nutritionLink).toHaveAttribute("aria-current", "page");
  }

  async openPhoneMenu(): Promise<void> {
    await expect(async () => {
      await this.page
        .getByRole("banner", { name: "Coach portal top bar" })
        .getByRole("button", { name: "Open menu" })
        .click();
      await expect(this.phoneMenu).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async expectPhoneMenuNutritionRightAfterTraining(): Promise<void> {
    await this.expectNutritionRightAfterTrainingIn(this.phoneMenu);
  }

  async openFromPhoneMenu(): Promise<void> {
    await this.phoneMenu.getByRole("link", { name: "Nutrition" }).click();
    await this.expectOpen();
    await expect(this.phoneMenu).toBeHidden();
  }

  async startNewFood(): Promise<void> {
    await this.newFoodLink.click();
  }

  async startNewFoodWithKeyboard(): Promise<void> {
    await this.heading.click({ position: { x: 1, y: 1 } });
    await tabTo(this.page, this.newFoodLink);
    await this.page.keyboard.press("Enter");
  }

  async expectEmpty(): Promise<void> {
    await expect(
      this.page.getByText("No foods yet", { exact: true }),
    ).toBeVisible();
    await expect(
      this.page.getByText("Foods you add appear here.", { exact: true }),
    ).toBeVisible();
    await expect(
      this.page.getByRole("button", { name: /^Actions for / }),
    ).toHaveCount(0);
  }

  async expectListedInOrder(names: readonly string[]): Promise<void> {
    const listed = await this.foodNames.allInnerTexts();

    expect(listed.filter((name) => names.includes(name))).toEqual(names);
  }

  async expectRefused(): Promise<void> {
    await expectAccessRefused(this.page);
  }

  async expectConfirmation(message: string): Promise<void> {
    await expect(this.page.getByText(message, { exact: true })).toBeVisible();
  }

  async expectListed(food: ListedFood): Promise<void> {
    await expect(this.rowOf(food.name).getByRole("cell")).toHaveText([
      `${food.name}${food.category}`,
      food.kcal,
      `${food.protein}g`,
      `${food.carb}g`,
      `${food.fat}g`,
      food.allergens,
      food.swapGroup ?? "—",
      food.tags.join(""),
      "",
    ]);
  }

  async expectNotListed(name: string): Promise<void> {
    await expect(this.rowOf(name)).toHaveCount(0);
  }

  async edit(name: string): Promise<void> {
    await this.chooseEditFrom(this.actionsTriggerOf(name));
  }

  async chooseOption(filter: string, option: string): Promise<void> {
    const trigger = this.page.getByRole("button", {
      name: new RegExp(`^${filter}`),
    });
    const choice = this.page.getByRole("checkbox", {
      name: new RegExp(`^${option}`),
    });

    await expect(async () => {
      await trigger.click();
      await expect(choice).toBeVisible({ timeout: HYDRATION_RETRY_TIMEOUT_MS });
    }).toPass();
    await choice.click();
    await expect(choice).toBeChecked();
    await this.page.keyboard.press("Escape");
  }

  async chooseCalories(band: string): Promise<void> {
    await this.page.getByRole("combobox", { name: "Calories" }).click();
    await this.page
      .getByRole("option", { name: new RegExp(`^${band}`) })
      .click();
  }

  async search(tab: NutritionTab, typed: string): Promise<void> {
    await this.page
      .getByRole("searchbox", { name: `Search ${tab.toLowerCase()}` })
      .fill(typed);
  }

  async sortFoodsBy(head: string): Promise<void> {
    await this.page
      .getByRole("table")
      .getByRole("button", { name: head, exact: true })
      .click();
  }

  async expectFoodNames(names: readonly string[]): Promise<void> {
    await expect(this.foodNames).toHaveText([...names]);
  }

  async openPage(number: number): Promise<void> {
    await this.page.getByRole("link", { name: `Go to page ${number}` }).click();
  }

  async expectShowing(range: string): Promise<void> {
    await expect(
      this.page.getByText(`Showing ${range}`, { exact: true }),
    ).toBeVisible();
  }

  async expectNoPager(): Promise<void> {
    await expect(this.page.getByText(/^Showing /)).toBeHidden();
  }

  async expectNoMatches(tab: NutritionTab): Promise<void> {
    await expect(
      this.page.getByText(`No ${tab.toLowerCase()} match`, { exact: true }),
    ).toBeVisible();
  }

  async clearFilters(): Promise<void> {
    await this.page.getByRole("button", { name: "Clear filters" }).click();
  }

  async expectSearch(tab: NutritionTab, typed: string): Promise<void> {
    await expect(
      this.page.getByRole("searchbox", {
        name: `Search ${tab.toLowerCase()}`,
      }),
    ).toHaveValue(typed);
  }

  async chooseTab(tab: NutritionTab): Promise<void> {
    await this.tabOf(tab).click();
    await expect(this.tabOf(tab)).toHaveAttribute("aria-selected", "true");
  }
}
