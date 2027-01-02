import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  ClientOnboardingJourney,
  regularSubmission,
  submissionReportingAllergies,
} from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import { pageDataIn } from "~integration-test-config/page-data";
import {
  COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
import {
  ANA,
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  beginnerPlan,
  clientSessionOf,
  PREFILLED_BEGINNER_SETUP,
  SIGNED_OUT,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_OWN = clientSessionOf(ANA);

const MARIA: Visitor = {
  email: "maria.recipe-swaps@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};
const MARIA_OWN = clientSessionOf(MARIA);

const VERSION_ONE_PUBLISHED_AT = new Date("2026-12-07T12:00:00.000Z");
const SECOND_MONDAY_MORNING = new Date("2026-12-14T09:00:00.000Z");
const VERSION_TWO_PUBLISHED_AT = new Date("2026-12-16T12:00:00.000Z");

const FIRST_MONDAY = "2026-12-07";
const SECOND_MONDAY = "2026-12-14";
const THIRD_MONDAY = "2026-12-21";

const UTC = "UTC";

const PROGRAM_PAGE_ROUTE = "/client-portal/pages/program/program";
const RECIPE_SWAPS_ADDRESS = "/api/client/program/versions/1/recipe-swaps";

type ShownVersionNutrition = {
  versionNumber: number;
  nutrition: {
    mealWeek: {
      mon: { items: { id?: string; alternatives?: { id: string }[] }[] }[];
    };
  } | null;
  swaps: unknown[];
};

describe("a client swapping a recipe of her program for a day", () => {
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

  it("stores her swap for today and shows it among that version's swaps", async () => {
    // arrange
    const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);
    const swap = {
      day: SECOND_MONDAY,
      placedRecipeId: pilafId,
      alternativeId: turkeyWrapId,
    };

    // act
    const response = await programs.swapRecipe(ANA_OWN, "1", swap);

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: "swapped" });
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([
      { ...swap, versionNumber: 1, swappedAt: SECOND_MONDAY_MORNING },
    ]);
    expect(await swapsShownTo(ANA_OWN)).toEqual([[1, [swap]]]);
  });

  it("takes her swap back when she undoes it", async () => {
    // arrange
    const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);
    await expectStatus(
      programs.swapRecipe(ANA_OWN, "1", {
        day: SECOND_MONDAY,
        placedRecipeId: pilafId,
        alternativeId: turkeyWrapId,
      }),
      200,
    );

    // act
    const response = await programs.undoRecipeSwap(ANA_OWN, "1", {
      day: SECOND_MONDAY,
      placedRecipeId: pilafId,
    });

    // assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: "undone" });
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
    expect(await swapsShownTo(ANA_OWN)).toEqual([[1, []]]);
  });

  it("keeps one swap, her latest, when she swaps the same recipe again", async () => {
    // arrange
    const { clientId, pilafId, turkeyWrapId, tunaBowlId } =
      await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);
    const first = { day: SECOND_MONDAY, placedRecipeId: pilafId };
    await expectStatus(
      programs.swapRecipe(ANA_OWN, "1", {
        ...first,
        alternativeId: turkeyWrapId,
      }),
      200,
    );

    // act
    const response = await programs.swapRecipe(ANA_OWN, "1", {
      ...first,
      alternativeId: tunaBowlId,
    });

    // assert
    expect(response.status).toBe(200);
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([
      {
        ...first,
        alternativeId: tunaBowlId,
        versionNumber: 1,
        swappedAt: SECOND_MONDAY_MORNING,
      },
    ]);
  });

  it("refuses a day that has passed and stores nothing", async () => {
    // arrange
    const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);

    // act
    const response = await programs.swapRecipe(ANA_OWN, "1", {
      day: FIRST_MONDAY,
      placedRecipeId: pilafId,
      alternativeId: turkeyWrapId,
    });

    // assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      outcome: "refused",
      reason: "day-passed",
    });
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
  });

  it("refuses an alternative that another recipe offers and stores nothing", async () => {
    // arrange
    const { clientId, pilafId, ricePuddingId } =
      await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);

    // act
    const response = await programs.swapRecipe(ANA_OWN, "1", {
      day: SECOND_MONDAY,
      placedRecipeId: pilafId,
      alternativeId: ricePuddingId,
    });

    // assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      outcome: "refused",
      reason: "not-offered",
    });
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
  });

  describe("when another client's program places the same recipes", () => {
    it("shows neither client the other's swap", async () => {
      // arrange
      const { swap } = await anaAndMariaWithAnasSwap();

      // act
      const shownToMaria = await swapsShownTo(MARIA_OWN);

      // assert
      expect(shownToMaria).toEqual([[1, []]]);
      expect(await swapsShownTo(ANA_OWN)).toEqual([[1, [swap]]]);
    });

    it("keeps the other client's swap when she swaps the same recipe and undoes it", async () => {
      // arrange
      const { anaId, mariaId, swap, tunaBowlId } =
        await anaAndMariaWithAnasSwap();
      const anasRows = await programs.recipeSwapRowsOf(anaId);
      const mariasSwap = { ...swap, alternativeId: tunaBowlId };

      // act
      const swapped = await programs.swapRecipe(MARIA_OWN, "1", mariasSwap);
      const mariasRows = await programs.recipeSwapRowsOf(mariaId);
      const undone = await programs.undoRecipeSwap(MARIA_OWN, "1", swap);

      // assert
      expect([swapped.status, undone.status]).toEqual([200, 200]);
      expect(mariasRows).toMatchObject([mariasSwap]);
      expect(await programs.recipeSwapRowsOf(mariaId)).toEqual([]);
      expect(anasRows).toHaveLength(1);
      expect(await programs.recipeSwapRowsOf(anaId)).toEqual(anasRows);
    });
  });

  it("leaves out and refuses an alternative with a food nobody checked when she reported allergies", async () => {
    // arrange
    const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes(
      submissionReportingAllergies(["Fish"]),
      null,
    );
    await rig.holdClock(SECOND_MONDAY_MORNING);

    // act
    const offered = await alternativesShownFor(ANA_OWN, pilafId);
    const response = await programs.swapRecipe(ANA_OWN, "1", {
      day: SECOND_MONDAY,
      placedRecipeId: pilafId,
      alternativeId: turkeyWrapId,
    });

    // assert
    expect(offered).toEqual([]);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      outcome: "refused",
      reason: "not-offered",
    });
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
  });

  describe("an undo that is refused", () => {
    it("answers that the day has passed and keeps her swap", async () => {
      // arrange
      const { clientId, swap } = await anaWithHerSwap();
      const rows = await programs.recipeSwapRowsOf(clientId);
      await rig.holdClock(VERSION_TWO_PUBLISHED_AT);

      // act
      const response = await programs.undoRecipeSwap(ANA_OWN, "1", swap);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        outcome: "refused",
        reason: "day-passed",
      });
      expect(rows).toHaveLength(1);
      expect(await programs.recipeSwapRowsOf(clientId)).toEqual(rows);
    });

    it("refuses a coach account and keeps her swap", async () => {
      // arrange
      const { clientId, swap } = await anaWithHerSwap();

      // act
      const response = await programs.undoRecipeSwap(COACH_SESSION, "1", swap);

      // assert
      expect(response.status).toBe(403);
      expect(await programs.recipeSwapRowsOf(clientId)).toHaveLength(1);
    });

    it("sends a signed-out visitor to sign in and keeps her swap", async () => {
      // arrange
      const { clientId, swap } = await anaWithHerSwap();

      // act
      const response = await programs.undoRecipeSwap(SIGNED_OUT, "1", swap);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
      expect(await programs.recipeSwapRowsOf(clientId)).toHaveLength(1);
    });
  });

  describe("when she reported an allergy one alternative holds", () => {
    it("leaves that alternative out of what she reads", async () => {
      // arrange
      const { pilafId, turkeyWrapId } = await anaWithSwappableRecipes(
        submissionReportingAllergies(["Fish"]),
      );
      await rig.holdClock(SECOND_MONDAY_MORNING);

      // act
      const offered = await alternativesShownFor(ANA_OWN, pilafId);

      // assert
      expect(offered).toEqual([turkeyWrapId]);
    });

    it("refuses her swap to that alternative and stores nothing", async () => {
      // arrange
      const { clientId, pilafId, tunaBowlId } = await anaWithSwappableRecipes(
        submissionReportingAllergies(["Fish"]),
      );
      await rig.holdClock(SECOND_MONDAY_MORNING);

      // act
      const response = await programs.swapRecipe(ANA_OWN, "1", {
        day: SECOND_MONDAY,
        placedRecipeId: pilafId,
        alternativeId: tunaBowlId,
      });

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        outcome: "refused",
        reason: "not-offered",
      });
      expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
    });

    it("stores her swap to the alternative that holds none of hers", async () => {
      // arrange
      const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes(
        submissionReportingAllergies(["Fish"]),
      );
      await rig.holdClock(SECOND_MONDAY_MORNING);
      const swap = {
        day: SECOND_MONDAY,
        placedRecipeId: pilafId,
        alternativeId: turkeyWrapId,
      };

      // act
      const response = await programs.swapRecipe(ANA_OWN, "1", swap);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.recipeSwapRowsOf(clientId)).toEqual([
        { ...swap, versionNumber: 1, swappedAt: SECOND_MONDAY_MORNING },
      ]);
    });
  });

  describe("after the coach published her next version", () => {
    it("refuses a swap in the old version for a day the new one covers, and keeps her earlier swap", async () => {
      // arrange
      const { clientId, pilafId, turkeyWrapId } =
        await anaWithSwappableRecipes();
      await rig.holdClock(SECOND_MONDAY_MORNING);
      const earlier = {
        day: SECOND_MONDAY,
        placedRecipeId: pilafId,
        alternativeId: turkeyWrapId,
      };
      await expectStatus(programs.swapRecipe(ANA_OWN, "1", earlier), 200);
      await rig.holdClock(VERSION_TWO_PUBLISHED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // act
      const response = await programs.swapRecipe(ANA_OWN, "1", {
        ...earlier,
        day: THIRD_MONDAY,
      });

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        outcome: "refused",
        reason: "plan-changed",
      });
      expect(await programs.recipeSwapRowsOf(clientId)).toEqual([
        { ...earlier, versionNumber: 1, swappedAt: SECOND_MONDAY_MORNING },
      ]);
      expect(await swapsShownTo(ANA_OWN)).toEqual([
        [1, [earlier]],
        [2, []],
      ]);
    });
  });

  it.each([
    ["a day that is no date", { day: "14-12-2026" }],
    ["no alternative", { alternativeId: undefined }],
    ["an empty placed recipe", { placedRecipeId: "" }],
  ])("answers 400 for a swap with %s and stores nothing", async (_, change) => {
    // arrange
    const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);

    // act
    const response = await programs.swapRecipe(ANA_OWN, "1", {
      day: SECOND_MONDAY,
      placedRecipeId: pilafId,
      alternativeId: turkeyWrapId,
      ...change,
    });

    // assert
    expect(response.status).toBe(400);
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
  });

  it("refuses a coach account and stores nothing", async () => {
    // arrange
    const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);

    // act
    const response = await programs.swapRecipe(COACH_SESSION, "1", {
      day: SECOND_MONDAY,
      placedRecipeId: pilafId,
      alternativeId: turkeyWrapId,
    });

    // assert
    expect(response.status).toBe(403);
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
  });

  it("sends a signed-out visitor to sign in and stores nothing", async () => {
    // arrange
    const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes();
    await rig.holdClock(SECOND_MONDAY_MORNING);

    // act
    const response = await programs.swapRecipe(SIGNED_OUT, "1", {
      day: SECOND_MONDAY,
      placedRecipeId: pilafId,
      alternativeId: turkeyWrapId,
    });

    // assert
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain("/sign-in");
    expect(await programs.recipeSwapRowsOf(clientId)).toEqual([]);
  });

  it.each(["GET", "PUT", "PATCH"])("answers a %s with 405", async (method) => {
    // arrange
    await anaWithSwappableRecipes();

    // act
    const response = await rig.requestAs(ANA_OWN, RECIPE_SWAPS_ADDRESS, {
      method,
    });

    // assert
    expect(response.status).toBe(405);
  });
});

