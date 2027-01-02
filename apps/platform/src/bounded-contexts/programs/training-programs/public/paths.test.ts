import { matchPath } from "react-router";
import { describe, expect, it } from "vitest";

import {
  CLIENT_EXERCISE_ROUTE_SEGMENT,
  CLIENT_PROGRAM_DOCUMENT_ROUTE_SEGMENT,
  CLIENT_PROGRAM_PATH,
  CLIENT_RECIPE_ROUTE_SEGMENT,
  CLIENT_RECIPES_PATH,
  isOwnWhatChangedDismissalPath,
  OWN_RECIPE_QUERY,
  ownExercisePath,
  ownFormulaPath,
  ownFormulasPath,
  ownProgramDocumentPath,
  ownProgramNutritionPath,
  ownExerciseVideoPath,
  ownRecipePath,
  ownRecipePhotoPath,
  ownRecipeSwapPath,
  ownWhatChangedDismissalPath,
  PROGRAM_BUILDER_ROUTE_SEGMENT,
  PROGRAM_DOCUMENT_ROUTE_SEGMENT,
  PROGRAM_PAGE_ROUTE_SEGMENT,
  PROGRAM_SETUP_ROUTE_SEGMENT,
  programBuilderPath,
  programTextsPath,
  programDraftDiscardPath,
  programDraftSavePath,
  programDocumentPath,
  programPagePath,
  programPublicationPath,
  programSetupPath,
  programVersionStartPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "./paths";

const CLIENT_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const PLACED_RECIPE_ID = "6f5e4d3c-2b1a-4f0e-9d8c-7b6a5f4e3d2c";

describe("training program paths", () => {
  it("links the coach to the program setup of a client, under her page", () => {
    // arrange
    const link = programSetupPath(CLIENT_ID);

    // act
    const match = matchPath(`/coach/${PROGRAM_SETUP_ROUTE_SEGMENT}`, link);

    // assert
    expect(link).toBe(`/coach/clients/${CLIENT_ID}/program/new`);
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("links the coach to the builder of a client's draft, under her page", () => {
    // arrange
    const link = programBuilderPath(CLIENT_ID);

    // act
    const match = matchPath(`/coach/${PROGRAM_BUILDER_ROUTE_SEGMENT}`, link);

    // assert
    expect(link).toBe(`/coach/clients/${CLIENT_ID}/program/draft`);
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("links the coach to the texts of a client's draft, on the builder's route", () => {
    // arrange
    const link = programTextsPath(CLIENT_ID);

    // act
    const match = matchPath(`/coach/${PROGRAM_BUILDER_ROUTE_SEGMENT}`, link);

    // assert
    expect(link).toBe(`/coach/clients/${CLIENT_ID}/program/draft/texts`);
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("addresses the save of a client's draft", () => {
    // arrange
    const address = programDraftSavePath(CLIENT_ID);

    // act
    const match = matchPath(TRAINING_PROGRAMS_API_PATHS.programDraft, address);

    // assert
    expect(address).toBe(`/api/coach/clients/${CLIENT_ID}/program/draft`);
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("links the coach to a client's program page, under her page", () => {
    // arrange
    const link = programPagePath(CLIENT_ID);

    // act
    const match = matchPath(`/coach/${PROGRAM_PAGE_ROUTE_SEGMENT}`, link);

    // assert
    expect(link).toBe(`/coach/clients/${CLIENT_ID}/program`);
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("links the coach to one version's document, under her program page", () => {
    // arrange
    const link = programDocumentPath(CLIENT_ID, 2);

    // act
    const match = matchPath(`/coach/${PROGRAM_DOCUMENT_ROUTE_SEGMENT}`, link);

    // assert
    expect(link).toBe(`/coach/clients/${CLIENT_ID}/program/document/2`);
    expect(match?.params).toEqual({ clientId: CLIENT_ID, version: "2" });
  });

  it("links her to the document of her published version, under her program", () => {
    // arrange
    const link = ownProgramDocumentPath();

    // act
    const match = matchPath(
      `/client/${CLIENT_PROGRAM_DOCUMENT_ROUTE_SEGMENT}`,
      link,
    );

    // assert
    expect(link).toBe("/client/program/document");
    expect(match?.params.version).toBeUndefined();
  });

  it("links her to the document of one of her versions by its number", () => {
    // arrange
    const link = ownProgramDocumentPath(2);

    // act
    const match = matchPath(
      `/client/${CLIENT_PROGRAM_DOCUMENT_ROUTE_SEGMENT}`,
      link,
    );

    // assert
    expect(link).toBe("/client/program/document/2");
    expect(match?.params.version).toBe("2");
  });

  it("links her to one exercise's page in her portal", () => {
    // arrange
    const link = ownExercisePath("squat");

    // act
    const match = matchPath(`/client/${CLIENT_EXERCISE_ROUTE_SEGMENT}`, link);

    // assert
    expect(link).toBe("/client/exercises/squat");
    expect(match?.params.exerciseId).toBe("squat");
  });

  it("links her to one placed recipe's page in the version she was reading, under her recipes", () => {
    // arrange
    const link = new URL(
      ownRecipePath({
        placedRecipeId: PLACED_RECIPE_ID,
        versionNumber: 2,
        week: null,
      }),
      "https://evoa.fit",
    );

    // act
    const match = matchPath(
      `/client/${CLIENT_RECIPE_ROUTE_SEGMENT}`,
      link.pathname,
    );

    // assert
    expect(`${link.pathname}${link.search}`).toBe(
      `/client/recipes/${PLACED_RECIPE_ID}?version=2`,
    );
    expect(link.pathname.startsWith(`${CLIENT_RECIPES_PATH}/`)).toBe(true);
    expect(match?.params.placedRecipeId).toBe(PLACED_RECIPE_ID);
    expect(link.searchParams.get(OWN_RECIPE_QUERY.version)).toBe("2");
    expect(link.searchParams.get(OWN_RECIPE_QUERY.week)).toBeNull();
  });

  it("carries the week she was reading to a recipe's page, and URL-encodes the recipe", () => {
    // arrange
    const address = { versionNumber: 12, week: 3 };

    // act
    const link = ownRecipePath({ ...address, placedRecipeId: "a/b c" });

    // assert
    expect(link).toBe("/client/recipes/a%2Fb%20c?version=12&week=3");
    expect(
      new URLSearchParams(link.split("?")[1]).get(OWN_RECIPE_QUERY.week),
    ).toBe("3");
  });

  it("links her back to the Nutrition view of a day of her program, in the current week or the week given", () => {
    // arrange
    const day = "wed";

    // act
    const thisWeek = ownProgramNutritionPath({ week: null, day });
    const thirdWeek = ownProgramNutritionPath({ week: 3, day });

    // assert
    expect(thisWeek).toBe("/client/program?day=wed&view=nutrition");
    expect(thirdWeek).toBe("/client/program?week=3&day=wed&view=nutrition");
  });

  it("addresses the publication of a client's draft", () => {
    // arrange
    const address = programPublicationPath(CLIENT_ID);

    // act
    const match = matchPath(
      TRAINING_PROGRAMS_API_PATHS.programPublication,
      address,
    );

    // assert
    expect(address).toBe(`/api/coach/clients/${CLIENT_ID}/program/publication`);
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("addresses the discard of a client's draft", () => {
    // arrange
    const address = programDraftDiscardPath(CLIENT_ID);

    // act
    const match = matchPath(
      TRAINING_PROGRAMS_API_PATHS.programDraftDiscard,
      address,
    );

    // assert
    expect(address).toBe(
      `/api/coach/clients/${CLIENT_ID}/program/draft/discard`,
    );
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("addresses the start of a client's next version", () => {
    // arrange
    const address = programVersionStartPath(CLIENT_ID);

    // act
    const match = matchPath(
      TRAINING_PROGRAMS_API_PATHS.programVersionStart,
      address,
    );

    // assert
    expect(address).toBe(`/api/coach/clients/${CLIENT_ID}/program/versions`);
    expect(match?.params.clientId).toBe(CLIENT_ID);
  });

  it("addresses the coach's own formulas and one of them by its id, URL-encoded", () => {
    // arrange
    const formulaId = "5d6e7f80-9a0b-4c1d-8e2f-3a4b5c6d7e8f";

    // act
    const collection = ownFormulasPath();
    const address = ownFormulaPath(formulaId);
    const encoded = ownFormulaPath("a/b c");

    // assert
    expect(collection).toBe("/api/coach/resting-rate-formulas");
    expect(TRAINING_PROGRAMS_API_PATHS.ownFormulas).toBe(collection);
    expect(address).toBe(`/api/coach/resting-rate-formulas/${formulaId}`);
    expect(encoded).toBe("/api/coach/resting-rate-formulas/a%2Fb%20c");
    expect(
      matchPath(TRAINING_PROGRAMS_API_PATHS.ownFormula, address)?.params,
    ).toEqual({ formulaId });
  });

  it("places her program page under her portal", () => {
    // arrange
    const path = CLIENT_PROGRAM_PATH;

    // act
    const matches = matchPath("/client/program", path);

    // assert
    expect(path).toBe("/client/program");
    expect(matches).not.toBeNull();
  });

  it("addresses one of her exercise videos by both ids, each URL-encoded", () => {
    // arrange
    const plain = ownExerciseVideoPath("e1", "v1");

    // act
    const encoded = ownExerciseVideoPath("a/b", "c d");

    // assert
    expect(plain).toBe("/api/client/program/exercises/e1/video/v1");
    expect(encoded).toBe("/api/client/program/exercises/a%2Fb/video/c%20d");
  });

  it("addresses one of her recipe photos by both ids, each URL-encoded", () => {
    // arrange
    const plain = ownRecipePhotoPath("r1", "p1");

    // act
    const encoded = ownRecipePhotoPath("a/b", "c d");

    // assert
    expect(plain).toBe("/api/client/program/recipes/r1/photo/p1");
    expect(encoded).toBe("/api/client/program/recipes/a%2Fb/photo/c%20d");
    expect(
      matchPath(TRAINING_PROGRAMS_API_PATHS.ownRecipePhoto, plain)?.params,
    ).toEqual({ recipeId: "r1", photoId: "p1" });
  });

  it("addresses the dismissal of what changed in one of her versions by its number", () => {
    // arrange
    const versionNumber = 2;

    // act
    const address = ownWhatChangedDismissalPath(versionNumber);

    // assert
    expect(address).toBe(
      "/api/client/program/versions/2/what-changed-dismissal",
    );
    expect(
      matchPath(TRAINING_PROGRAMS_API_PATHS.ownWhatChangedDismissal, address)
        ?.params.version,
    ).toBe("2");
  });

  it("addresses her recipe swaps on one of her versions by its number", () => {
    // arrange
    const versionNumber = 2;

    // act
    const address = ownRecipeSwapPath(versionNumber);

    // assert
    expect(address).toBe("/api/client/program/versions/2/recipe-swaps");
    expect(
      matchPath(TRAINING_PROGRAMS_API_PATHS.ownRecipeSwap, address)?.params
        .version,
    ).toBe("2");
  });

  it("knows the dismissal of any version, whatever stands in front of it, and nothing else", () => {
    // arrange
    const paths = [
      "/api/client/program/versions/12/what-changed-dismissal",
      "/base/api/client/program/versions/2/what-changed-dismissal",
      "/api/client/program/exercises/e1/video/v1",
      undefined,
    ];

    // act
    const known = paths.map(isOwnWhatChangedDismissalPath);

    // assert
    expect(known).toEqual([true, true, false, false]);
  });
});
