import { test } from "../support/fixtures";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 180_000;

test.beforeEach(
  async ({
    coachClient,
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
  },
);

test(
  "the coach puts a recipe and a food in a meal, reloads and finds them",
  { tag: "@critical" },
  async ({ coachMealPlan, page, programBuilder }) => {
    // arrange
    await coachMealPlan.openFromSections();

    // act
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.addRecipe("Green salad");
    await coachMealPlan.addFoodFromMeal("Apple", 200);
    await programBuilder.expectSaved();
    await page.reload();

    // assert
    await coachMealPlan.expectMealHolds(
      { day: "Monday", name: "Lunch" },
      "Green salad, Apple, 104 kcal",
    );
  },
);

test(
  "removing a meal that holds food asks first and takes its food with it",
  { tag: "@completeness" },
  async ({ coachMealPlan }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.addRecipe("Green salad");

    // act
    await coachMealPlan.openPanel();
    await coachMealPlan.remove("Lunch");
    await coachMealPlan.confirmMealRemoval(
      "Lunch",
      "The food it holds on 1 day is removed too.",
    );
    await coachMealPlan.addMealNamed("Lunch");

    // assert
    await coachMealPlan.expectMealEmpty("Monday", "Lunch");
  },
);

test(
  "on a phone, Escape closes the meal drawer and returns to the meal",
  { tag: "@completeness" },
  async ({ coachMealPlan, page }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await page.setViewportSize({ width: 390, height: 844 });
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.addRecipe("Green salad");

    // act
    await coachMealPlan.closeDrawerWithEscape();

    // assert
    await coachMealPlan.expectMealDrawerClosedWithFocusOn("Monday", "Lunch");
  },
);
