import { describe, expect, it } from "vitest";

import { allergenNamesOf, clientAllergensText } from "./client-allergens-text";

describe("allergenNamesOf", () => {
  it("names her listed allergens first, then her own words", () => {
    // arrange
    const allergens = {
      known: ["tree-nuts" as const],
      inOwnWords: ["kiwi"],
    };

    // act
    const names = allergenNamesOf(allergens);

    // assert
    expect(names).toEqual(["Tree nuts", "kiwi"]);
  });

  it("keeps no allergies apart from allergens never asked", () => {
    // arrange, act
    const none = allergenNamesOf({ known: [], inOwnWords: [] });
    const notAsked = allergenNamesOf(null);

    // assert
    expect(none).toEqual([]);
    expect(notAsked).toBeNull();
  });
});

describe("clientAllergensText", () => {
  it.each([
    [null, "Not asked yet"],
    [[], "No allergies"],
    [["Tree nuts", "kiwi"], "Tree nuts, kiwi"],
  ])("reads %o as %s", (names, text) => {
    // arrange, act
    const reading = clientAllergensText(names);

    // assert
    expect(reading).toBe(text);
  });
});
