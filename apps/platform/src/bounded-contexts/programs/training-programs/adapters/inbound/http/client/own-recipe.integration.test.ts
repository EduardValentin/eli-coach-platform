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
  type RecipeFields,
  type RecipeRow,
  type UploadedPhoto,
} from "~integration-test-config/recipe-library-journey";
import {
  cameraJpegWithOrientationAndLocation,
  imageFactsOf,
} from "~integration-test-config/sample-images";
import {
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import {
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  filledPlan,
  mealPlanFilledWith,
  OATS,
  placedRecipeOf,
  porridgeOf,
  SIGNED_OUT,
  TrainingProgramsJourney,
  type OwnRecipePhoto,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const exercises = new ExerciseLibraryJourney(rig);
const foods = new FoodLibraryJourney(rig);
const recipes = new RecipeLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_own_recipe_ana",
  subjectId: "user_own_recipe_ana",
};

const MARIA_CLIENT: AccountSession = {
  sessionId: "sess_own_recipe_maria",
  subjectId: "user_own_recipe_maria",
};

const MARIA: Visitor = {
  email: "maria.own-recipe@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const NOT_FOUND_BODY = "Not Found";
const UNKNOWN_ID = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";
const UTC = "UTC";

/** The first Monday after her version 1 is published. */
const MONDAY = "2026-10-26";
const MONDAY_NOON = new Date("2026-10-26T12:00:00.000Z");

const PLACED = {
  porridge: "3c1f6b52-7a0e-4b3d-8f21-6d9a5e4c7b01",
  curry: "3c1f6b52-7a0e-4b3d-8f21-6d9a5e4c7b02",
  soup: "3c1f6b52-7a0e-4b3d-8f21-6d9a5e4c7b03",
} as const;

type PhotographedRecipe = {
  recipe: RecipeRow;
  fields: RecipeFields;
  photo: OwnRecipePhoto;
};

type Kitchen = { squatId: string; oats: FoodRow };

let cameraPhoto: UploadedPhoto;

describe("a client opening the photo of a recipe in her program", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    cameraPhoto = {
      name: "porridge.jpg",
      type: "image/jpeg",
      bytes: new Uint8Array(await cameraJpegWithOrientationAndLocation()),
    };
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

  describe("a recipe her published version places", () => {
    it("serves her its current photo as the WebP the coach's library holds, privately cached", async () => {
      // arrange
      const { porridge } = await clientWithPublishedPorridge();
      const coachs = await recipes.openPhoto(COACH_SESSION, porridge.photo);

      // act
      const response = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      const bytes = new Uint8Array(await response.arrayBuffer());
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/webp");
      expect(response.headers.get("Content-Length")).toBe(
        String(bytes.byteLength),
      );
      expect(response.headers.get("Cache-Control")).toBe(
        "private, max-age=31536000, immutable",
      );
      expect(await imageFactsOf(bytes)).toMatchObject({ format: "webp" });
      expect(bytes).toEqual(new Uint8Array(await coachs.arrayBuffer()));
    });

    it("still serves the photo of a recipe the coach has archived in her library", async () => {
      // arrange
      const { porridge } = await clientWithPublishedPorridge();
      await recipes.archive(porridge.recipe.id);

      // act
      const response = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/webp");
    });

    it("still serves the photo of a recipe only a superseded version places", async () => {
      // arrange
      const { clientId, kitchen, porridge } =
        await clientWithPublishedPorridge();
      const soup = await recipeWithPhoto(kitchen, "Soup");
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        contentPlacing(kitchen, [placedRecipeOf(soup.recipe, [kitchen.oats])]),
      );
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // act
      const superseded = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );
      const published = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        soup.photo,
      );

      // assert
      expect(superseded.status).toBe(200);
      expect(published.status).toBe(200);
    });
  });

  describe("an alternative she swapped a recipe for", () => {
    it("serves its recipe page and photo after her swap, beside the planned recipe's, and neither of an alternative she did not choose", async () => {
      // arrange
      const { curry, soup, porridge } =
        await clientWithPorridgeOfferingCurryAndSoup();
      await rig.holdClock(MONDAY_NOON);
      const pageBefore = await programs.openOwnRecipe(ANA_CLIENT, {
        placedRecipeId: PLACED.curry,
        version: "1",
      });
      await expectStatus(
        programs.swapRecipe(ANA_CLIENT, "1", {
          day: MONDAY,
          placedRecipeId: PLACED.porridge,
          alternativeId: PLACED.curry,
        }),
        200,
      );

      // act
      const open = (placedRecipeId: string) =>
        programs.openOwnRecipe(ANA_CLIENT, { placedRecipeId, version: "1" });
      const chosenPage = await open(PLACED.curry);
      const plannedPage = await open(PLACED.porridge);
      const otherPage = await open(PLACED.soup);
      const chosenPhoto = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        curry.photo,
      );
      const plannedPhoto = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );
      const otherPhoto = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        soup.photo,
      );

      // assert
      expect(pageBefore.status).toBe(404);
      expect(chosenPage.status).toBe(200);
      const page = await chosenPage.text();
      expect(page).toContain("<title>Curry | Evoa</title>");
      expect(page).toContain(
        `/api/client/program/recipes/${curry.recipe.id}/photo/${curry.photo.photoId}`,
      );
      expect(plannedPage.status).toBe(200);
      expect(otherPage.status).toBe(404);
      expect(chosenPhoto.status).toBe(200);
      expect(chosenPhoto.headers.get("Content-Type")).toBe("image/webp");
      expect(plannedPhoto.status).toBe(200);
      expect(otherPhoto.status).toBe(404);
    });
  });

  describe("what is refused as not found", () => {
    it("refuses a recipe only her draft places, as the coach still opens it", async () => {
      // arrange
      const { clientId, kitchen, porridge } =
        await clientWithPublishedPorridge();
      const soup = await recipeWithPhoto(kitchen, "Draft soup");
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        contentPlacing(kitchen, [
          placedRecipeOf(porridge.recipe, [kitchen.oats]),
          placedRecipeOf(soup.recipe, [kitchen.oats]),
        ]),
      );

      // act
      const refused = await programs.openOwnRecipePhoto(ANA_CLIENT, soup.photo);
      const coachs = await recipes.openPhoto(COACH_SESSION, soup.photo);

      // assert
      expect(refused.status).toBe(404);
      expect(await refused.text()).toBe(NOT_FOUND_BODY);
      expect(coachs.status).toBe(200);
    });

    it("refuses a recipe her published version holds only as an alternative, and serves the recipe it stands beside", async () => {
      // arrange
      const kitchen = await stockedKitchen();
      const porridge = await recipeWithPhoto(kitchen, "Porridge");
      const curry = await recipeWithPhoto(kitchen, "Curry");
      await programs.publishedReadingClient(
        ANA_CLIENT,
        contentPlacing(kitchen, [
          {
            ...placedRecipeOf(porridge.recipe, [kitchen.oats]),
            alternatives: [placedRecipeOf(curry.recipe, [kitchen.oats])],
          },
        ]),
      );

      // act
      const refused = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        curry.photo,
      );
      const served = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      expect(refused.status).toBe(404);
      expect(await refused.text()).toBe(NOT_FOUND_BODY);
      expect(served.status).toBe(200);
    });

    it("refuses a recipe only another client's published version places, and serves each her own", async () => {
      // arrange
      const { kitchen, porridge } = await clientWithPublishedPorridge();
      const soup = await recipeWithPhoto(kitchen, "Maria's soup");
      await programs.publishedReadingClient(
        MARIA_CLIENT,
        contentPlacing(kitchen, [placedRecipeOf(soup.recipe, [kitchen.oats])]),
        { visitor: MARIA, purchase: SECOND_PURCHASE },
      );

      // act
      const refused = await programs.openOwnRecipePhoto(ANA_CLIENT, soup.photo);
      const marias = await programs.openOwnRecipePhoto(
        MARIA_CLIENT,
        soup.photo,
      );
      const anas = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      expect(refused.status).toBe(404);
      expect(await refused.text()).toBe(NOT_FOUND_BODY);
      expect(marias.status).toBe(200);
      expect(anas.status).toBe(200);
    });

    it("refuses a recipe of the library none of her versions places, as it refuses an unknown one", async () => {
      // arrange
      const { kitchen } = await clientWithPublishedPorridge();
      const unused = await recipeWithPhoto(kitchen, "Unused stew");

      // act
      const refused = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        unused.photo,
      );
      const unknown = await programs.openOwnRecipePhoto(ANA_CLIENT, {
        recipeId: UNKNOWN_ID,
        photoId: UNKNOWN_ID,
      });

      // assert
      expect(refused.status).toBe(404);
      expect(await refused.text()).toBe(NOT_FOUND_BODY);
      expect(unknown.status).toBe(404);
      expect(await unknown.text()).toBe(NOT_FOUND_BODY);
    });

    it("refuses the photo the coach has replaced, and a photo id the recipe never had, and serves the new photo", async () => {
      // arrange
      const { porridge } = await clientWithPublishedPorridge();
      await expectStatus(
        recipes.editWithPhoto(COACH_SESSION, porridge.recipe.id, {
          fields: { ...porridge.fields, photo: "attach" },
          photo: cameraPhoto,
        }),
        200,
      );
      const replacedBy = await recipes.photoIdOf(porridge.recipe.id);

      // act
      const stale = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );
      const neverHers = await programs.openOwnRecipePhoto(ANA_CLIENT, {
        recipeId: porridge.recipe.id,
        photoId: UNKNOWN_ID,
      });
      const current = await programs.openOwnRecipePhoto(ANA_CLIENT, {
        recipeId: porridge.recipe.id,
        photoId: replacedBy ?? UNKNOWN_ID,
      });

      // assert
      expect(replacedBy).not.toBe(porridge.photo.photoId);
      expect(stale.status).toBe(404);
      expect(await stale.text()).toBe(NOT_FOUND_BODY);
      expect(neverHers.status).toBe(404);
      expect(current.status).toBe(200);
    });

    it("refuses the photo after the coach removes it from the recipe", async () => {
      // arrange
      const { porridge } = await clientWithPublishedPorridge();
      const before = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );
      await expectStatus(
        recipes.edit(COACH_SESSION, porridge.recipe.id, {
          ...porridge.fields,
          photo: "remove",
        }),
        200,
      );

      // act
      const response = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      expect(before.status).toBe(200);
      expect(response.status).toBe(404);
      expect(await response.text()).toBe(NOT_FOUND_BODY);
    });

    it("refuses a client whose coaching has ended, for a recipe her version places", async () => {
      // arrange
      const { porridge } = await clientWithPublishedPorridge();
      const before = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );
      await endHerCoaching();

      // act
      const response = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      expect(before.status).toBe(200);
      expect(response.status).toBe(404);
      expect(await response.text()).toBe(NOT_FOUND_BODY);
    });

    it("refuses a coach account and a signed-out visitor on the client's address, and serves the client", async () => {
      // arrange
      const { porridge } = await clientWithPublishedPorridge();

      // act
      const coach = await programs.openOwnRecipePhoto(
        COACH_SESSION,
        porridge.photo,
      );
      const visitor = await programs.openOwnRecipePhoto(
        SIGNED_OUT,
        porridge.photo,
      );
      const client = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      expect(coach.status).toBe(404);
      expect(await coach.text()).toBe(NOT_FOUND_BODY);
      expect(visitor.status).toBe(404);
      expect(await visitor.text()).toBe(NOT_FOUND_BODY);
      expect(client.status).toBe(200);
    });

    it.each([
      ["a recipe id that is not an id", "abc", UNKNOWN_ID],
      ["a photo id that is not an id", UNKNOWN_ID, "1"],
    ])(
      "answers not found for %s, never a server error",
      async (_case, recipeId, photoId) => {
        // arrange
        await clientWithPublishedPorridge();

        // act
        const response = await programs.openOwnRecipePhoto(ANA_CLIENT, {
          recipeId,
          photoId,
        });

        // assert
        expect(response.status).toBe(404);
        expect(await response.text()).toBe(NOT_FOUND_BODY);
      },
    );
  });

  describe("the library's own photo address", () => {
    it("still answers her 404 for a recipe her published version places, which her own address serves", async () => {
      // arrange
      const { porridge } = await clientWithPublishedPorridge();

      // act
      const onLibraryAddress = await recipes.openPhoto(
        ANA_CLIENT,
        porridge.photo,
      );
      const onOwnAddress = await programs.openOwnRecipePhoto(
        ANA_CLIENT,
        porridge.photo,
      );

      // assert
      expect(onLibraryAddress.status).toBe(404);
      expect(onOwnAddress.status).toBe(200);
    });
  });
});

