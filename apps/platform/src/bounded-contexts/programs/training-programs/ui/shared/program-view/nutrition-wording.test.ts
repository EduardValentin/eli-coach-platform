import { describe, expect, it } from "vitest";

import type {
  DayNutritionItem,
  NutritionItem,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  formatCalories,
  gramsText,
  itemDetail,
  mealsHeading,
  targetsHeading,
} from "./nutrition-wording";
import type { WeekDay } from "./week-view";

const MONDAY: WeekDay = { weekday: "mon", plan: { kind: "rest" } };
const TODAY: WeekDay = { ...MONDAY, isToday: true };
const SOUP: NutritionItem = {
  id: "item-soup",
  kind: "recipe",
  name: "Tomato soup",
  icon: "soup",
  minutes: 35,
  calories: 320,
  alternatives: [],
};

describe("the headings of a day's nutrition", () => {
  it("name today", () => {
    expect(targetsHeading(TODAY)).toBe("Today's targets");
    expect(mealsHeading(TODAY)).toBe("Today's meals");
  });

  it.each([
    ["mon", "Monday"],
    ["wed", "Wednesday"],
    ["sun", "Sunday"],
  ] as const)("name another day, %s, in full", (weekday, name) => {
    const day = { ...MONDAY, weekday };

    expect(targetsHeading(day)).toBe(`${name}'s targets`);
    expect(mealsHeading(day)).toBe(`${name}'s meals`);
  });
});

describe("an item's detail", () => {
  it("is a recipe's time", () => {
    expect(itemDetail(SOUP)).toBe("35 min");
  });

  it("is absent for a recipe without a time", () => {
    expect(itemDetail({ ...SOUP, minutes: 0 })).toBeNull();
  });

  it("is a food's amount", () => {
    expect(
      itemDetail({
        kind: "food",
        name: "Apple",
        icon: "apple",
        grams: 92,
        calories: 48,
      }),
    ).toBe("92 g");
  });
});

describe("the detail of a recipe she swapped to", () => {
  const SWAPPED: DayNutritionItem = {
    ...SOUP,
    swappedFrom: { placedRecipeId: "item-stew", name: "Stew", calories: 410 },
  };

  it("is its time and Swapped", () => {
    expect(itemDetail(SWAPPED)).toBe("35 min · Swapped");
  });

  it("is Swapped alone for a recipe without a time", () => {
    expect(itemDetail({ ...SWAPPED, minutes: 0 })).toBe("Swapped");
  });

  it("says nothing of a swap for a recipe she did not swap", () => {
    expect(itemDetail({ ...SOUP, swappedFrom: null })).toBe("35 min");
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

  it("writes a macro's grams without a space", () => {
    expect(gramsText(176)).toBe("176g");
  });
});
