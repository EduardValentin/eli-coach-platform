import { expect } from "@playwright/test";

import { test } from "../support/fixtures";
import { tabTo } from "../support/keyboard";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const WEEKS_IN_PLAN = 11;

test.beforeEach(
  async ({ exerciseRequests, page, provisionCoach, signInAsCoach }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
  },
);

test(
  "the client swaps today's breakfast by keyboard on a phone and undoes it",
  { tag: "@critical" },
  async ({
    clientProgram,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    signIn,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedWithNutritionFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await setPhoneViewport(page);
    await clientProgram.open();
    await clientProgram.nutrition.choose("Nutrition");
    const main = page.getByRole("main");
    const swap = main.getByRole("button", { name: "Swap Skyr bowl" });
    const undo = main.getByRole("button", {
      name: "Undo swap to Boiled eggs",
    });
    const chooser = page.getByRole("dialog", { name: "Swap Skyr bowl" });

    // act
    await tabTo(page, swap);
    await page.keyboard.press("Enter");

    // assert
    await expect(
      chooser.getByRole("radio", { name: /^Boiled eggs 186 kcal · 10 min/ }),
    ).toBeChecked();
    await expect(
      chooser.getByText("Your coach can see your swaps."),
    ).toBeVisible();

    // act
    await tabTo(page, chooser.getByRole("button", { name: "Use Boiled eggs" }));
    await page.keyboard.press("Enter");

    // assert
    await expect(chooser).toHaveCount(0);
    await expect(undo).toBeFocused();
    await expect(main.getByText("10 min · Swapped")).toBeVisible();
    await expect(main.getByText("293 kcal", { exact: true })).toBeVisible();
    await expect(
      main.getByRole("status").filter({ hasText: "Swapped to Boiled eggs" }),
    ).toHaveCount(1);
    await expectNoHorizontalScroll(page);

    // act
    await page.keyboard.press("Enter");

    // assert
    await expect(swap).toBeFocused();
    await expect(main.getByText("389 kcal", { exact: true })).toBeVisible();
  },
);

test(
  "a swap holds for its date only, and its recipe page opens",
  { tag: "@completeness" },
  async ({
    clientProgram,
    clientRecipe,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    signIn,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedWithNutritionFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();
    await clientProgram.nutrition.choose("Nutrition");
    const main = page.getByRole("main");
    const swap = main.getByRole("button", { name: "Swap Skyr bowl" });
    await swap.click();
    await page.getByRole("button", { name: "Use Boiled eggs" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // act
    await main.getByRole("link", { name: /^Boiled eggs/ }).click();

    // assert
    await clientRecipe.expectOpen("Boiled eggs");

    // act
    await clientRecipe.goBackByLink();
    await clientProgram.chooseNextWeek(2, WEEKS_IN_PLAN);

    // assert
    await expect(swap).toBeVisible();
    await expect(main.getByText("Swapped")).toHaveCount(0);
  },
);
