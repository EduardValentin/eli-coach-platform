// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { NutritionDayScreen } from "./nutrition-day-screen";

afterEach(() => {
  cleanup();
});

function renderScreen() {
  render(<NutritionDayScreen />);
  return screen.getByTestId("nutrition-day-screen");
}

const textsOf = (root: HTMLElement, prefix: string) =>
  Array.from(root.querySelectorAll(`[data-testid^="${prefix}"]`)).map(
    (element) => element.textContent,
  );

describe("NutritionDayScreen", () => {
  it("heads the day with its title and a shopping list mark that is not a control", () => {
    // arrange
    const day = renderScreen();

    // act
    const mark = within(day).getByTestId("nutrition-day-shopping-list");

    // assert
    expect(day).toHaveTextContent("My nutrition");
    expect([mark.tagName, mark.textContent]).toEqual(["SPAN", "Shopping list"]);
    expect(
      day.querySelectorAll(
        'a, button, input, select, textarea, [tabindex], [role="button"], h1, h2, h3, h4, h5, h6, img',
      ),
    ).toHaveLength(0);
  });

  it("shows the week with the 17th marked", () => {
    // arrange
    const day = renderScreen();

    // act
    const markedCells = Array.from(
      day.querySelectorAll('[aria-current="date"]'),
    ).map((cell) => cell.textContent);

    // assert
    expect(textsOf(day, "nutrition-day-cell-")).toEqual([
      "M14",
      "T15",
      "W16",
      "T17",
      "F18",
      "S19",
      "S20",
    ]);
    expect(markedCells).toEqual(["T17"]);
  });

  it("shows the daily target and a macro split whose parts add up to the whole", () => {
    // arrange
    const day = renderScreen();

    // act
    const segmentGrowth = Array.from(
      day.querySelectorAll<HTMLElement>(
        '[data-testid^="nutrition-day-split-"]',
      ),
    ).map((segment) => segment.style.flexGrow);

    // assert
    expect(within(day).getByTestId("nutrition-day-target")).toHaveTextContent(
      "Daily target1,800kcal/day",
    );
    expect(textsOf(day, "nutrition-day-macro-")).toEqual([
      "Protein 30%",
      "Carbs 50%",
      "Fat 20%",
    ]);
    expect(segmentGrowth).toEqual(["30", "50", "20"]);
  });

  it("shows three meals whose calories add up to the daily target, each with a swap mark", () => {
    // arrange
    const day = renderScreen();

    // act
    const meals = textsOf(day, "nutrition-day-meal-");
    const swapMarks = Array.from(
      day.querySelectorAll('[data-testid^="nutrition-day-swap-"]'),
    ).map((mark) => [mark.tagName, mark.textContent]);

    // assert
    expect(meals).toEqual([
      "BreakfastSwapGreek yogurt bowl480 kcal10 min",
      "LunchSwapWarm quinoa bowl620 kcal20 min",
      "DinnerSwapLemon ginger salmon700 kcal25 min",
    ]);
    expect(
      meals.reduce(
        (sum, meal) => sum + Number(/(\d+) kcal/.exec(meal ?? "")?.[1]),
        0,
      ),
    ).toBe(1800);
    expect(swapMarks).toEqual([
      ["SPAN", "Swap"],
      ["SPAN", "Swap"],
      ["SPAN", "Swap"],
    ]);
  });

  it("leaves out what a visitor does not need", () => {
    // arrange
    const day = renderScreen();

    // act
    const text = day.textContent;

    // assert
    expect(text).not.toMatch(
      /BMR|Recipes this week|Today|April|phase|menstrual|follicular|ovulatory|luteal/i,
    );
    expect(text).not.toMatch(/\d\s*\/\s*\d/);
    expect(text).not.toMatch(/\d\s?g\b/);
  });
});
