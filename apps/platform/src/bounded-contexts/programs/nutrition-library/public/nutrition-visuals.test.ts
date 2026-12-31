import { Soup, Utensils, UtensilsCrossed, Wheat } from "lucide-react";
import { describe, expect, it } from "vitest";

import { foodGlyphOf, recipeGlyphOf } from "./nutrition-visuals";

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
