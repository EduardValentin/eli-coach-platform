import { expect, type Locator, type Page } from "@playwright/test";

import { tabTo } from "./keyboard";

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

  async openFromPhoneSections(): Promise<void> {
    await this.page.getByRole("button", { name: "Program sections" }).click();
    await this.openFromSections();
  }

  async showWeek(week: string | RegExp): Promise<void> {
    await this.page.getByRole("combobox", { name: "Week shown" }).click();
    await this.page.getByRole("option", { name: week }).click();
  }

  async expectNoWeekToEditOrCopy(): Promise<void> {
    await expect(this.page.getByRole("table").getByRole("button")).toHaveCount(
      0,
    );
    await expect(this.panelToggle).toHaveCount(0);
  }

  async openExtras(phase: string): Promise<void> {
    await this.page
      .getByRole("button", { name: `${phase} extras`, exact: true })
      .click();
  }

  /** Adds an extra, which arrives with its name selected for typing over. */
  async addExtraNamed(name: string): Promise<void> {
    await this.page.getByRole("button", { name: "Add extra" }).click();
    await expect(this.name("Extra snack")).toBeFocused();
    await this.page.keyboard.type(name);
    await this.page.keyboard.press("Enter");
  }

  async addFoodToExtra(extra: string, food: string): Promise<void> {
    await this.page
      .getByRole("button", {
        name: `Add recipe or food to ${extra}`,
        exact: true,
      })
      .click();
    await this.picker.tab("Foods").click();
    await this.picker.add(food).click();
    await this.page
      .getByRole("button", { name: "Add food", exact: true })
      .click();
  }

  async expectExtraLineOnEveryDay(line: string): Promise<void> {
    await expect(this.page.getByRole("table").getByRole("listitem")).toHaveText(
      Array<string>(7).fill(line),
    );
  }

  async expectLowerPhase(difference: string): Promise<void> {
    await expect(this.page.getByText(difference)).toBeVisible();
    await expect(
      this.page.getByRole("button", { name: /extras$/ }),
    ).toHaveCount(0);
    await expect(
      this.page.getByRole("table").getByRole("listitem"),
    ).toHaveCount(0);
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

  private cell(day: string, meal: string): Locator {
    return this.page.getByRole("button", {
      name: new RegExp(`^${day}, ${meal}[:,]`),
    });
  }

  private get picker() {
    return {
      tab: (name: "Recipes" | "Foods") =>
        this.page.getByRole("tab", { name, exact: true }),
      add: (item: string) =>
        this.page.getByRole("button", { name: `Add ${item}`, exact: true }),
    };
  }

  async openMeal(day: string, meal: string): Promise<void> {
    await this.cell(day, meal).click();
  }

  async addRecipe(recipe: string): Promise<void> {
    await this.picker.add(recipe).click();
  }

  async addFoodFromMeal(food: string, grams: number): Promise<void> {
    await this.page
      .getByRole("button", { name: "Add recipe or food", exact: true })
      .click();
    await this.addFoodToEmptyMeal(food, grams);
  }

  async addFoodToEmptyMeal(food: string, grams: number): Promise<void> {
    await this.picker.tab("Foods").click();
    await this.picker.add(food).click();
    await this.page
      .getByRole("textbox", { name: `Grams of ${food}`, exact: true })
      .fill(String(grams));
    await this.page
      .getByRole("button", { name: "Add food", exact: true })
      .click();
  }

  async expectMealHolds(
    meal: { day: string; name: string },
    holding: string,
  ): Promise<void> {
    await expect(this.cell(meal.day, meal.name)).toHaveAccessibleName(
      `${meal.day}, ${meal.name}: ${holding}`,
    );
  }

  async expectMealEmpty(day: string, meal: string): Promise<void> {
    await expect(this.cell(day, meal)).toHaveAccessibleName(
      `${day}, ${meal}, empty, add recipe or food`,
    );
  }

  async confirmMealRemoval(meal: string, consequence: string): Promise<void> {
    const question = this.page.getByRole("group", {
      name: `Remove ${meal}?`,
      exact: true,
    });

    await expect(question).toContainText(consequence);
    await question.getByRole("button", { name: "Remove meal" }).click();
    await expect(question).toHaveCount(0);
  }

  private servings(recipe: string): Locator {
    return this.page.getByRole("textbox", {
      name: `Servings of ${recipe}`,
      exact: true,
    });
  }

  private ingredientGrams(ingredient: string, recipe: string): Locator {
    return this.page.getByRole("textbox", {
      name: `Grams of ${ingredient} in ${recipe}`,
      exact: true,
    });
  }

  private ingredientLock(ingredient: string, recipe: string): Locator {
    return this.page.getByRole("button", {
      name: `Client can't swap ${ingredient} in ${recipe}`,
      exact: true,
    });
  }

  async setServings(recipe: string, servings: string): Promise<void> {
    await this.servings(recipe).fill(servings);
    await this.servings(recipe).press("Tab");
  }

  async setIngredientGrams(
    ingredient: { name: string; recipe: string },
    grams: number,
  ): Promise<void> {
    const field = this.ingredientGrams(ingredient.name, ingredient.recipe);

    await field.fill(String(grams));
    await field.press("Tab");
  }

  async lockIngredient(ingredient: string, recipe: string): Promise<void> {
    await this.ingredientLock(ingredient, recipe).click();
  }

  async expectServings(recipe: string, servings: string): Promise<void> {
    await expect(this.servings(recipe)).toHaveValue(servings);
  }

  async expectIngredient(
    ingredient: { name: string; recipe: string },
    holding: { grams: string; locked: boolean },
  ): Promise<void> {
    await expect(
      this.ingredientGrams(ingredient.name, ingredient.recipe),
    ).toHaveValue(holding.grams);
    await expect(
      this.ingredientLock(ingredient.name, ingredient.recipe),
    ).toHaveAttribute("aria-pressed", String(holding.locked));
  }

  async closeDrawerWithEscape(): Promise<void> {
    await this.page.keyboard.press("Escape");
  }

  async expectMealDrawerClosedWithFocusOn(
    day: string,
    meal: string,
  ): Promise<void> {
    await expect(this.page.getByRole("dialog")).toHaveCount(0);
    await expect(this.cell(day, meal)).toBeFocused();
  }

  private copyDayButton(day: string): Locator {
    return this.page.getByRole("button", { name: `Copy ${day}`, exact: true });
  }

  private target(day: string): Locator {
    return this.page.getByRole("checkbox", { name: day, exact: true });
  }

  private copyHeading(title: string): Locator {
    return this.page.getByRole("heading", { name: title, exact: true });
  }

  async startMealCopy(day: string, meal: string): Promise<void> {
    await this.openMeal(day, meal);
    await this.page.getByRole("button", { name: "Copy meal" }).click();
  }

  async startDayCopy(day: string): Promise<void> {
    await this.copyDayButton(day).click();
  }

  async startDayCopyByKeyboard(day: string): Promise<void> {
    await tabTo(this.page, this.copyDayButton(day));
    await this.page.keyboard.press("Enter");
  }

  async expectCopyPanel(title: string): Promise<void> {
    await expect(this.copyHeading(title)).toBeVisible();
    await expect(this.copyHeading(title).locator("..")).toBeFocused();
  }

  async expectTargetHolds(day: string, holding: string): Promise<void> {
    await expect(this.target(day)).toHaveAccessibleDescription(holding);
  }

  async chooseDay(day: string): Promise<void> {
    await this.target(day).click();
  }

  async chooseDayByKeyboard(day: string): Promise<void> {
    await tabTo(this.page, this.target(day));
    await this.page.keyboard.press("Space");
  }

  async expectReplacement(sentence: string): Promise<void> {
    await expect(
      this.page.getByRole("status").filter({ hasText: "replaced" }),
    ).toHaveText(sentence);
  }

  async copy(button: string): Promise<void> {
    await this.page.getByRole("button", { name: button, exact: true }).click();
  }

  async copyByKeyboard(button: string): Promise<void> {
    await tabTo(
      this.page,
      this.page.getByRole("button", { name: button, exact: true }),
    );
    await this.page.keyboard.press("Enter");
  }

  async expectFocusOnMeal(day: string, meal: string): Promise<void> {
    await expect(this.cell(day, meal)).toBeFocused();
  }

  async expectDayCopyClosedWithFocusOn(day: string): Promise<void> {
    await expect(this.page.getByRole("dialog")).toHaveCount(0);
    await expect(this.copyDayButton(day)).toBeFocused();
  }

  async expectNoDayCopy(day: string): Promise<void> {
    await expect(this.copyDayButton(day)).toHaveCount(0);
  }

  async expectNoMealCopy(): Promise<void> {
    await expect(
      this.page.getByRole("button", { name: "Copy meal" }),
    ).toHaveCount(0);
  }

  async setGrams(food: string, grams: number): Promise<void> {
    await this.page
      .getByRole("textbox", { name: `Grams of ${food}`, exact: true })
      .fill(String(grams));
  }

  async expectGrams(food: string, grams: number): Promise<void> {
    await expect(
      this.page.getByRole("textbox", { name: `Grams of ${food}`, exact: true }),
    ).toHaveValue(String(grams));
  }

  private get alternativesList(): Locator {
    return this.page.getByRole("list", { name: /^Alternatives to / });
  }

  private addAlternativeButton(recipe: string): Locator {
    return this.page.getByRole("button", {
      name: `Add ${recipe} as an alternative`,
      exact: true,
    });
  }

  async suggestAlternatives(original: string): Promise<void> {
    await this.page
      .getByRole("button", { name: `Suggest alternatives to ${original}` })
      .click();
  }

  async browseAlternatives(original: string): Promise<void> {
    await this.page
      .getByRole("button", { name: `Add an alternative to ${original}` })
      .click();
  }

  async addAlternative(recipe: string): Promise<void> {
    await this.addAlternativeButton(recipe).click();
  }

  async finishAlternatives(): Promise<void> {
    await this.page.getByRole("button", { name: "Done", exact: true }).click();
  }

  async removeAlternative(recipe: string): Promise<void> {
    await this.page
      .getByRole("button", { name: `Remove ${recipe} from alternatives` })
      .click();
  }

  async expectBlockedAlternative(
    recipe: string,
    reason: string,
  ): Promise<void> {
    await expect(
      this.page.getByRole("listitem").filter({ hasText: recipe }),
    ).toContainText(reason);
    await expect(this.addAlternativeButton(recipe)).toHaveCount(0);
  }

  async expectNoSuggestion(recipe: string): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: "Suggested for lunch" }),
    ).toBeVisible();
    await expect(
      this.page.getByRole("heading", { name: recipe, exact: true }),
    ).toHaveCount(0);
  }

  async expectAlternatives(rows: readonly RegExp[]): Promise<void> {
    await expect(this.alternativesList.getByRole("listitem")).toHaveText([
      ...rows,
    ]);
  }

  async expectNoAlternatives(): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: "Alternatives", exact: true }),
    ).toBeVisible();
    await expect(this.alternativesList).toHaveCount(0);
  }
}
