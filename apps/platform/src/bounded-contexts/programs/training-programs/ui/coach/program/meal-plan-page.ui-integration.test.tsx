// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  WEEKDAY_LABELS,
  WEEKDAYS,
  type MealPlan,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { stubBrowserApis } from "~test-support/program-session-harness";

import { MealPlanPage } from "./meal-plan-page";

const THREE_MEALS: MealPlan = {
  meals: [
    { id: "meal-1", name: "Breakfast", time: "08:00" },
    { id: "meal-2", name: "Lunch", time: "12:30" },
    { id: "meal-3", name: "Dinner", time: "19:30" },
  ],
};

const CLOSED_PANEL = {
  open: false,
  onToggle: () => {},
  button: createRef<HTMLButtonElement>(),
};

function week(): HTMLElement {
  return screen.getByRole("table");
}

function layOutWeek({ card, content }: { card: number; content: number }) {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(card);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(content);
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the week of meals", () => {
  it("heads one column per meal with its name and time, in time order", () => {
    // arrange, act
    render(<MealPlanPage mealPlan={THREE_MEALS} mealsPanel={CLOSED_PANEL} />);

    // assert
    const headers = within(week()).getAllByRole("columnheader");
    expect(headers).toHaveLength(4);
    expect(headers[0]).toHaveAccessibleName("Day");
    expect(headers[1]).toHaveAccessibleName("Breakfast 08:00");
    expect(headers[2]).toHaveAccessibleName("Lunch 12:30");
    expect(headers[3]).toHaveAccessibleName("Dinner 19:30");
  });

  it("has a row for each day, Monday to Sunday", () => {
    // arrange, act
    render(<MealPlanPage mealPlan={THREE_MEALS} mealsPanel={CLOSED_PANEL} />);

    // assert
    const days = within(week()).getAllByRole("rowheader");
    expect(days).toHaveLength(WEEKDAYS.length);
    WEEKDAYS.forEach((weekday, index) =>
      expect(days[index]).toHaveAccessibleName(WEEKDAY_LABELS[weekday]),
    );
  });

  it("offers nothing to press in the week", () => {
    // arrange, act
    render(<MealPlanPage mealPlan={THREE_MEALS} mealsPanel={CLOSED_PANEL} />);

    // assert
    expect(within(week()).queryByRole("button")).not.toBeInTheDocument();
    expect(within(week()).queryByRole("link")).not.toBeInTheDocument();
    for (const cell of within(week()).getAllByRole("cell")) {
      expect(cell).toBeEmptyDOMElement();
      expect(cell).not.toHaveAttribute("tabindex");
    }
  });

  it("is a named place the keyboard can scroll while it is wider than its card", () => {
    // arrange
    layOutWeek({ card: 360, content: 472 });

    // act
    render(<MealPlanPage mealPlan={THREE_MEALS} mealsPanel={CLOSED_PANEL} />);

    // assert
    const region = screen.getByRole("region", { name: "Week of meals" });
    expect(region).toContainElement(week());
    expect(region).toHaveAttribute("tabindex", "0");
  });

  it("is no stop for the keyboard while it fits its card", () => {
    // arrange
    layOutWeek({ card: 960, content: 960 });

    // act
    render(<MealPlanPage mealPlan={THREE_MEALS} mealsPanel={CLOSED_PANEL} />);

    // assert
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(week().parentElement).not.toHaveAttribute("tabindex");
  });
});