/**
 * Ana approved with the submission, and her version 1 published on the first
 * Monday: its Monday breakfast places a pilaf offering a tuna bowl and a
 * turkey wrap, and a porridge offering a rice pudding.
 */
async function anaWithSwappableRecipes(
  submission = regularSubmission(),
  turkeyAllergens: string[] | null = [],
) {
  const { content, ...placed } = await swappableContent(turkeyAllergens);
  const clientId = await programs.approvedClient(ANA_OWN, submission);
  await rig.holdClock(VERSION_ONE_PUBLISHED_AT);
  await publishVersionOne(clientId, content);

  return { clientId, ...placed };
}

/** Ana as above, on the second Monday, with its pilaf swapped for the turkey wrap. */
async function anaWithHerSwap() {
  const { clientId, pilafId, turkeyWrapId } = await anaWithSwappableRecipes();

  return { clientId, swap: await swapOfAna(pilafId, turkeyWrapId) };
}

/** Ana and Maria with the same version 1, placed recipe ids included, and a swap of Ana's alone. */
async function anaAndMariaWithAnasSwap() {
  const { content, pilafId, turkeyWrapId, tunaBowlId } =
    await swappableContent();
  const anaId = await programs.approvedClient(ANA_OWN);
  const mariaId = await programs.approvedClient(
    MARIA_OWN,
    regularSubmission(),
    { visitor: MARIA, purchase: SECOND_PURCHASE },
  );
  await rig.holdClock(VERSION_ONE_PUBLISHED_AT);
  await publishVersionOne(anaId, content);
  await publishVersionOne(mariaId, content);

  return {
    anaId,
    mariaId,
    tunaBowlId,
    swap: await swapOfAna(pilafId, turkeyWrapId),
  };
}

