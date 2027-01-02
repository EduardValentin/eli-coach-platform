import type pg from "pg";

import { CoachNutritionNotices } from "../support/coach-nutrition-notices";
import { test } from "../support/fixtures";
import { insertMeasurementEntries } from "../support/measured-clients";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
  setTallDesktopViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 180_000;
const NEW_WEIGHT_KG = 61;
const MONDAY_LUNCH = { day: "Monday", name: "Lunch" };

let clientId: string;

async function weighIn(pool: pg.Pool, recordedAt: Date): Promise<void> {
  await insertMeasurementEntries(pool, clientId, [
    { recordedAt, values: { weightKg: NEW_WEIGHT_KG, waistCm: 74 } },
  ]);
}

test.beforeEach(
  async ({
    coachClient,
    coachDailyTargets,
    coachMealPlan,
    foodRequests,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await setTallDesktopViewport(page);
    await provisionCoach();
    const client = await provisionClientInState("approved");
    clientId = client.clientId;
    await page.goto("/store");
    await signInAsCoach();
    await foodRequests.createAccepted({
      name: "Rice",
      category: "carb",
      icon: "apple",
      kcal: 360,
      protein: 7,
      carb: 79,
      fat: 0.6,
      defaultPortionGrams: 100,
      tagIds: [],
      allergens: [],
    });
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await coachDailyTargets.openFromSections();
    await new CoachNutritionNotices(page).setAdjustment("10");
    await programBuilder.expectSaved();
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal(MONDAY_LUNCH.day, MONDAY_LUNCH.name);
    await coachMealPlan.addFoodToEmptyMeal("Rice", 200);
    await programBuilder.expectSaved();
  },
);

test(
  "the coach takes the targets of a newer weight, refits the week and undoes it",
  { tag: "@critical" },
  async ({
    coachDailyTargets,
    coachMealPlan,
    databasePool,
    page,
    programBuilder,
    wallClock,
  }) => {
    // arrange
    const notices = new CoachNutritionNotices(page);
    await weighIn(databasePool, wallClock.read());
    await page.reload();
    await coachDailyTargets.openFromSections();
    await notices.expectNewWeight("66.1 to 61 kg");

    // act
    await notices.openSuggestedTargets();

    // assert
    await notices.expectBothTargets();

    // act
    await notices.useSuggestedTargets();

    // assert
    await notices.expectNoNewWeight();
    await programBuilder.expectSaved();

    // act
    await notices.openRefitTheWeek();

    // assert
    await notices.expectEveryDayPreviewed();

    // act
    await notices.refitAllDays();
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal(MONDAY_LUNCH.day, MONDAY_LUNCH.name);

    // assert
    // 200 g scaled from 1,481 to 1,426 daily calories.
    await coachMealPlan.expectGrams("Rice", 193);

    // act
    await notices.undoRefit();

    // assert
    await coachMealPlan.expectGrams("Rice", 200);
    await notices.expectRefitOffered();
  },
);

test(
  "a dismissed weight stays dismissed across a reload until the client weighs in again",
  { tag: "@completeness" },
  async ({
    coachDailyTargets,
    databasePool,
    page,
    programBuilder,
    wallClock,
  }) => {
    // arrange
    const notices = new CoachNutritionNotices(page);
    await weighIn(databasePool, wallClock.read());
    await page.reload();
    await coachDailyTargets.openFromSections();
    await notices.openSuggestedTargets();

    // act
    await notices.closeDialogWithEscape();

    // assert
    await notices.expectFocusOnSuggestionControl();

    // act
    await notices.dismissSuggestion();
    await programBuilder.expectSaved();
    await page.reload();
    await coachDailyTargets.openFromSections();

    // assert
    await notices.expectNoNewWeight();

    // act
    await weighIn(databasePool, wallClock.read());
    await page.reload();
    await coachDailyTargets.openFromSections();

    // assert
    await notices.expectNewWeight("66.1 to 61 kg");
  },
);

test(
  "on a phone, the coach refits the week and loses Undo by changing a portion",
  { tag: "@completeness" },
  async ({
    coachDailyTargets,
    coachMealPlan,
    databasePool,
    page,
    programBuilder,
    wallClock,
  }) => {
    // arrange
    const notices = new CoachNutritionNotices(page);
    await weighIn(databasePool, wallClock.read());
    await page.reload();
    await coachMealPlan.openFromSections();
    await setPhoneViewport(page);
    await page.getByRole("button", { name: "Program sections" }).click();
    await coachDailyTargets.openFromSections();

    // act
    await notices.openSuggestedTargets();
    await notices.useSuggestedTargets();
    await notices.openRefitTheWeek();
    await notices.refitAllDays();

    // assert
    await expectNoHorizontalScroll(page);
    await programBuilder.expectSaved();

    // act
    await coachMealPlan.openFromPhoneSections();
    await coachMealPlan.openMeal(MONDAY_LUNCH.day, MONDAY_LUNCH.name);
    await coachMealPlan.setGrams("Rice", 150);

    // assert
    await notices.expectNoRefitNotice();
  },
);
