import type { DatabaseClient } from "~/shared/database";
import { describe, expect, it, vi } from "vitest";
import type { SessionAccount } from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import {
  composeNutritionLibraryFacades,
  composeNutritionLibraryFeature,
} from "./composition.server";

const COACH: SessionAccount = {
  authSubjectId: "user_coach",
  id: "acct_coach",
  role: "COACH",
};

const FOOD_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const RECIPE_ID = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const PHOTO_ID = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const PROGRAM_ID = "8a7f6e5d-4c3b-4a2f-9e1d-0c9b8a7f6e5d";

const OATS_REQUEST = {
  name: "Oats",
  category: "carb",
  icon: "grain",
  kcal: 389,
  protein: 16.9,
  carb: 66.3,
  fat: 6.9,
  defaultPortionGrams: 40,
  tagIds: [],
  allergens: null,
};

const PORRIDGE_REQUEST = {
  name: "Porridge",
  ingredients: [{ foodId: FOOD_ID, grams: 40, method: "boiled" }],
  prepMinutes: 5,
  cookMinutes: 10,
  instructions: "",
  icon: null,
  tagIds: [],
};

describe("composeNutritionLibraryFeature", () => {
  it("lists the library from the foods table", async () => {
    // arrange
    const feature = composeNutritionLibraryFeature(createHandles());

    // act
    const listing = feature.foodLibraryController.list(coachArgs());

    // assert
    await expect(listing).rejects.toThrow("database down");
  });

  it("reports a creation that could not reach the foods table to the logger it is handed", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeNutritionLibraryFeature(handles);

    // act
    const response = await feature.foodLibraryController.create(
      coachArgs(jsonRequest("POST")),
    );

    // assert
    expect(response.status).toBe(500);
    expect(handles.loggerPort.error).toHaveBeenCalledWith(
      "Food could not be created.",
      { errorCategory: "food_creation_failure", errorClass: "Error" },
    );
  });

  it("reports an edit that could not reach the foods table to the logger it is handed", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeNutritionLibraryFeature(handles);

    // act
    const response = await feature.foodLibraryController.edit(
      coachArgs(jsonRequest("PUT")),
      FOOD_ID,
    );

    // assert
    expect(response.status).toBe(500);
    expect(handles.loggerPort.error).toHaveBeenCalledWith(
      "Food edit could not be written.",
      {
        errorCategory: "food_edit_failure",
        errorClass: "Error",
        foodId: FOOD_ID,
      },
    );
  });

  it("lists the recipes from the recipes table", async () => {
    // arrange
    const feature = composeNutritionLibraryFeature(createHandles());

    // act
    const listing = feature.recipeLibraryController.list(coachArgs());

    // assert
    await expect(listing).rejects.toThrow("database down");
  });

  it("reports a recipe creation that could not reach the recipes table to the logger it is handed", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeNutritionLibraryFeature(handles);

    // act
    const response = await feature.recipeLibraryController.create(
      coachArgs(jsonRequest("POST", PORRIDGE_REQUEST)),
    );

    // assert
    expect(response.status).toBe(500);
    expect(handles.loggerPort.error).toHaveBeenCalledWith(
      "Recipe could not be created.",
      { errorCategory: "recipe_creation_failure", errorClass: "Error" },
    );
  });

  it("reports a recipe edit that could not reach the recipes table to the logger it is handed", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeNutritionLibraryFeature(handles);

    // act
    const response = await feature.recipeLibraryController.edit(
      coachArgs(jsonRequest("PUT", PORRIDGE_REQUEST)),
      RECIPE_ID,
    );

    // assert
    expect(response.status).toBe(500);
    expect(handles.loggerPort.error).toHaveBeenCalledWith(
      "Recipe edit could not be written.",
      {
        errorCategory: "recipe_edit_failure",
        errorClass: "Error",
        recipeId: RECIPE_ID,
      },
    );
  });

  it("lists the swap groups from the swap groups table", async () => {
    // arrange
    const feature = composeNutritionLibraryFeature(createHandles());

    // act
    const listing = feature.swapGroupLibraryController.list(coachArgs());

    // assert
    await expect(listing).rejects.toThrow("database down");
  });

  it("reports a swap group creation that could not reach the database to the logger it is handed", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeNutritionLibraryFeature(handles);

    // act
    const response = await feature.swapGroupLibraryController.create(
      coachArgs(jsonRequest("POST", { name: "Fruit", foodIds: [FOOD_ID] })),
    );

    // assert
    expect(response.status).toBe(500);
    expect(handles.loggerPort.error).toHaveBeenCalledWith(
      "Swap group could not be created.",
      { errorCategory: "swap_group_creation_failure", errorClass: "Error" },
    );
  });

  it("opens a recipe photo by finding its recipe in the recipes table before the photo store", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeNutritionLibraryFeature(handles);

    // act
    const opening = feature.recipeLibraryController.openPhoto(coachArgs(), {
      recipeId: RECIPE_ID,
      photoId: PHOTO_ID,
    });

    // assert
    await expect(opening).rejects.toThrow("database down");
    expect(handles.recipePhotoStorePort.open).not.toHaveBeenCalled();
  });

  it("renders and stores nothing for a recipe creation that could not reach the recipes table", async () => {
    // arrange
    const handles = createHandles();
    const feature = composeNutritionLibraryFeature(handles);
    const form = new FormData();
    form.set(
      "recipe",
      JSON.stringify({ ...PORRIDGE_REQUEST, photo: "attach" }),
    );
    form.set("photo", new File([new Uint8Array([1, 2, 3])], "porridge.jpg"));

    // act
    const response = await feature.recipeLibraryController.create(
      coachArgs(
        new Request("https://evoa.fit/api/coach/recipes", {
          body: form,
          method: "POST",
        }),
      ),
    );

    // assert
    expect(response.status).toBe(500);
    expect(handles.recipePhotoRenditionsPort.render).not.toHaveBeenCalled();
    expect(handles.recipePhotoStorePort.store).not.toHaveBeenCalled();
  });
});

