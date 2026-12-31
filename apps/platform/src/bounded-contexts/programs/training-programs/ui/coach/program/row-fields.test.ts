import { describe, expect, it } from "vitest";

import {
  parseCount,
  parseGrams,
  parseRange,
  parseRest,
  parseRir,
  parseServings,
  parseWeight,
  SERVINGS_PROBLEM,
} from "./row-fields";

describe("row fields", () => {
  it("parses a range typed with a hyphen, an en dash or a single number", () => {
    // arrange
    const typed = ["6-10", "6–10", "8", " 6 - 10 "];

    // act
    const ranges = typed.map(parseRange);

    // assert
    expect(ranges).toEqual([
      { min: 6, max: 10 },
      { min: 6, max: 10 },
      { min: 8, max: 8 },
      { min: 6, max: 10 },
    ]);
  });

  it("refuses a range that is not a number or runs backwards", () => {
    // arrange
    const typed = ["", "abc", "10-6", "6-", "-1"];

    // act
    const ranges = typed.map(parseRange);

    // assert
    expect(ranges).toEqual([null, null, null, null, null]);
  });

  it("parses a count that is a positive whole number", () => {
    // arrange
    const typed = ["3", " 12 ", "0", "", "2.5", "-1", "abc"];

    // act
    const counts = typed.map(parseCount);

    // assert
    expect(counts).toEqual([3, 12, null, null, null, null, null]);
  });

  it("parses grams that are whole, from 1 to 99,999", () => {
    // arrange
    const typed = ["1", " 150 ", "99999", "", "0", "1.5", "100000"];

    // act
    const grams = typed.map(parseGrams);

    // assert
    expect(grams).toEqual([1, 150, 99_999, null, null, null, null]);
  });

  it("parses servings from 0.1 to 20, with a comma or a point", () => {
    // arrange
    const typed = ["1", "1.5", "1,25", "0.1", "20", " 2 "];

    // act
    const servings = typed.map(parseServings);

    // assert
    expect(servings).toEqual([1, 1.5, 1.25, 0.1, 20, 2]);
  });

  it.each(["", "0", "0.", "0.09", "20.1", "1.234", "-1", "abc"])(
    'refuses "%s" as servings',
    (typed) => {
      // arrange, act, assert
      expect(parseServings(typed)).toBeNull();
    },
  );

  it("names the servings limits in the message", () => {
    // arrange, act, assert
    expect(SERVINGS_PROBLEM).toBe(
      "Enter servings from 0.1 to 20, with up to two decimals",
    );
  });

  it("parses rest typed as m:ss or as plain seconds, zero included", () => {
    // arrange
    const typed = ["2:30", "150", "90", "90 s", "45 s", "1:30", "0"];

    // act
    const seconds = typed.map(parseRest);

    // assert
    expect(seconds).toEqual([150, 150, 90, 90, 45, 90, 0]);
  });

  it("refuses rest that is not seconds or m:ss", () => {
    // arrange
    const typed = ["", "abc", "soon", "2:3", "1:75", "-5"];

    // act
    const seconds = typed.map(parseRest);

    // assert
    expect(seconds).toEqual([null, null, null, null, null, null]);
  });

  it("reads one whole number from 0 to 10 for RIR and refuses anything else", () => {
    // arrange
    const typed = [
      "2",
      "0",
      "10",
      "11",
      "99999999999999999999",
      "2.5",
      "-1",
      "two",
      "",
    ];

    // act
    const rirs = typed.map(parseRir);

    // assert
    expect(rirs).toEqual([2, 0, 10, null, null, null, null, null, null]);
  });

  it("reads a weight in kg with a comma or a point, gives an empty field back and refuses anything else", () => {
    // arrange
    const typed = [
      "60,5",
      "60.5",
      " 60 ",
      "",
      "  ",
      "0",
      "-5",
      "60kg",
      "abc",
      "1e3",
      "0x10",
      "1.2.3",
      "60,5,5",
    ];

    // act
    const weights = typed.map(parseWeight);

    // assert
    expect(weights).toEqual([
      60.5,
      60.5,
      60,
      undefined,
      undefined,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});
