import { describe, expect, it } from "vitest";

import { carriedLibraryPath, libraryReturnState } from "./library-return-state";

const PATHS = { fallback: "/library?tab=second", library: "/library" };

describe("a library's address carried to its editor", () => {
  it("leads back to the library with the search it was left on", () => {
    // arrange
    const state = libraryReturnState("?type=cardio&page=2");

    // act
    const path = carriedLibraryPath(state, PATHS);

    // assert
    expect(path).toBe("/library?type=cardio&page=2");
  });

  it.each([
    ["no state", null],
    ["a state that is not an object", "?type=cardio"],
    ["a state without the library", { from: "elsewhere" }],
    ["a library that is not a search", { library: "https://example.com" }],
    ["a library that is not text", { library: 2 }],
    ["a library left with no search", libraryReturnState("")],
  ])("leads to the fallback from %s", (_case, state) => {
    // arrange, act
    const path = carriedLibraryPath(state, PATHS);

    // assert
    expect(path).toBe(PATHS.fallback);
  });
});
