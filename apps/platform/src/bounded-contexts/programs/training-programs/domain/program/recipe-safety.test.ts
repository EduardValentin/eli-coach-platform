import { describe, expect, it } from "vitest";

import { RecipeSafety } from "./recipe-safety";

const rice = { name: "Rice", allergens: [] };
const tahini = { name: "Tahini", allergens: ["sesame"] };
const yoghurt = { name: "Yoghurt", allergens: ["milk"] };
const stock = { name: "Chicken stock", allergens: null };

const safe = { allergens: [], uncheckedFoods: [] };

describe("RecipeSafety.of", () => {
  it.each(["not-asked", "none"] as const)(
    "finds nothing when allergies are %s",
    (status) => {
      expect(
        RecipeSafety.of({ status }, [rice, tahini, yoghurt, stock]),
      ).toEqual(safe);
    },
  );

  it("lists each held allergen once, in the client's order", () => {
    expect(
      RecipeSafety.of(
        { status: "recorded", known: ["milk", "sesame"], inOwnWords: [] },
        [tahini, yoghurt, yoghurt],
      ),
    ).toEqual({ allergens: ["milk", "sesame"], uncheckedFoods: [] });
  });

  it("lists each food without allergen data once", () => {
    expect(
      RecipeSafety.of(
        { status: "recorded", known: ["sesame"], inOwnWords: [] },
        [rice, stock, stock],
      ),
    ).toEqual({ allergens: [], uncheckedFoods: ["Chicken stock"] });
  });

  it("reports allergens and unchecked foods together", () => {
    expect(
      RecipeSafety.of(
        { status: "recorded", known: ["sesame"], inOwnWords: [] },
        [tahini, stock],
      ),
    ).toEqual({ allergens: ["sesame"], uncheckedFoods: ["Chicken stock"] });
  });

  it("still reports unchecked foods when no known allergen is listed", () => {
    const client = { status: "recorded" as const, known: [], inOwnWords: [] };

    expect(RecipeSafety.of(client, [stock])).toEqual({
      allergens: [],
      uncheckedFoods: ["Chicken stock"],
    });
    expect(RecipeSafety.of(client, [rice, yoghurt])).toEqual(safe);
  });

  it("finds nothing when no food holds a known allergen", () => {
    expect(
      RecipeSafety.of(
        { status: "recorded", known: ["sesame"], inOwnWords: [] },
        [yoghurt],
      ),
    ).toEqual(safe);
  });
});

describe("RecipeSafety.isSafe", () => {
  it("is true only for an empty finding", () => {
    expect(RecipeSafety.isSafe(safe)).toBe(true);
    expect(
      RecipeSafety.isSafe({ allergens: ["milk"], uncheckedFoods: [] }),
    ).toBe(false);
    expect(
      RecipeSafety.isSafe({
        allergens: [],
        uncheckedFoods: ["Chicken stock"],
      }),
    ).toBe(false);
  });
});
