import { test } from "../support/fixtures";
import { daysAfter } from "../support/paid-clients";
import { nextMiddayUtcFrom, weekdayDayMonthOf } from "../support/pinned-days";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const WEEKS_IN_PLAN = 11;

const PILAF_MACROS = { kcal: "288", protein: "6", carb: "63", fat: "0" };
const PILAF_INGREDIENTS = [{ name: "Rice", method: "Boiled", grams: "80 g" }];
const PILAF_STEP = "Simmer the rice until the water is gone.";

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
  "the client opens a recipe from a later week's day, cooks from it, and comes back to the same week and day",
  { tag: "@critical" },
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
    await clientProgram.chooseNextWeek(2, WEEKS_IN_PLAN);
    await clientProgram.chooseDay({ weekday: "sat", session: "Rest" });

    // act
    await clientRecipe.openFromMeal("Rice pilaf");

    // assert
    await clientRecipe.expectPlacement(
      "Saturday · Lunch",
      "1 serving · 20 min",
    );
    await clientRecipe.expectMacros(PILAF_MACROS);
    await clientRecipe.expectIngredients(PILAF_INGREDIENTS);
    await clientRecipe.expectOneStep(PILAF_STEP);

    // act
    await clientRecipe.goBackByLink();

    // assert
    await clientProgram.expectWeekCard(2, WEEKS_IN_PLAN);
    await clientProgram.expectDayChosen("sat");
    await clientProgram.nutrition.expectShown("Nutrition");

    // act
    await clientRecipe.openFromMeal("Rice pilaf");
    await page.goBack();

    // assert
    await clientProgram.expectWeekCard(2, WEEKS_IN_PLAN);
    await clientProgram.expectDayChosen("sat");
    await clientProgram.nutrition.expectShown("Nutrition");
  },
);

test(
  "yesterday's recipe opens from the version she followed then, after a newer one was published",
  { tag: "@completeness" },
  async ({
    clientProgram,
    clientRecipe,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    serverClock,
    signIn,
    wallClock,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    const firstPublishedAt = nextMiddayUtcFrom(wallClock.read());
    const yesterday = weekdayDayMonthOf(firstPublishedAt);
    serverClock.moveTo(firstPublishedAt);
    await programSeed.publishedWithNutritionFor(client.clientId);
    serverClock.moveTo(daysAfter(firstPublishedAt, 1));
    await programSeed.nextVersionPublishedWithOtherBreakfastFor(
      client.clientId,
    );
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();
    await clientProgram.nutrition.choose("Nutrition");
    await clientProgram.chooseDate(yesterday);

    // act
    await clientRecipe.openFromMeal("Skyr bowl");

    // assert
    await clientRecipe.expectVersion(1);
    await clientRecipe.expectIngredients([
      { name: "Skyr", method: "Raw", grams: "200 g" },
      { name: "Oats", method: "Raw", grams: "40 g" },
    ]);

    // act
    await clientRecipe.goBackByLink();

    // assert
    await clientProgram.nutrition.expectShown("Nutrition");
    await clientProgram.nutrition.expectMeals(yesterday.split(" ")[0], [
      "08:00 Breakfast 389 kcal Skyr bowl 5 min Banana 120 g",
      "12:30 Lunch 366 kcal Rice pilaf 20 min Apple 150 g",
    ]);
  },
);

test(
  "the client opens a recipe by keyboard on a phone, and an address she has no recipe at is not found",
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
    await setPhoneViewport(page);
    await clientProgram.open();
    await clientProgram.nutrition.choose("Nutrition");

    // act
    await clientRecipe.openFromMealByKeyboard("Rice pilaf");

    // assert
    await expectNoHorizontalScroll(page);

    // act
    await clientRecipe.openAt("00000000-0000-4000-8000-000000000000");

    // assert
    await clientRecipe.expectNotFound();
  },
);
