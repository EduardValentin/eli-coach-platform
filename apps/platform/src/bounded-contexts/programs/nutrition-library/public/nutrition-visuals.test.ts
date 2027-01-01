import { Soup, Utensils, UtensilsCrossed, Wheat } from "lucide-react";
import { describe, expect, it } from "vitest";

import {
  FOOD_ICONS,
  RECIPE_ICONS,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";

import {
  foodGlyphOf,
  foodTintOf,
  recipeGlyphOf,
  recipeTintOf,
} from "./nutrition-visuals";

describe("foodGlyphOf", () => {
  it("answers the glyph of a food icon the library knows", () => {
    expect(foodGlyphOf("grain")).toBe(Wheat);
  });

  it.each(["retired-icon", "", "constructor"])(
    "answers the neutral glyph for %o, which names no food icon",
    (icon) => {
      expect(foodGlyphOf(icon)).toBe(Utensils);
    },
  );
});

describe("recipeGlyphOf", () => {
  it("answers the glyph of a recipe icon the library knows", () => {
    expect(recipeGlyphOf("soup")).toBe(Soup);
  });

  it("answers the neutral glyph for a recipe without an icon", () => {
    expect(recipeGlyphOf(null)).toBe(UtensilsCrossed);
  });

  it.each(["retired-icon", "", "constructor"])(
    "answers the neutral glyph for %o, which names no recipe icon",
    (icon) => {
      expect(recipeGlyphOf(icon)).toBe(UtensilsCrossed);
    },
  );
});

describe("foodTintOf", () => {
  it("answers the tint of every food icon the library knows", () => {
    const tints = Object.fromEntries(
      FOOD_ICONS.map((icon) => [icon, foodTintOf(icon)]),
    );

    expect(tints).toEqual({
      dairy: "amber",
      grain: "amber",
      bread: "amber",
      sandwich: "amber",
      nut: "amber",
      oil: "amber",
      chocolate: "amber",
      candy: "amber",
      "ice-cream": "amber",
      cake: "amber",
      soup: "amber",
      drink: "amber",
      egg: "teal",
      poultry: "teal",
      meat: "teal",
      fish: "teal",
      ham: "teal",
      "root-veg": "teal",
      leafy: "teal",
      veg: "teal",
      herb: "teal",
      apple: "teal",
      banana: "teal",
      citrus: "teal",
      cherry: "teal",
      grape: "teal",
      legume: "teal",
      other: "teal",
    });
  });

  it.each(["retired-icon", "", "constructor"])(
    "answers teal for %o, which names no food icon",
    (icon) => {
      expect(foodTintOf(icon)).toBe("teal");
    },
  );
});

describe("recipeTintOf", () => {
  it("answers the tint of every recipe icon the library knows", () => {
    const tints = Object.fromEntries(
      RECIPE_ICONS.map((icon) => [icon, recipeTintOf(icon)]),
    );

    expect(tints).toEqual({
      soup: "amber",
      sandwich: "amber",
      pizza: "amber",
      pastry: "amber",
      cake: "amber",
      "ice-cream": "amber",
      cookie: "amber",
      donut: "amber",
      coffee: "amber",
      smoothie: "amber",
      salad: "teal",
      steak: "teal",
      poultry: "teal",
      fish: "teal",
      eggs: "teal",
      pot: "teal",
      meal: "teal",
    });
  });

  it("answers teal for a recipe without an icon", () => {
    expect(recipeTintOf(null)).toBe("teal");
  });

  it.each(["retired-icon", "", "constructor"])(
    "answers teal for %o, which names no recipe icon",
    (icon) => {
      expect(recipeTintOf(icon)).toBe("teal");
    },
  );
});