describe("composeNutritionLibraryFacades", () => {
  it("lists what the coach can place from the library's tables inside a unit of work", async () => {
    // arrange
    const { database, recipePhotoStorePort } = createHandles();
    const { handles } = composeNutritionLibraryFacades({
      database,
      recipePhotoStorePort,
    });

    // act
    const listing = handles.placeableNutritionFacade.listPlaceable(COACH.id);

    // assert
    await expect(listing).rejects.toThrow("database down");
    expect(database.transaction).toHaveBeenCalledOnce();
  });

  it("asks the foods table which of the named foods are hers inside a unit of work", async () => {
    // arrange
    const { database, recipePhotoStorePort } = createHandles();
    const { handles } = composeNutritionLibraryFacades({
      database,
      recipePhotoStorePort,
    });

    // act
    const answer = handles.placeableNutritionFacade.ownsAll({
      coachAccountId: COACH.id,
      foodIds: [FOOD_ID],
      recipeIds: [RECIPE_ID],
    });

    // assert
    await expect(answer).rejects.toThrow("database down");
    expect(database.transaction).toHaveBeenCalledOnce();
  });

  it("asks the foods table what the named foods hold inside a unit of work", async () => {
    // arrange
    const { database, recipePhotoStorePort } = createHandles();
    const { handles } = composeNutritionLibraryFacades({
      database,
      recipePhotoStorePort,
    });

    // act
    const answer = handles.placeableNutritionFacade.allergensOfFoods({
      coachAccountId: COACH.id,
      foodIds: [FOOD_ID],
    });

    // assert
    await expect(answer).rejects.toThrow("database down");
    expect(database.transaction).toHaveBeenCalledOnce();
  });

  it("asks the foods table what foods hold by their ids alone inside a unit of work", async () => {
    // arrange
    const { database, recipePhotoStorePort } = createHandles();
    const { handles } = composeNutritionLibraryFacades({
      database,
      recipePhotoStorePort,
    });

    // act
    const answer = handles.placeableNutritionFacade.allergensOfFoodsByIds([
      FOOD_ID,
    ]);

    // assert
    await expect(answer).rejects.toThrow("database down");
    expect(database.transaction).toHaveBeenCalledOnce();
  });

  it("asks the foods table which of the placed foods are hers inside a unit of work before recording a version's usage", async () => {
    // arrange
    const { database, recipePhotoStorePort } = createHandles();
    const { handles } = composeNutritionLibraryFacades({
      database,
      recipePhotoStorePort,
    });

    // act
    const recording = handles.nutritionUsageFacade.recordVersionUsage({
      coachAccountId: COACH.id,
      programId: PROGRAM_ID,
      versionNumber: 1,
      foodIds: [FOOD_ID],
      recipeIds: [RECIPE_ID],
    });

    // assert
    await expect(recording).rejects.toThrow("database down");
    expect(database.transaction).toHaveBeenCalledOnce();
  });

  it("reads the recipe from the recipes table inside a unit of work for its current photo id", async () => {
    // arrange
    const { database, recipePhotoStorePort } = createHandles();
    const { handles } = composeNutritionLibraryFacades({
      database,
      recipePhotoStorePort,
    });

    // act
    const photoId = handles.recipePhotosFacade.currentPhotoIdOf(RECIPE_ID);

    // assert
    await expect(photoId).rejects.toThrow("database down");
    expect(database.transaction).toHaveBeenCalledOnce();
  });

  it("reads the recipe from the recipes table inside a unit of work before opening its photo in the store it is handed", async () => {
    // arrange
    const { database, recipePhotoStorePort } = createHandles();
    const { handles } = composeNutritionLibraryFacades({
      database,
      recipePhotoStorePort,
    });

    // act
    const opening = handles.recipePhotosFacade.openPhoto({
      recipeId: RECIPE_ID,
      photoId: PHOTO_ID,
    });

    // assert
    await expect(opening).rejects.toThrow("database down");
    expect(database.transaction).toHaveBeenCalledOnce();
    expect(recipePhotoStorePort.open).not.toHaveBeenCalled();
  });
});

function createHandles() {
  return {
    clockPort: { now: () => new Date("2026-10-14T09:00:00.000Z") },
    database: createUnreachableDatabase(),
    loggerPort: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
    recipePhotoRenditionsPort: { render: vi.fn() },
    recipePhotoStorePort: { store: vi.fn(), open: vi.fn(), remove: vi.fn() },
  };
}

function createUnreachableDatabase() {
  const database = {
    select: () => {
      throw new Error("database down");
    },
    transaction: vi.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(database),
    ),
  };

  return database as unknown as DatabaseClient & {
    transaction: typeof database.transaction;
  };
}

function jsonRequest(
  method: "POST" | "PUT",
  body: unknown = OATS_REQUEST,
): Request {
  return new Request("https://evoa.fit/api/coach/foods", {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method,
  });
}

function coachArgs(request = new Request("https://evoa.fit/coach/nutrition")) {
  const portal = {
    appBasePath: "/",
    publicAppUrl: "https://evoa.fit",
    signInUrl: "https://accounts.evoa.fit/sign-in",
  };

  return createRequestArgs({
    portal,
    session: { account: COACH, kind: "authenticated" },
    request,
  });
}
