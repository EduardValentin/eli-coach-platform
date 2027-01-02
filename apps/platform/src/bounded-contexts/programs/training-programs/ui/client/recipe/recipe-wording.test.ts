import { describe, expect, it } from "vitest";

import { recipeMeta, servingsText } from "./recipe-wording";

describe("servingsText", () => {
  it.each([
    [1, "1 serving"],
    [2, "2 servings"],
    [1.5, "1.5 servings"],
    [0.25, "0.25 servings"],
  ])("words %d as %s", (servings, text) => {
    expect(servingsText(servings)).toBe(text);
  });
});

describe("recipeMeta", () => {
  const LUNCH = {
    weekday: "mon",
    mealName: "Lunch",
    servings: 1,
    minutes: 35,
  } as const;

  it("places the recipe in its weekday and meal, and gives its servings and time", () => {
    expect(recipeMeta(LUNCH)).toEqual({
      place: "Monday · Lunch",
      amount: "1 serving · 35 min",
    });
  });

  it("gives servings alone for a recipe without a time", () => {
    expect(recipeMeta({ ...LUNCH, minutes: 0 }).amount).toBe("1 serving");
  });
});
