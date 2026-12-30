import { describe, expect, it } from "vitest";

import {
  formatFormulaNumber,
  formulaInWords,
  parseFormulaNumber,
} from "./formula-numbers";

describe("parseFormulaNumber", () => {
  it.each([
    ["10", 10],
    [" -4 ", -4],
    ["−4", -4],
    ["6,25", 6.25],
    ["6.25", 6.25],
    ["-0", 0],
    ["0", 0],
    ["-10000.00", -10000],
    ["6.255", 6.255],
  ])("reads %j as %d", (text, expected) => {
    // arrange, act
    const number = parseFormulaNumber(text);

    // assert
    expect(number).toBe(expected);
  });

  it.each(["", "-", "abc", "1e3", "1,000", "--4", "4-"])(
    "does not read %j as a number",
    (text) => {
      // arrange, act
      const number = parseFormulaNumber(text);

      // assert
      expect(number).toBeNull();
    },
  );
});

describe("formatFormulaNumber", () => {
  it.each([
    [10, "10"],
    [6.25, "6.25"],
    [-4, "-4"],
    [6.5, "6.5"],
  ])("writes %d as %j", (value, expected) => {
    // arrange, act
    const text = formatFormulaNumber(value);

    // assert
    expect(text).toBe(expected);
  });
});

describe("formulaInWords", () => {
  it.each([
    [[10, 6, -4, -150], "10 × weight + 6 × height − 4 × age − 150"],
    [[-1, 0, 2.5, 0], "-1 × weight + 0 × height + 2.5 × age + 0"],
  ] as const)("writes %j as %j", (numbers, expected) => {
    // arrange
    const [weightMultiplier, heightMultiplier, ageMultiplier, constant] =
      numbers;

    // act
    const words = formulaInWords({
      weightMultiplier,
      heightMultiplier,
      ageMultiplier,
      constant,
    });

    // assert
    expect(words).toBe(expected);
  });
});
