import { expect, type Locator, type Page } from "@playwright/test";

function shownDay(page: Page): Locator {
  return page.getByRole("tabpanel");
}

function setRow(page: Page, set: number): Locator {
  return shownDay(page)
    .getByRole("row")
    .filter({
      has: page.getByRole("rowheader", { name: `Set ${set}`, exact: true }),
    });
}

export async function expectShownSetWeight(
  page: Page,
  set: number,
  weight: string,
): Promise<void> {
  await expect(setRow(page, set)).toContainText(weight);
}

export async function expectNoShownSetWeight(
  page: Page,
  weight: string,
): Promise<void> {
  await expect(setRow(page, 1).first()).toBeVisible();
  await expect(
    shownDay(page).getByRole("cell", { name: weight, exact: true }),
  ).toHaveCount(0);
}
