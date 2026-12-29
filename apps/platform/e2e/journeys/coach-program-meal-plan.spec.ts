import { test } from "../support/fixtures";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 180_000;
const STARTING_WEEK = [
  "Breakfast 08:00",
  "Lunch 13:30",
  "Snack 16:30",
  "Dinner 19:00",
].map((column) => column.replace(" ", "\\s*"));

test.beforeEach(
  async ({
    coachClient,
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
    await page.goto("/store");
    await signInAsCoach();
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
  },
);

test(
  "the coach changes the meals of the day, reloads and finds them in time order",
  { tag: "@critical" },
  async ({ coachMealPlan, page, programBuilder }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await coachMealPlan.expectWeek(STARTING_WEEK);
    await coachMealPlan.openPanel();

    // act
    await coachMealPlan.rename("Snack", "Fruit");
    await coachMealPlan.retime("Fruit", "07:00");
    await coachMealPlan.addMealNamed("Second breakfast");
    await coachMealPlan.remove("Dinner");
    await programBuilder.expectSaved();
    await page.reload();

    // assert
    await coachMealPlan.expectWeek([
      "Fruit\\s*07:00",
      "Breakfast\\s*08:00",
      "Second breakfast\\s*11:00",
      "Lunch\\s*13:30",
    ]);
  },
);

test(
  "a taken time and an empty name are explained at the field and are not saved",
  { tag: "@completeness" },
  async ({ coachMealPlan, page }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await coachMealPlan.openPanel();

    // act
    await coachMealPlan.retime("Snack", "13:30");
    await coachMealPlan.typeName("Dinner", "");
    await page.keyboard.press("Tab");

    // assert
    await coachMealPlan.expectProblem(
      "13:30 is taken by Lunch. Choose another time.",
    );
    await coachMealPlan.expectProblem("Give this meal a name.");
    await page.reload();
    await coachMealPlan.expectWeek(STARTING_WEEK);
  },
);

test(
  "on a phone, Escape first brings back a half-typed name and then closes the meals drawer",
  { tag: "@completeness" },
  async ({ coachMealPlan, page }) => {
    // arrange
    await coachMealPlan.openFromSections();
    await page.setViewportSize({ width: 390, height: 844 });
    await coachMealPlan.openPanel();
    await coachMealPlan.typeName("Lunch", "Half");

    // act
    await coachMealPlan.pressEscapeInName("Lunch");

    // assert
    await coachMealPlan.expectDrawerOpen();
    await coachMealPlan.expectName("Lunch");

    // act
    await coachMealPlan.pressEscapeInName("Lunch");

    // assert
    await coachMealPlan.expectDrawerClosedWithFocusOnToggle();
  },
);