/** Ana's version 1 published with a porridge, stored with a photo, in Monday's breakfast. */
async function clientWithPublishedPorridge() {
  const kitchen = await stockedKitchen();
  const porridge = await recipeWithPhoto(kitchen, "Porridge");
  const clientId = await programs.publishedReadingClient(
    ANA_CLIENT,
    contentPlacing(kitchen, [placedRecipeOf(porridge.recipe, [kitchen.oats])]),
  );

  return { clientId, kitchen, porridge };
}

/** Ana's version 1 published with a porridge in Monday's breakfast that offers a curry and a soup, each stored with a photo. */
async function clientWithPorridgeOfferingCurryAndSoup() {
  const kitchen = await stockedKitchen();
  const porridge = await recipeWithPhoto(kitchen, "Porridge");
  const curry = await recipeWithPhoto(kitchen, "Curry");
  const soup = await recipeWithPhoto(kitchen, "Soup");
  const placedAs = (id: string, { recipe }: PhotographedRecipe) => ({
    ...placedRecipeOf(recipe, [kitchen.oats]),
    id,
  });
  await programs.publishedReadingClient(
    ANA_CLIENT,
    contentPlacing(kitchen, [
      {
        ...placedAs(PLACED.porridge, porridge),
        alternatives: [
          placedAs(PLACED.curry, curry),
          placedAs(PLACED.soup, soup),
        ],
      },
    ]),
  );

  return { porridge, curry, soup };
}

