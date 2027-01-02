import { randomUUID } from "node:crypto";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  ClientOnboardingJourney,
  REGULAR_LAST_PERIOD_START,
} from "~integration-test-config/client-onboarding-journey";
import {
  ClientProfileJourney,
  coachProfileApi,
} from "~integration-test-config/client-profile-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "~integration-test-config/exercise-library-journey";
import { FoodLibraryJourney } from "~integration-test-config/food-library-journey";
import { pageDataIn } from "~integration-test-config/page-data";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import { RecipeLibraryJourney } from "~integration-test-config/recipe-library-journey";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import {
  ANA,
  FIRST_PURCHASE,
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  beginnerPlan,
  clientSessionOf,
  beginnerPlanWith,
  BUILDER_PAGE_ROUTE,
  coachClientPage,
  DAILY_TARGETS,
  exerciseRow,
  LUTEAL_180,
  lutealExtraOf,
  MEAL_PLAN,
  mealPlanFilledWith,
  ownFormulaTargets,
  placedFoodOf,
  placedRecipeOf,
  porridgeOf,
  PREFILLED_BEGINNER_SETUP,
  programBuilderPage,
  programPage,
  programPlan,
  SIGNED_OUT,
  STRENGTH_CLIENTS_FORMULA,
  TrainingProgramsJourney,
  VERSION_ONE_WORDS,
  VERSION_TWO_WORDS,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const foods = new FoodLibraryJourney(rig);
const recipes = new RecipeLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const profiles = new ClientProfileJourney(rig);

const ANA_CLIENT = clientSessionOf(ANA);

const PROGRAM_PAGE_ROUTE = "/pages/client-program/client-program";

const UTC = "UTC";

const VERSION_ONE_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");

const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

const VERSION_THREE_STARTED_AT = new Date("2026-12-18T12:00:00.000Z");

const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const CHANGED_DAILY_TARGETS = {
  ...DAILY_TARGETS,
  adjustmentPercent: -10,
  dailyCalories: 1659,
  macroShares: { protein: 35, carbs: 35, fat: 30 },
};

const GENERAL_COACHING = {
  heightCm: 165,
  trainingDays: 3,
  sessionMinutes: 60,
  equipment: ["Full gym", "Dumbbells"],
  trainingPlace: "Gym",
  limitations: "",
  level: "beginner",
  primaryGoal: "Lose fat",
  goalWeightKg: 62,
  activityLevel: "Mostly sitting",
  cycleMode: "general",
  dietaryRestrictions: "None",
  allergens: null,
};

const HIP_THRUST: ExerciseFields = {
  ...BACK_SQUAT,
  name: "Hip thrust",
  primaryMuscles: ["Glutes"],
  secondaryMuscles: ["Hamstrings"],
  equipment: ["Barbell"],
  pattern: "hinge",
};

describe("starting a new version of a client's published program", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  describe("a start", () => {
    it("adds a draft numbered 2 holding version 1's content, answers the builder to open, and the builder opens", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      const [versionOne] = await programs.versionRowsOf(clientId);
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "started",
        redirectTo: programBuilderPage(clientId),
      });
      expect(await programs.versionRowsOf(clientId)).toEqual([
        { ...versionOne, number: 1, status: "published" },
        {
          number: 2,
          status: "draft",
          content: versionOne?.content,
          guideTexts: versionOne?.guideTexts,
          changeNote: "",
        },
      ]);
      expect((await programs.openBuilder(COACH_SESSION, clientId)).status).toBe(
        200,
      );
    });

    it("answers two starts sent at once with the same builder address and adds one draft", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      const responses = await Promise.all([
        programs.startVersion(clientId, COACH_SESSION),
        programs.startVersion(clientId, COACH_SESSION),
      ]);

      // assert
      expect(responses.map((response) => response.status)).toEqual([200, 200]);
      expect(
        await Promise.all(responses.map((response) => response.json())),
      ).toEqual([
        { status: "started", redirectTo: programBuilderPage(clientId) },
        { status: "started", redirectTo: programBuilderPage(clientId) },
      ]);
      expect(await programs.draftRowsOf(clientId)).toHaveLength(1);
      expect(
        (await programs.versionRowsOf(clientId)).map(({ number }) => number),
      ).toEqual([1, 2]);
    });

    it("copies a row whose exercise was archived after version 1 was published, intact", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      const squat = await storedSquat();
      expect((await library.archive(COACH_SESSION, squat.id)).status).toBe(200);
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(200);
      const [versionOne, draft] = await programs.versionRowsOf(clientId);
      expect(draft?.content).toEqual(versionOne?.content);
      expect(
        draft?.content.plan.blocks.flatMap((block) =>
          block.sessions.flatMap((session) => session.rows),
        ),
      ).toEqual([
        expect.objectContaining({ exerciseId: squat.id }),
        expect.objectContaining({ exerciseId: squat.id }),
        expect.objectContaining({ exerciseId: squat.id }),
      ]);
    });
  });

  describe("what a start finds", () => {
    it("refuses a start with no draft once her coaching has ended and adds nothing", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await endHerCoaching();

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "coaching-ended" });
      expect(await programs.draftRowsOf(clientId)).toEqual([]);
      expect(await programs.versionRowsOf(clientId)).toHaveLength(1);
    });

    it("answers the builder of the draft started before her coaching ended", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await endHerCoaching();

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "started",
        redirectTo: programBuilderPage(clientId),
      });
      expect(await programs.versionRowsOf(clientId)).toHaveLength(2);
    });

    it("answers the builder of her version 1 draft and adds no version", async () => {
      // arrange
      const clientId = await programs.clientWithPublishableDraft({
        visitor: ANA,
        purchase: FIRST_PURCHASE,
      });

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "started",
        redirectTo: programBuilderPage(clientId),
      });
      expect(await programs.versionRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "draft" }),
      ]);
    });

    it("answers 404 for a client without a program", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(404);
      expect(await programs.programRowsOf(clientId)).toEqual([]);
    });
  });

  describe("the draft beside the published version", () => {
    it("keeps an exercise only the new draft uses from being deleted", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      const hipThrust = await library.createAccepted(COACH_SESSION, HIP_THRUST);
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        withFoundationExercise((await storedSquat()).id, hipThrust.id),
      );

      // act
      const response = await library.remove(COACH_SESSION, hipThrust.id);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: "in-use",
        programCount: 1,
      });
    });

    it("leaves version 1 and both program pages as they were when the draft names an exercise in this week's session", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      const hipThrust = await library.createAccepted(COACH_SESSION, HIP_THRUST);
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      const [versionOne] = await programs.versionRowsOf(clientId);
      const [publication] = await programs.publicationRowsOf(clientId);

      // act
      await programs.saveOverStoredDraft(
        clientId,
        withFoundationExercise((await storedSquat()).id, hipThrust.id),
      );

      // assert
      expect((await programs.versionRowsOf(clientId))[0]).toEqual(versionOne);
      expect((await programs.publicationRowsOf(clientId))[0]).toEqual(
        publication,
      );
      const coachPage = await programs.openProgramPage(COACH_SESSION, clientId);
      expect(coachPage.status).toBe(200);
      expect(textNodesOf(await visibleDocument(coachPage))).not.toContain(
        HIP_THRUST.name,
      );
      const ownPage = await programs.openOwnProgram(ANA_CLIENT);
      expect(ownPage.status).toBe(200);
      const ownBody = await ownPage.text();
      expect(ownBody).not.toContain(HIP_THRUST.name);
      expect(ownBody).not.toContain(hipThrust.id);
    });
  });

  describe("her daily targets", () => {
    it("saves her daily targets with the draft, freezes them on publishing and starts the next draft with them", async () => {
      // arrange
      const first = { dailyTargets: DAILY_TARGETS };
      const changed = { dailyTargets: CHANGED_DAILY_TARGETS };
      const clientId = await publishedWithNutrition({
        dailyTargets: DAILY_TARGETS,
      });
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      const started = await nutritionByVersionOf(clientId);
      await programs.saveOverStoredDraft(clientId, {
        ...beginnerPlan((await storedSquat()).id),
        nutrition: changed,
      });

      // assert
      expect(started).toEqual([first, first]);
      expect(await nutritionByVersionOf(clientId)).toEqual([first, changed]);
    });

    it("starts the next draft with the weight she dismissed", async () => {
      // arrange
      const nutrition = {
        dailyTargets: DAILY_TARGETS,
        dismissedWeight: {
          weightKg: 68.1,
          recordedAt: "2026-12-27T08:00:00.000Z",
        },
      };
      const clientId = await publishedWithNutrition(nutrition);
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        nutrition,
        nutrition,
      ]);
    });

    it("starts the next draft with the own formula the published version was worked out with, and neither moves when the saved formula is changed and deleted", async () => {
      // arrange
      const formula = await programs.createdOwnFormula(
        COACH_SESSION,
        STRENGTH_CLIENTS_FORMULA,
      );
      const nutrition = { dailyTargets: ownFormulaTargets(formula.id) };
      const clientId = await publishedWithNutrition(nutrition);
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      const started = await openedNutritionOf(clientId);
      await expectStatus(
        programs.editOwnFormula(COACH_SESSION, formula.id, {
          ...STRENGTH_CLIENTS_FORMULA,
          name: "Endurance clients",
          constant: 200,
        }),
        200,
      );
      const afterTheEdit = await openedNutritionOf(clientId);
      await expectStatus(
        programs.deleteOwnFormula(COACH_SESSION, formula.id),
        200,
      );
      const afterTheDelete = await openedNutritionOf(clientId);

      // assert
      const unchanged = { published: nutrition, draft: nutrition };
      expect(started).toEqual(unchanged);
      expect(afterTheEdit).toEqual(unchanged);
      expect(afterTheDelete).toEqual(unchanged);
      expect(await nutritionByVersionOf(clientId)).toEqual([
        nutrition,
        nutrition,
      ]);
    });

    it("publishes a version without targets and starts the next draft without them", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      const versions = await programs.versionRowsOf(clientId);
      expect(versions.map(({ status }) => status)).toEqual([
        "published",
        "draft",
      ]);
      expect(versions.map(({ content }) => "nutrition" in content)).toEqual([
        false,
        false,
      ]);
    });

    it("keeps her targets out of the client's program page and document", async () => {
      // arrange
      const clientId = await publishedWithNutrition({
        dailyTargets: DAILY_TARGETS,
      });

      // act
      const page = await programs.openOwnProgram(ANA_CLIENT);
      const document = await programs.openOwnDocument(ANA_CLIENT);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        { dailyTargets: DAILY_TARGETS },
      ]);
      expect([page.status, document.status]).toEqual([200, 200]);
      expect(await page.text()).not.toContain("dailyTargets");
      expect(await document.text()).not.toContain("dailyTargets");
    });
  });

  describe("her meals of the day", () => {
    it("starts the next draft with the published meals, ids included", async () => {
      // arrange
      const nutrition = { mealPlan: MEAL_PLAN };
      const clientId = await publishedWithNutrition(nutrition);
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        nutrition,
        nutrition,
      ]);
    });

    it("publishes and continues a version with daily targets and no meals", async () => {
      // arrange
      const nutrition = { dailyTargets: DAILY_TARGETS };
      const clientId = await publishedWithNutrition(nutrition);
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // assert
      const versions = await programs.versionRowsOf(clientId);
      expect(versions.map(({ status }) => status)).toEqual([
        "superseded",
        "published",
      ]);
      expect(versions.map(({ content }) => content.nutrition)).toEqual([
        nutrition,
        nutrition,
      ]);
    });

    it("keeps the meals out of the client's program page and document", async () => {
      // arrange
      const clientId = await publishedWithNutrition({ mealPlan: MEAL_PLAN });

      // act
      const page = await programs.openOwnProgram(ANA_CLIENT);
      const document = await programs.openOwnDocument(ANA_CLIENT);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        { mealPlan: MEAL_PLAN },
      ]);
      expect([page.status, document.status]).toEqual([200, 200]);
      for (const body of [await page.text(), await document.text()]) {
        expect(body).not.toContain("mealPlan");
        for (const { name } of MEAL_PLAN.meals) {
          expect(body).not.toContain(name);
        }
      }
    });
  });

  describe("her filled meals", () => {
    it("freezes the placed recipes and foods on publishing and starts the next draft with them", async () => {
      // arrange
      const { mealPlan } = await programs.mealPlanFilledFromLibrary();
      const clientId = await publishedWithNutrition({ mealPlan });
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        { mealPlan },
        { mealPlan },
      ]);
    });

    it("carries a fitted recipe's servings, grams and locks into the next draft", async () => {
      // arrange
      const { oats, porridge } = await programs.mealPlanFilledFromLibrary();
      const recipe = placedRecipeOf(porridge, [oats]);
      const mealPlan = mealPlanFilledWith([
        {
          ...recipe,
          servings: 1.5,
          ingredients: recipe.ingredients.map((ingredient) => ({
            ...ingredient,
            grams: 95,
            locked: true,
          })),
        },
      ]);
      const clientId = await publishedWithNutrition({ mealPlan });
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        { mealPlan },
        { mealPlan },
      ]);
    });

    it("carries a recipe's alternatives into the next draft", async () => {
      // arrange
      const { banana, oats, porridge } =
        await programs.mealPlanFilledFromLibrary();
      const alternative = await recipes.createAccepted(COACH_SESSION, {
        ...porridgeOf(banana.id),
        name: "Banana porridge",
      });
      const mealPlan = mealPlanFilledWith([
        {
          ...placedRecipeOf(porridge, [oats]),
          alternatives: [placedRecipeOf(alternative, [banana])],
        },
      ]);
      const clientId = await publishedWithNutrition({ mealPlan });
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        { mealPlan },
        { mealPlan },
      ]);
    });

    it("carries a phase extra into the next draft", async () => {
      // arrange
      const filled = await programs.mealPlanFilledFromLibrary();
      const mealPlan = {
        ...filled.mealPlan,
        phaseExtras: [lutealExtraOf([placedFoodOf(filled.oats)])],
      };
      const clientId = await publishedWithNutrition({ mealPlan });
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await openedNutritionOf(clientId)).toEqual({
        published: { mealPlan },
        draft: { mealPlan },
      });
    });

    it("keeps the library ids of her recipes and foods out of the client's program page and document", async () => {
      // arrange
      const { banana, oats, porridge } =
        await programs.mealPlanFilledFromLibrary();
      const mealPlan = mealPlanFilledWith([
        placedFoodOf(banana),
        { ...placedRecipeOf(porridge, [oats]), id: randomUUID() },
      ]);
      await publishedWithNutrition({ mealPlan });

      // act
      const page = await programs.openOwnProgram(ANA_CLIENT);
      const document = await programs.openOwnDocument(ANA_CLIENT);

      // assert
      expect([page.status, document.status]).toEqual([200, 200]);
      for (const body of [await page.text(), await document.text()]) {
        expect(body).not.toContain("filledMeals");
        expect(body).not.toContain(banana.id);
        expect(body).not.toContain(porridge.id);
      }
    });
  });

  describe("her cycle phases", () => {
    it("freezes her mode, last period and cycle length on publishing and starts the next draft with the calorie changes only", async () => {
      // arrange
      const clientId = await publishedWithNutrition({
        cyclePhases: LUTEAL_180,
      });
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        {
          cyclePhases: {
            ...LUTEAL_180,
            publishedCycle: {
              cycleMode: "adapted",
              lastPeriodStart: REGULAR_LAST_PERIOD_START,
              cycleLengthDays: 29,
            },
          },
        },
        { cyclePhases: LUTEAL_180 },
      ]);
    });

    it("freezes the coach's correction over her answers and carries it into the next draft", async () => {
      // arrange
      const correctedCycle = {
        lastPeriodStart: "2026-11-20",
        cycleLengthDays: 31,
      };
      const cyclePhases = { ...LUTEAL_180, correctedCycle };
      const clientId = await publishedWithNutrition({ cyclePhases });
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        {
          cyclePhases: {
            ...cyclePhases,
            publishedCycle: { cycleMode: "adapted", ...correctedCycle },
          },
        },
        { cyclePhases },
      ]);
    });

    it("freezes general when her profile turned general after the draft was saved, and keeps the calorie changes", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await rig.holdClock(VERSION_ONE_PUBLISHED_AT);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await programs.saveOverStoredDraft(clientId, {
        ...beginnerPlan(squat.id),
        nutrition: { cyclePhases: LUTEAL_180 },
      });
      await turnHerProfileGeneral(clientId);

      // act
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        {
          cyclePhases: {
            ...LUTEAL_180,
            publishedCycle: {
              cycleMode: "general",
              lastPeriodStart: null,
              cycleLengthDays: null,
            },
          },
        },
      ]);
    });

    it("keeps the food and recipe of a published version from being deleted when the next draft drops them", async () => {
      // arrange
      const { banana, porridge, mealPlan } =
        await programs.mealPlanFilledFromLibrary();
      const clientId = await publishedWithNutrition({ mealPlan });
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      const [draft] = await programs.draftRowsOf(clientId);
      await programs.saveOverStoredDraft(clientId, {
        ...(draft?.content as object),
        nutrition: { mealPlan: MEAL_PLAN },
      });

      // act
      const [food, recipe] = await Promise.allSettled([
        foods.delete(banana.id),
        recipes.delete(porridge.id),
      ]);

      // assert
      expect(await nutritionByVersionOf(clientId)).toEqual([
        { mealPlan },
        { mealPlan: MEAL_PLAN },
      ]);
      expect(food.status).toBe("rejected");
      expect(recipe.status).toBe("rejected");
    });

    it("leaves the published version as it was when her profile turns general afterwards", async () => {
      // arrange
      const clientId = await publishedWithNutrition({
        cyclePhases: LUTEAL_180,
      });
      const published = await programs.versionRowsOf(clientId);

      // act
      await turnHerProfileGeneral(clientId);

      // assert
      expect(published[0]?.content.nutrition).toMatchObject({
        cyclePhases: { publishedCycle: { cycleMode: "adapted" } },
      });
      expect(await programs.versionRowsOf(clientId)).toEqual(published);
    });

    it("keeps her cycle out of the client's program page and document", async () => {
      // arrange
      await publishedWithNutrition({ cyclePhases: LUTEAL_180 });

      // act
      const page = await programs.openOwnProgram(ANA_CLIENT);
      const document = await programs.openOwnDocument(ANA_CLIENT);

      // assert
      expect([page.status, document.status]).toEqual([200, 200]);
      for (const body of [await page.text(), await document.text()]) {
        expect(body).not.toContain("cyclePhases");
        expect(body).not.toContain("lastPeriodStart");
      }
    });
  });

  describe("discarding a later draft", () => {
    it("removes the draft of version 2 and nothing else, and answers her program page to open", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      const ownPageBefore = textNodesOf(
        await visibleDocument(await programs.openOwnProgram(ANA_CLIENT)),
      );
      const [versionOne] = await programs.versionRowsOf(clientId);
      const publications = await programs.publicationRowsOf(clientId);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "discarded",
        redirectTo: programPage(clientId),
      });
      expect(await programs.versionRowsOf(clientId)).toEqual([versionOne]);
      expect(await programs.publicationRowsOf(clientId)).toEqual(publications);
      expect(await programs.draftRowsOf(clientId)).toEqual([]);
      const ownPage = await programs.openOwnProgram(ANA_CLIENT);
      expect(ownPage.status).toBe(200);
      expect(textNodesOf(await visibleDocument(ownPage))).toEqual(
        ownPageBefore,
      );
    });

    it("leaves the superseded and the published version as they were when it removes the draft of version 3", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
      await rig.holdClock(VERSION_THREE_STARTED_AT);
      const versions = await programs.versionRowsOf(clientId);
      const publications = await programs.publicationRowsOf(clientId);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "discarded",
        redirectTo: programPage(clientId),
      });
      expect(await programs.versionRowsOf(clientId)).toEqual(versions);
      expect(await programs.publicationRowsOf(clientId)).toEqual(publications);
      expect(publications.map(({ status }) => status)).toEqual([
        "superseded",
        "published",
      ]);
    });

    it("lets a next start make a draft numbered 2 again", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.discard(COACH_SESSION, clientId), 200);

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "started",
        redirectTo: programBuilderPage(clientId),
      });
      expect(await programs.versionRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
        expect.objectContaining({ number: 2, status: "draft" }),
      ]);
    });

    it("lets the exercise only the discarded draft used be deleted", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      const hipThrust = await library.createAccepted(COACH_SESSION, HIP_THRUST);
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        withFoundationExercise((await storedSquat()).id, hipThrust.id),
      );
      await expectStatus(programs.discard(COACH_SESSION, clientId), 200);

      // act
      const response = await library.remove(COACH_SESSION, hipThrust.id);

      // assert
      expect(response.status).toBe(200);
    });

    it("removes the draft after her coaching has ended", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await endHerCoaching();

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "discarded",
        redirectTo: programPage(clientId),
      });
      expect(await programs.versionRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
    });

    it("removes her whole program with its lone version 1 draft and answers her client page to open", async () => {
      // arrange
      const clientId = await programs.clientWithPublishableDraft({
        visitor: ANA,
        purchase: FIRST_PURCHASE,
      });

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "discarded",
        redirectTo: coachClientPage(clientId),
      });
      expect(await programs.programRowsOf(clientId)).toEqual([]);
      expect(await programs.versionRowsOf(clientId)).toEqual([]);
    });

    it("answers that there is no draft when only the published version is left, and changes nothing", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      const publications = await programs.publicationRowsOf(clientId);

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "not-a-draft" });
      expect(await programs.publicationRowsOf(clientId)).toEqual(publications);
    });
  });

  describe("the coach's program page", () => {
    it("sends every version's change note to her program page, the draft's included, under Versions and with no notice", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      const squat = await storedSquat();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        beginnerPlanWith(squat.id, VERSION_TWO_WORDS),
        VERSION_TWO_WORDS.texts,
      );
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
      await rig.holdClock(VERSION_THREE_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        beginnerPlanWith(squat.id, VERSION_ONE_WORDS),
        { guideTexts: {}, changeNote: "Deload moved a week earlier." },
      );

      // act
      const response = await programs.openProgramPage(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(200);
      const body = await response.text();
      const page = textNodesOf(body.split("<script")[0] ?? "").join(" ");
      expect(body).toContain("Squats moved to Friday.");
      expect(body).toContain("Deload moved a week earlier.");
      expect(page).toContain("Versions");
      expect(page).not.toContain("What changed");
    });
  });

  describe("access", () => {
    it("refuses a signed-in client's start and adds nothing", async () => {
      // arrange
      const clientId = await publishedOnFriday();

      // act
      const response = await programs.startVersion(clientId, ANA_CLIENT);

      // assert
      expect(response.status).toBe(403);
      expect(await programs.draftRowsOf(clientId)).toEqual([]);
    });

    it("sends a signed-out visitor's start to sign in and adds nothing", async () => {
      // arrange
      const clientId = await publishedOnFriday();

      // act
      const response = await programs.startVersion(clientId, SIGNED_OUT);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
      expect(await programs.draftRowsOf(clientId)).toEqual([]);
    });

    it("refuses a signed-in client's discard and a signed-out visitor's, and keeps the draft", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // act
      const asClient = await programs.discard(ANA_CLIENT, clientId);
      const signedOut = await programs.discard(SIGNED_OUT, clientId);

      // assert
      expect(asClient.status).toBe(403);
      expect(signedOut.status).toBe(302);
      expect(signedOut.headers.get("location")).toContain("/sign-in");
      expect(await programs.draftRowsOf(clientId)).toHaveLength(1);
    });

    it.each([
      ["a client no one paid for", UNKNOWN_CLIENT_ID],
      ["an id that is not one", "not-a-client-id"],
    ])(
      "answers 404 to a discard for %s and keeps her draft",
      async (_case, clientId) => {
        // arrange
        const publishedClientId = await publishedOnFriday();
        await rig.holdClock(VERSION_TWO_STARTED_AT);
        await expectStatus(
          programs.startVersion(publishedClientId, COACH_SESSION),
          200,
        );

        // act
        const response = await programs.discard(COACH_SESSION, clientId);

        // assert
        expect(response.status).toBe(404);
        expect(await programs.draftRowsOf(publishedClientId)).toHaveLength(1);
      },
    );

    it.each([
      ["a client no one paid for", UNKNOWN_CLIENT_ID],
      ["an id that is not one", "not-a-client-id"],
    ])("answers 404 to a start for %s", async (_case, clientId) => {
      // arrange
      const publishedClientId = await publishedOnFriday();

      // act
      const response = await programs.startVersion(clientId, COACH_SESSION);

      // assert
      expect(response.status).toBe(404);
      expect(await programs.draftRowsOf(publishedClientId)).toEqual([]);
    });

    it("answers any method but POST with 405 and adds nothing", async () => {
      // arrange
      const clientId = await publishedOnFriday();

      // act
      const response = await rig.requestAs(
        COACH_SESSION,
        `/api/coach/clients/${clientId}/program/versions`,
      );

      // assert
      expect(response.status).toBe(405);
      expect(await programs.draftRowsOf(clientId)).toEqual([]);
    });
  });
});

