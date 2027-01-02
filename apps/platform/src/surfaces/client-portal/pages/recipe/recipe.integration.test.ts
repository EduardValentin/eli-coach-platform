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
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import { ExerciseLibraryJourney } from "~integration-test-config/exercise-library-journey";
import {
  FoodLibraryJourney,
  type FoodRow,
} from "~integration-test-config/food-library-journey";
import {
  COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
import {
  RecipeLibraryJourney,
  type RecipeRow,
} from "~integration-test-config/recipe-library-journey";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import { cameraJpegWithOrientationAndLocation } from "~integration-test-config/sample-images";
import {
  ANA,
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  clientSessionOf,
  filledPlan,
  mealPlanFilledWith,
  OATS,
  placedRecipeOf,
  porridgeOf,
  TrainingProgramsJourney,
  type OwnRecipePage,
} from "~integration-test-config/training-programs-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const onboarding = new ClientOnboardingJourney(
  rig,
  new SubscriptionsJourney(rig),
);
const exercises = new ExerciseLibraryJourney(rig);
const foods = new FoodLibraryJourney(rig);
const recipes = new RecipeLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_OWN = clientSessionOf(ANA);

const MARIA: Visitor = {
  email: "maria.recipe-page@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const MARIA_OWN: AccountSession = {
  sessionId: "sess_recipe_page_maria",
  subjectId: "user_recipe_page_maria",
};

const PLACED = {
  hers: "0b0f5a0e-5c55-4c0e-9a54-0d3f7a1c2b01",
  alternative: "0b0f5a0e-5c55-4c0e-9a54-0d3f7a1c2b02",
  drafted: "0b0f5a0e-5c55-4c0e-9a54-0d3f7a1c2b03",
  marias: "0b0f5a0e-5c55-4c0e-9a54-0d3f7a1c2b04",
} as const;

const UNKNOWN_ID = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";

const NOT_FOUND = "We couldn't find this recipe";

type Kitchen = {
  squatId: string;
  oats: FoodRow;
  recipe: RecipeRow;
  curry: RecipeRow;
};

describe("her recipe page", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    await recipes.clearPhotoFiles();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  it("serves a recipe of her published version under its name, with its current photo", async () => {
    // arrange
    const { recipe } = await anaWithPublishedPorridge();
    const photoId = await recipes.photoIdOf(recipe.id);

    // act
    const response = await programs.openOwnRecipe(ANA_OWN, {
      placedRecipeId: PLACED.hers,
      version: "1",
    });

    // assert
    expect(response.status).toBe(200);
    const page = await visibleDocument(response);
    expect(page).toContain("<title>Porridge | Evoa</title>");
    const text = pageText(page);
    for (const shown of ["Porridge", "Oats", "Boiled", "40 g", "15 min"]) {
      expect(text).toContain(shown);
    }
    expect(photoSourceOf(page)).toBe(
      `/api/client/program/recipes/${recipe.id}/photo/${photoId}`,
    );
  });

  it("serves the recipe without a photo after the coach removes it", async () => {
    // arrange
    const { recipe, oats } = await anaWithPublishedPorridge();
    await expectStatus(
      recipes.edit(COACH_SESSION, recipe.id, {
        ...porridgeOf(oats.id),
        photo: "remove",
      }),
      200,
    );

    // act
    const response = await programs.openOwnRecipe(ANA_OWN, {
      placedRecipeId: PLACED.hers,
    });

    // assert
    expect(response.status).toBe(200);
    const page = await visibleDocument(response);
    expect(pageText(page)).toContain("Porridge");
    expect(photoSourceOf(page)).toBe("");
  });

  it.each<[string, OwnRecipePage]>([
    ["a malformed id", { placedRecipeId: "not-a-recipe" }],
    ["an id nothing has", { placedRecipeId: UNKNOWN_ID }],
    ["an alternative's id", { placedRecipeId: PLACED.alternative }],
    ["a recipe only her draft places", { placedRecipeId: PLACED.drafted }],
    ["another client's recipe", { placedRecipeId: PLACED.marias }],
    ["a malformed version", { placedRecipeId: PLACED.hers, version: "one" }],
    ["her draft's version", { placedRecipeId: PLACED.hers, version: "2" }],
    ["a version she never had", { placedRecipeId: PLACED.hers, version: "9" }],
  ])("answers 404 and the same page for %s", async (_, address) => {
    // arrange
    await anaWithADraftAndMariaWithAPlan();

    // act
    const response = await programs.openOwnRecipe(ANA_OWN, address);

    // assert
    expect(response.status).toBe(404);
    const page = await visibleDocument(response);
    expect(page).toContain("<title>Recipe | Evoa</title>");
    expect(pageText(page)).toContain(NOT_FOUND);
    expect(pageText(page)).toContain("Go to your program");
    expect(pageText(page)).not.toContain("Porridge");
  });
});

