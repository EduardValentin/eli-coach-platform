import { test } from "../support/fixtures";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 180_000;

test.beforeEach(
  async ({
    coachClient,
    coachMealPlan,
    foodRequests,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    recipeRequests,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await setTallDesktopViewport(page);
    await provisionCoach();
    const client = await provisionClientInState("approved");
    await page.goto("/store");
    await signInAsCoach();
    await foodRequests.createAccepted({
      name: "Apple",
      category: "carb",
      icon: "apple",
      kcal: 52,
      protein: 0.3,
      carb: 14,
      fat: 0.2,
      defaultPortionGrams: 150,
      tagIds: [],
      allergens: [],
    });
    await recipeRequests.createAccepted({
      name: "Green salad",
      ingredients: [],
      prepMinutes: 5,
      cookMinutes: 10,
      instructions: "",
      icon: "salad",
      tagIds: ["mt-lunch"],
    });
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.addRecipe("Green salad");
    await coachMealPlan.addFoodFromMeal("Apple", 200);
  },
);

test(
  "the coach copies a meal and then a day, reloads and finds the copies",
  { tag: "@critical" },
  async ({ coachMealPlan, liveRegions, page, programBuilder }) => {
    // act
    await coachMealPlan.startMealCopy("Monday", "Lunch");
    await coachMealPlan.chooseDay("Tuesday");
    await liveRegions.startListening();
    await coachMealPlan.copy("Copy lunch to 1 day");
    await liveRegions.expectSpokenOnce("Lunch copied to Tuesday", "page");
    await coachMealPlan.expectFocusOnMeal("Monday", "Lunch");
    await coachMealPlan.startDayCopy("Tuesday");
    await coachMealPlan.chooseDay("Friday");
    await coachMealPlan.copy("Copy day to 1 day");
    await programBuilder.expectSaved();
    await page.reload();

    // assert
    for (const day of ["Monday", "Tuesday", "Friday"]) {
      await coachMealPlan.expectMealHolds(
        { day, name: "Lunch" },
        "Green salad, Apple, 104 kcal",
      );
    }
  },
);

test(
  "the coach sees what a copy replaces, and changing the copy leaves the original",
  { tag: "@completeness" },
  async ({ coachMealPlan, programBuilder, page }) => {
    // arrange
    await coachMealPlan.openMeal("Thursday", "Lunch");
    await coachMealPlan.addRecipe("Green salad");

    // act
    await coachMealPlan.startMealCopy("Monday", "Lunch");
    await coachMealPlan.expectTargetHolds("Thursday", "Green salad");
    await coachMealPlan.expectTargetHolds("Friday", "Empty");
    await coachMealPlan.chooseDay("Thursday");
    await coachMealPlan.expectReplacement("Thursday’s lunch will be replaced.");
    await coachMealPlan.copy("Copy lunch to 1 day");
    await coachMealPlan.openMeal("Thursday", "Lunch");
    await coachMealPlan.setGrams("Apple", 300);
    await programBuilder.expectSaved();
    await page.reload();

    // assert
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.expectGrams("Apple", 200);
    await coachMealPlan.openMeal("Thursday", "Lunch");
    await coachMealPlan.expectGrams("Apple", 300);
  },
);

test(
  "on a phone, the coach copies a partly filled day by keyboard",
  { tag: "@completeness" },
  async ({ coachMealPlan, liveRegions, page, programBuilder }) => {
    // arrange
    await coachMealPlan.openMeal("Friday", "Dinner");
    await coachMealPlan.addFoodToEmptyMeal("Apple", 100);
    await coachMealPlan.expectNoDayCopy("Sunday");
    await coachMealPlan.openMeal("Sunday", "Lunch");
    await coachMealPlan.expectNoMealCopy();
    await programBuilder.expectSaved();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await coachMealPlan.openFromPhoneSections();
    await coachMealPlan.startDayCopyByKeyboard("Monday");
    await coachMealPlan.expectCopyPanel("Copy Monday");
    await coachMealPlan.closeDrawerWithEscape();
    await coachMealPlan.expectDayCopyClosedWithFocusOn("Monday");

    // act
    await page.keyboard.press("Enter");
    await coachMealPlan.chooseDayByKeyboard("Friday");
    await coachMealPlan.expectReplacement(
      "Friday’s 1 meal will be replaced. Meals that are empty on Monday will be left empty.",
    );
    await liveRegions.startListening();
    await coachMealPlan.copyByKeyboard("Copy day to 1 day");

    // assert
    await liveRegions.expectSpokenOnce("Monday copied to Friday", "page");
    await coachMealPlan.expectDayCopyClosedWithFocusOn("Monday");
    await coachMealPlan.expectMealEmpty("Friday", "Dinner");
    await coachMealPlan.expectMealHolds(
      { day: "Friday", name: "Lunch" },
      "Green salad, Apple, 104 kcal",
    );
  },
);