/** What every plan and recipe here is made of: one exercise and one food in the coach's libraries, the food checked and free of allergens. */
async function stockedKitchen(): Promise<Kitchen> {
  const squat = await exercises.createAccepted(COACH_SESSION, BACK_SQUAT);
  const oats = await foods.createAccepted(COACH_SESSION, {
    ...OATS,
    allergens: [],
  });

  return { squatId: squat.id, oats };
}

/** A recipe of oats under the name, created in the coach's library with the photo attached. */
async function recipeWithPhoto(
  { oats }: Kitchen,
  name: string,
): Promise<PhotographedRecipe> {
  const fields = { ...porridgeOf(oats.id), name };
  await expectStatus(
    recipes.createWithPhoto(
      COACH_SESSION,
      { ...fields, photo: "attach" },
      cameraPhoto,
    ),
    200,
  );
  const recipe = (await recipes.recipeRows()).find((row) => row.name === name);
  const photoId = recipe && (await recipes.photoIdOf(recipe.id));

  if (!recipe || !photoId) {
    throw new Error(`${name} was not stored with a photo.`);
  }

  return { recipe, fields, photo: { recipeId: recipe.id, photoId } };
}

/** A publishable plan whose Monday breakfast holds the items. */
function contentPlacing({ squatId }: Kitchen, items: readonly unknown[]) {
  return {
    ...filledPlan(squatId),
    nutrition: { mealPlan: mealPlanFilledWith(items) },
  };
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

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_own_recipe_coaching_ended",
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
