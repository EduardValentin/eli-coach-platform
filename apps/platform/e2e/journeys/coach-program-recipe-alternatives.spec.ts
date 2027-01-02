import { test } from "../support/fixtures";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 240_000;

const LUNCH = { day: "Monday", name: "Lunch" };

const FOODS = [
  { name: "Rice", allergens: [] },
  { name: "Yoghurt", allergens: ["milk"] },
  { name: "Chicken stock", allergens: null },
] as const;

const RECIPES = [
  { name: "Chicken pilaf", food: "Rice", grams: 200 },
  { name: "Turkey wrap", food: "Rice", grams: 220 },
  { name: "Yoghurt bowl", food: "Yoghurt", grams: 200 },
  { name: "Stock risotto", food: "Chicken stock", grams: 200 },
] as const;

test.beforeEach(
  async ({
    coachClient,
    coachMealPlan,
    foodRecords,
    foodRequests,
    page,
    programBuilder,
    programSetup,
    provisionCoach,
    provisionSubmittedClient,
    recipeRequests,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await setTallDesktopViewport(page);
    await provisionCoach();
    const client = await provisionSubmittedClient("waiting", "approved");
    await page.goto("/store");
    await signInAsCoach();

    for (const food of FOODS) {
      await foodRequests.createAccepted({
        name: food.name,
        category: "carb",
        icon: "apple",
        kcal: 130,
        protein: 3,
        carb: 28,
        fat: 1,
        defaultPortionGrams: 100,
        tagIds: [],
        allergens: food.allergens,
      });
    }

    for (const recipe of RECIPES) {
      await recipeRequests.createAccepted({
        name: recipe.name,
        ingredients: [
          {
            foodId: await foodRecords.idOf(recipe.food),
            grams: recipe.grams,
            method: "boiled",
          },
        ],
        prepMinutes: 5,
        cookMinutes: 10,
        instructions: "",
        icon: "salad",
        tagIds: ["mt-lunch"],
      });
    }

    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await coachMealPlan.openFromSections();
    await coachMealPlan.openMeal(LUNCH.day, LUNCH.name);
    await coachMealPlan.addRecipe("Chicken pilaf");
  },
);

test(
  "the coach adds a suggested alternative, reloads, finds it and removes it",
  { tag: "@critical" },
  async ({ coachMealPlan, page, programBuilder }) => {
    // act
    await coachMealPlan.suggestAlternatives("Chicken pilaf");
    await coachMealPlan.addAlternative("Turkey wrap");
    await coachMealPlan.finishAlternatives();
    await programBuilder.expectSaved();
    await page.reload();
    await coachMealPlan.openMeal(LUNCH.day, LUNCH.name);

    // assert
    await coachMealPlan.expectAlternatives([
      /Turkey wrap.*286 kcal.*\+26 kcal/,
    ]);
    await coachMealPlan.expectMealHolds(LUNCH, "Chicken pilaf, 260 kcal");

    // act
    await coachMealPlan.removeAlternative("Turkey wrap");

    // assert
    await coachMealPlan.expectNoAlternatives();
  },
);

test(
  "a recipe with the client's allergen or an unchecked food cannot be added",
  { tag: "@completeness" },
  async ({ coachMealPlan }) => {
    // act
    await coachMealPlan.suggestAlternatives("Chicken pilaf");

    // assert
    await coachMealPlan.expectNoSuggestion("Yoghurt bowl");
    await coachMealPlan.expectNoSuggestion("Stock risotto");

    // act
    await coachMealPlan.finishAlternatives();
    await coachMealPlan.browseAlternatives("Chicken pilaf");

    // assert
    await coachMealPlan.expectBlockedAlternative(
      "Yoghurt bowl",
      "Contains milk",
    );
    await coachMealPlan.expectBlockedAlternative(
      "Stock risotto",
      "Chicken stock · Not checked",
    );
  },
);
