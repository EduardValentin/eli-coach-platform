import { expect, type Page } from "@playwright/test";

import { test } from "../support/fixtures";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 240_000;

const YOGURT = "Yogurt";
const CONTAINS_MILK = "Monday breakfast contains milk (Yogurt).";
const EMPTY_MEALS = "27 meals are empty.";
const OWN_WORDS = /own words need a check by hand: kiwi\.$/;

const reviewButton = (page: Page) =>
  page.getByRole("button", { name: /worth a look$/ });

const warning = (page: Page, sentence: string) =>
  page.getByRole("dialog").getByRole("button", { name: sentence });

test.beforeEach(
  async ({
    coachMealPlan,
    exerciseRequests,
    foodRequests,
    page,
    programBuilder,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await setTallDesktopViewport(page);
    await provisionCoach();
    const client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    await foodRequests.createAccepted({
      name: YOGURT,
      category: "protein",
      icon: "dairy",
      kcal: 60,
      protein: 4,
      carb: 5,
      fat: 3,
      defaultPortionGrams: 150,
      tagIds: [],
      allergens: ["milk"],
    });
    await programSeed.readyDraftFor(client.clientId);
    await programBuilder.open(client.clientId);
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Breakfast");
    await coachMealPlan.addFoodToEmptyMeal(YOGURT, 150);
    await programBuilder.expectSaved();
  },
);

test(
  "the coach follows a nutrition warning to its food and publishes anyway",
  { tag: "@critical" },
  async ({ coachProgramPage, page, programBuilder }) => {
    // act
    await reviewButton(page).click();
    await warning(page, CONTAINS_MILK).click();

    // assert
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: YOGURT, exact: true }),
    ).toBeFocused();

    // act
    await programBuilder.openPublishDialog();
    await programBuilder.publish("Publish anyway");

    // assert
    await coachProgramPage.expectPublishedToast(1);
  },
);

test(
  "empty meals and the client's own words open their places by keyboard",
  { tag: "@completeness" },
  async ({ page }) => {
    // act
    await reviewButton(page).click();
    await warning(page, EMPTY_MEALS).press("Enter");

    // assert
    await expect(page.locator(":focus")).toHaveText("Monday · Lunch");

    // act
    await reviewButton(page).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: OWN_WORDS })
      .press("Enter");

    // assert
    await expect(page).toHaveURL(/profile#food-allergens$/);
    await expect(
      page.getByRole("group", { name: "Food allergens", exact: true }),
    ).toBeFocused();
  },
);
