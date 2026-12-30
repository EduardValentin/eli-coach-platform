import { describe, expect, it } from "vitest";

import {
  formatCalorieChange,
  formatCalories,
  formatPercent,
  parseAdjustment,
  parseCalorieChange,
  parseCalories,
  parseShare,
} from "./target-figures";

describe("parseCalories", () => {
  it.each([
    ["2,160", 2160],
    ["2160", 2160],
    [" 2160 ", 2160],
    ["1", 1],
    ["9,999", 9999],
  ])("reads %j as %d", (text, amount) => {
    expect(parseCalories(text)).toEqual({ amount });
  });

  it.each(["", " "])("reads %j as no calories", (text) => {
    expect(parseCalories(text)).toEqual({ amount: null });
  });

  it.each(["abc", "0", "10000", "12.5", "2,16", "-5"])(
    "does not read %j",
    (text) => {
      expect(parseCalories(text)).toBeNull();
    },
  );
});

describe("parseAdjustment", () => {
  it.each([
    ["9.5", 9.5],
    ["9,5", 9.5],
    ["9.88", 9.88],
    ["0", 0],
    ["120", 120],
  ])("reads %j as %d", (text, amount) => {
    expect(parseAdjustment(text)).toEqual({ amount });
  });

  it.each(["", " "])("reads %j as no adjustment", (text) => {
    expect(parseAdjustment(text)).toEqual({ amount: null });
  });

  it.each(["9.888", "-5", "abc", "9."])("does not read %j", (text) => {
    expect(parseAdjustment(text)).toBeNull();
  });
});

describe("parseCalorieChange", () => {
  it.each([
    ["180", 180],
    ["+180", 180],
    [" 180 ", 180],
    ["-150", -150],
    ["−150", -150],
    ["+1,200", 1200],
    ["-1,200", -1200],
    ["0", 0],
    ["-0", 0],
    ["−0", 0],
    ["", 0],
    [" ", 0],
  ])("reads %j as %d", (text, kcal) => {
    expect(parseCalorieChange(text)).toBe(kcal);
  });

  it.each(["1.5", "abc", "+-5", "1,20", "+", "- 5"])(
    "does not read %j",
    (text) => {
      expect(parseCalorieChange(text)).toBeNull();
    },
  );
});

describe("parseShare", () => {
  it.each([
    ["0", 0],
    [" 25 ", 25],
    ["100", 100],
  ])("reads %j as %d", (text, share) => {
    expect(parseShare(text)).toBe(share);
  });

  it.each(["", "33.5", "101", "-5", "abc"])("does not read %j", (text) => {
    expect(parseShare(text)).toBeNull();
  });
});

describe("the figures as text", () => {
  it.each([
    [2160, "2,160"],
    [900, "900"],
    [null, ""],
  ])("writes %j kcal as %j", (kcal, text) => {
    expect(formatCalories(kcal)).toBe(text);
  });

  it.each([
    [180, "+180"],
    [-150, "-150"],
    [0, "0"],
    [1200, "+1,200"],
    [-1200, "-1,200"],
  ])("writes a change of %d kcal as %j", (kcal, text) => {
    expect(formatCalorieChange(kcal)).toBe(text);
  });

  it.each([
    [-10, "10"],
    [7.53, "7.53"],
    [-9.5, "9.5"],
    [0, "0"],
    [null, ""],
  ])("writes %j percent as %j", (percent, text) => {
    expect(formatPercent(percent)).toBe(text);
  });
});