async function swapOfAna(placedRecipeId: string, alternativeId: string) {
  const swap = { day: SECOND_MONDAY, placedRecipeId, alternativeId };
  await rig.holdClock(SECOND_MONDAY_MORNING);
  await expectStatus(programs.swapRecipe(ANA_OWN, "1", swap), 200);

  return swap;
}

async function swappableContent(turkeyAllergens: string[] | null = []) {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const { mealPlan, ...placed } =
    await programs.mealPlanWithSwappableRecipes(turkeyAllergens);

  return {
    content: { ...beginnerPlan(squat.id), nutrition: { mealPlan } },
    ...placed,
  };
}

async function publishVersionOne(
  clientId: string,
  content: unknown,
): Promise<void> {
  await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
  await programs.saveOverStoredDraft(clientId, content);
  await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
}

async function nutritionShownTo(
  session: AccountSession,
): Promise<ShownVersionNutrition[]> {
  const { program } = await pageDataIn<{
    program: { nutrition: ShownVersionNutrition[] };
  }>(
    await rig.requestAs(session, `${CLIENT_PROGRAM_PATH}.data`),
    PROGRAM_PAGE_ROUTE,
  );

  return program.nutrition;
}

/** Each of her versions with the swaps her Program page's data carries for it. */
async function swapsShownTo(
  session: AccountSession,
): Promise<[number, unknown[]][]> {
  const versions = await nutritionShownTo(session);

  return versions.map(({ versionNumber, swaps }) => [versionNumber, swaps]);
}

/** Ids of the alternatives her version 1 lists for the placed recipe on Mondays. */
async function alternativesShownFor(
  session: AccountSession,
  placedRecipeId: string,
): Promise<string[] | undefined> {
  const [versionOne] = await nutritionShownTo(session);

  return versionOne?.nutrition?.mealWeek.mon
    .flatMap(({ items }) => items)
    .find(({ id }) => id === placedRecipeId)
    ?.alternatives?.map(({ id }) => id);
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
