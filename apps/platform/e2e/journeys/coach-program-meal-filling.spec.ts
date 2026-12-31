import { test } from "../support/fixtures";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 180_000;

const PILAF = "Rice pilaf";
const RICE = { name: "Rice", recipe: PILAF };

test.beforeEach(
  async ({
    coachClient,
    foodRecords,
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
    await foodRequests.createAccepted({
      name: RICE.name,
      category: "carb",
      icon: "apple",
      kcal: 130,
      protein: 2.7,
      carb: 28,
      fat: 0.3,
      defaultPortionGrams: 100,
      tagIds: [],
      allergens: [],
    });
    await recipeRequests.createAccepted({
      name: PILAF,
      ingredients: [
        {
          foodId: await foodRecords.idOf(RICE.name),
          grams: 60,
          method: "boiled",
        },
      ],
      prepMinutes: 5,
      cookMinutes: 10,
      instructions: "",
      icon: "salad",
      tagIds: ["mt-lunch"],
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

test(
  "the coach fits a recipe to the client, reloads and finds it",
  { tag: "@critical" },
  async ({ coachMealPlan, page, programBuilder }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.addRecipe(PILAF);

    // act
    await coachMealPlan.setServings(PILAF, "1,5");
    await coachMealPlan.setIngredientGrams(RICE, 100);
    await coachMealPlan.setServings(PILAF, "2");
    await coachMealPlan.lockIngredient(RICE.name, PILAF);
    await programBuilder.expectSaved();
    await page.reload();
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Lunch");

    // assert
    await coachMealPlan.expectServings(PILAF, "2");
    await coachMealPlan.expectIngredient(RICE, { grams: "133", locked: true });
    await coachMealPlan.expectMealHolds(
      { day: "Monday", name: "Lunch" },
      "Rice pilaf, 173 kcal",
    );
  },
);

test(
  "an invalid servings value is explained and the last valid one stays",
  { tag: "@completeness" },
  async ({ coachMealPlan }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.addRecipe(PILAF);

    // act
    await coachMealPlan.setServings(PILAF, "0");

    // assert
    await coachMealPlan.expectProblem(
      "Enter servings from 0.1 to 20, with up to two decimals",
    );
    await coachMealPlan.expectMealHolds(
      { day: "Monday", name: "Lunch" },
      "Rice pilaf, 78 kcal",
    );
  },
);

test(
  "fitting a recipe on one day leaves the other day as it was",
  { tag: "@completeness" },
  async ({ coachMealPlan }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal("Monday", "Lunch");
    await coachMealPlan.addRecipe(PILAF);
    await coachMealPlan.openMeal("Tuesday", "Lunch");
    await coachMealPlan.addRecipe(PILAF);

    // act
    await coachMealPlan.setServings(PILAF, "2");

    // assert
    await coachMealPlan.expectMealHolds(
      { day: "Tuesday", name: "Lunch" },
      "Rice pilaf, 156 kcal",
    );
    await coachMealPlan.expectMealHolds(
      { day: "Monday", name: "Lunch" },
      "Rice pilaf, 78 kcal",
    );
  },
);
