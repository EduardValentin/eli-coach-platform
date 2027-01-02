import { expect } from "@playwright/test";

import { test } from "../support/fixtures";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
  setTallDesktopViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const WEEKS_IN_PLAN = 11;

const EXTRA = "Cocoa bite";
const MEALS = [
  "08:00 Breakfast 389 kcal Skyr bowl 5 min Banana 120 g",
  "12:30 Lunch 366 kcal Rice pilaf 20 min Apple 150 g",
];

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
  "the coach adds a luteal extra and publishes it, and the client reads it among her meals on a luteal date",
  { tag: "@critical" },
  async ({
    clientProgram,
    coachMealPlan,
    coachProgramPage,
    page,
    programBuilder,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    signIn,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedWithNutritionFor(client.clientId);
    await setTallDesktopViewport(page);
    await coachProgramPage.open(client.clientId);
    await coachProgramPage.startNewVersion();
    await coachMealPlan.openFromSections();

    // act
    await coachMealPlan.showWeek(/^Luteal/);

    // assert
    await coachMealPlan.expectNoWeekToEditOrCopy();

    // act
    await coachMealPlan.openExtras("Luteal");
    await coachMealPlan.addExtraNamed(EXTRA);
    await coachMealPlan.addFoodToExtra(EXTRA, "Banana");

    // assert
    await coachMealPlan.expectExtraLineOnEveryDay(`${EXTRA}, 21:00: + Banana`);
    await programBuilder.expectSaved();

    // act
    await programBuilder.openPublishDialog();
    await programBuilder.publishAsOffered();

    // assert
    await expect(page.getByText(/^Version 2 · published/)).toBeVisible();

    // act
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();
    await clientProgram.nutrition.choose("Nutrition");
    await clientProgram.chooseNextWeek(2, WEEKS_IN_PLAN);
    await clientProgram.chooseDay({ weekday: "sat", session: "Rest" });

    // assert
    await clientProgram.nutrition.expectMeals("Saturday", [
      ...MEALS,
      `21:00 ${EXTRA} 107 kcal Banana 120 g`,
    ]);
  },
);

test(
  "on a phone, a phase below the base week shows the difference and offers no extras",
  { tag: "@completeness" },
  async ({
    coachDailyTargets,
    coachMealPlan,
    coachProgramPage,
    page,
    programBuilder,
    programSeed,
    provisionSubmittedClient,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedWithNutritionFor(client.clientId);
    await setTallDesktopViewport(page);
    await coachProgramPage.open(client.clientId);
    await coachProgramPage.startNewVersion();
    await coachDailyTargets.openFromSections();
    await coachDailyTargets.changePhase("Menstrual", "-100");
    await programBuilder.expectSaved();
    await setPhoneViewport(page);
    await coachMealPlan.openFromPhoneSections();

    // act
    await coachMealPlan.showWeek(/^Menstrual/);

    // assert
    await coachMealPlan.expectLowerPhase(
      "Menstrual is 100 kcal below the base week, so it has no extras.",
    );
    await expectNoHorizontalScroll(page);
  },
);
