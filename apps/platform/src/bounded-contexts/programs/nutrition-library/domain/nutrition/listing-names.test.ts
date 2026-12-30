import { describe, expect, it } from "vitest";

import { compareNames, nameMatchesSearch } from "./listing-names";

describe("nameMatchesSearch", () => {
  it.each([
    ["Brânză de vaci", "branza"],
    ["Branza", "BRÂN"],
    ["Oats", "  oat "],
    ["Oats", ""],
    ["Oats", "   "],
  ])("finds %j when searching %j", (name, query) => {
    expect(nameMatchesSearch(name, query)).toBe(true);
  });

  it("finds a name whether its accents are combined or precomposed", () => {
    const combining = "Bra\u0302nza\u0306";
    const precomposed = "br\u00e2nz\u0103";

    expect(nameMatchesSearch(combining, precomposed)).toBe(true);
    expect(nameMatchesSearch(precomposed, combining)).toBe(true);
  });

  it("leaves out a name that does not contain the search", () => {
    expect(nameMatchesSearch("Oats", "rice")).toBe(false);
  });
});

describe("compareNames", () => {
  it("orders names alphabetically whatever their case", () => {
    expect(compareNames("apple", "Banana")).toBeLessThan(0);
  });

  it("treats names that differ only by case and accents as equal", () => {
    expect(compareNames("Éclair", "eclair")).toBe(0);
  });
});