function publishedOnFriday(): Promise<string> {
  return programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
}

async function publishedWithNutrition(
  nutrition: Record<string, unknown>,
): Promise<string> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);

  return programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT, {
    ...beginnerPlan(squat.id),
    nutrition,
  });
}

/** The nutrition of her published version and of her draft, as the coach's pages open them. */
async function openedNutritionOf(clientId: string) {
  const { reading } = await pageDataIn<{
    reading: { content: { nutrition?: unknown } };
  }>(
    await rig.requestAs(COACH_SESSION, `${programPage(clientId)}.data`),
    PROGRAM_PAGE_ROUTE,
  );
  const { content } = await pageDataIn<{ content: { nutrition?: unknown } }>(
    await programs.openBuilderData(COACH_SESSION, clientId),
    BUILDER_PAGE_ROUTE,
  );

  return { published: reading.content.nutrition, draft: content.nutrition };
}

async function turnHerProfileGeneral(clientId: string): Promise<void> {
  await expectStatus(
    profiles.putJson(COACH_SESSION, coachProfileApi(clientId), {
      coaching: GENERAL_COACHING,
      coachNotes: null,
    }),
    200,
  );
  expect(await onboarding.profileRowOf(clientId)).toMatchObject({
    cycleMode: "general",
  });
}