async function stockedKitchen(): Promise<Kitchen> {
  const squat = await exercises.createAccepted(COACH_SESSION, BACK_SQUAT);
  const oats = await foods.createAccepted(COACH_SESSION, OATS);
  await expectStatus(
    recipes.createWithPhoto(
      COACH_SESSION,
      { ...porridgeOf(oats.id), photo: "attach" },
      {
        name: "porridge.jpg",
        type: "image/jpeg",
        bytes: new Uint8Array(await cameraJpegWithOrientationAndLocation()),
      },
    ),
    200,
  );
  const recipe = (await recipes.recipeRows()).find(
    ({ name }) => name === "Porridge",
  );
  if (!recipe) throw new Error("The porridge was not stored.");

  const curry = await recipes.createAccepted(COACH_SESSION, {
    ...porridgeOf(oats.id),
    name: "Curry",
  });

  return { squatId: squat.id, oats, recipe, curry };
}

/** Ana's version 1, with the porridge placed in Monday's breakfast beside an alternative. */
async function anaWithPublishedPorridge() {
  const kitchen = await stockedKitchen();
  const clientId = await programs.publishedReadingClient(
    ANA_OWN,
    contentPlacing(kitchen, [
      {
        ...placedAs(PLACED.hers, kitchen),
        alternatives: [
          placedAs(PLACED.alternative, { ...kitchen, recipe: kitchen.curry }),
        ],
      },
    ]),
  );

  return { ...kitchen, clientId };
}

async function anaWithADraftAndMariaWithAPlan(): Promise<void> {
  const { clientId, ...kitchen } = await anaWithPublishedPorridge();
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  await programs.saveOverStoredDraft(
    clientId,
    contentPlacing(kitchen, [
      placedAs(PLACED.hers, kitchen),
      placedAs(PLACED.drafted, kitchen),
    ]),
  );
  await programs.publishedReadingClient(
    MARIA_OWN,
    contentPlacing(kitchen, [placedAs(PLACED.marias, kitchen)]),
    { visitor: MARIA, purchase: SECOND_PURCHASE },
  );
}

function placedAs(id: string, { recipe, oats }: Kitchen) {
  return { ...placedRecipeOf(recipe, [oats]), id };
}

function contentPlacing({ squatId }: Kitchen, items: readonly unknown[]) {
  return {
    ...filledPlan(squatId),
    nutrition: { mealPlan: mealPlanFilledWith(items) },
  };
}

function pageText(page: string): string {
  return textNodesOf(page).join(" ").replaceAll("&#x27;", "'");
}

function photoSourceOf(page: string): string {
  return (
    /<img[^>]*\ssrc="(\/api\/client\/program\/recipes\/[^"]*)"/.exec(
      page,
    )?.[1] ?? ""
  );
}

async function expectStatus(
  sending: Promise<Response>,
  status: number,
): Promise<void> {
  const response = await sending;

  if (response.status !== status) {
    throw new Error(
      `Expected ${status}, the request answered ${response.status}: ${await response.text()}`,
    );
  }
}
