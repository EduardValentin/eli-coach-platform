import { describe, expect, it } from "vitest";

import {
  ALLERGEN_NAMES,
  ALLERGENS,
  clientAllergensNamed,
  type ClientAllergens,
} from "./index";

const NONE: ClientAllergens = { known: [], inOwnWords: [] };

describe("clientAllergensNamed", () => {
  it("keeps the allergens she picked from the list apart from her own words", () => {
    // act
    const allergens = clientAllergensNamed(["Peanuts", "Tree nuts", "kiwi"]);

    // assert
    expect(allergens).toEqual({
      known: ["peanuts", "tree-nuts"],
      inOwnWords: ["kiwi"],
    });
  });

  it("takes a listed name in any casing as that allergen, once", () => {
    // act
    const allergens = clientAllergensNamed([" MILK ", "Milk"]);

    // assert
    expect(allergens).toEqual({ known: ["milk"], inOwnWords: [] });
  });

  it("holds her own words once, as first written, and drops a blank entry", () => {
    // act
    const allergens = clientAllergensNamed(["Kiwi", " kiwi", "  "]);

    // assert
    expect(allergens).toEqual({ known: [], inOwnWords: ["Kiwi"] });
  });

  it("names none when she gave no entry", () => {
    // act
    const allergens = clientAllergensNamed([]);

    // assert
    expect(allergens).toEqual(NONE);
  });

  it("leaves a related word in her own words", () => {
    // act
    const allergens = clientAllergensNamed(["lactose"]);

    // assert
    expect(allergens).toEqual({ known: [], inOwnWords: ["lactose"] });
  });

  it("lists the allergens she picked in the list's order", () => {
    // act
    const allergens = clientAllergensNamed(["Milk", "kiwi", "Gluten"]);

    // assert
    expect(allergens).toEqual({
      known: ["gluten", "milk"],
      inOwnWords: ["kiwi"],
    });
  });

  it("names every allergen of the list", () => {
    // act
    const allergens = clientAllergensNamed(
      ALLERGENS.map((allergen) => ALLERGEN_NAMES[allergen]),
    );

    // assert
    expect(allergens).toEqual({ known: [...ALLERGENS], inOwnWords: [] });
  });
});