async function nutritionByVersionOf(clientId: string): Promise<unknown[]> {
  return (await programs.versionRowsOf(clientId)).map(
    ({ content }) => content.nutrition,
  );
}

/** The beginner plan with a second row in Foundation's Tuesday session, which every week of the block holds. */
function withFoundationExercise(squatId: string, exerciseId: string) {
  const [foundation, ...others] = beginnerPlan(squatId).plan.blocks;

  if (!foundation) {
    throw new Error("The beginner plan has no Foundation block.");
  }

  return programPlan(
    {
      ...foundation,
      sessions: foundation.sessions.map((session) => ({
        ...session,
        rows: [...session.rows, exerciseRow("foundation-row-2", exerciseId)],
      })),
    },
    ...others,
  );
}

async function storedSquat() {
  const squat = (await library.exerciseRows()).find(
    ({ name }) => name === BACK_SQUAT.name,
  );

  if (!squat) {
    throw new Error("The library holds no back squat.");
  }

  return squat;
}

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_versions_coaching_ended",
    type: "customer.subscription.deleted",
    object: stripeSubscriptionObject({
      status: "canceled",
      ended_at: toUnixSeconds(rig.now()),
    }),
  });

  if (response.status !== 200) {
    throw new Error(`Ending her coaching answered ${response.status}.`);
  }
}

async function expectStatus(
  pending: Promise<Response>,
  status: number,
): Promise<void> {
  const response = await pending;

  if (response.status !== status) {
    throw new Error(
      `Expected ${status}, answered ${response.status}: ${await response.text()}`,
    );
  }
}
