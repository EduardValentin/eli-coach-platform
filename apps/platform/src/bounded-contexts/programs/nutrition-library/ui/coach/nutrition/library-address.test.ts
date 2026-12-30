import { describe, expect, it } from "vitest";

import {
  COACH_NUTRITION_PATH,
  COACH_RECIPES_PATH,
  foodEditorPath,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";

import {
  libraryReturnPath,
  libraryReturnState,
  returnPathAfterSave,
} from "./library-address";

const LIBRARY_SEARCH = "?tab=recipes&calories=200";
const LIBRARY_PATH = `${COACH_NUTRITION_PATH}${LIBRARY_SEARCH}`;
const FOOD_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

describe("the library's address carried into an editor", () => {
  it("returns to the library with the search she left it on", () => {
    // arrange
    const state = libraryReturnState(LIBRARY_SEARCH);

    // act
    const path = libraryReturnPath(state, COACH_NUTRITION_PATH);

    // assert
    expect(path).toBe("/coach/nutrition?tab=recipes&calories=200");
  });

  it.each([
    ["no state", null],
    ["a state without the library", {}],
    ["a library that is not a search", { library: "evil" }],
    ["a library left with no search", libraryReturnState("")],
  ])("returns to the editor's own tab from %s", (_case, state) => {
    // arrange, act
    const path = libraryReturnPath(state, COACH_RECIPES_PATH);

    // assert
    expect(path).toBe(COACH_RECIPES_PATH);
  });

  it.each([COACH_NUTRITION_PATH, COACH_RECIPES_PATH])(
    "lands a save that redirects to %s on the view she came from",
    (redirectTo) => {
      // arrange, act
      const path = returnPathAfterSave(redirectTo, LIBRARY_PATH);

      // assert
      expect(path).toBe(LIBRARY_PATH);
    },
  );

  it("follows a save that redirects anywhere else as it is", () => {
    // arrange
    const elsewhere = foodEditorPath(FOOD_ID);

    // act
    const path = returnPathAfterSave(elsewhere, LIBRARY_PATH);

    // assert
    expect(path).toBe(elsewhere);
  });
});
