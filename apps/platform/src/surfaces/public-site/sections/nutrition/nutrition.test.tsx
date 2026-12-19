// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { afterEach, describe, expect, it } from "vitest";

import { PublicNutrition } from "./nutrition";

afterEach(() => {
  cleanup();
});

const LEAD_INS = [
  "Simple, flexible meals.",
  "Easy recipes.",
  "Calories and macros made for you.",
  "More than a plan.",
  "A plan that adapts.",
] as const;

function renderedPhone(container: HTMLElement) {
  return container.querySelector(
    '[data-testid="app-preview-phone"]',
  ) as HTMLElement;
}

describe("PublicNutrition", () => {
  it("is a region labelled by its heading", () => {
    // arrange
    // act
    render(<PublicNutrition />);

    // assert
    const section = screen.getByRole("region", {
      name: "Eating in tune with your body.",
    });

    expect(
      within(section).getByRole("heading", {
        level: 2,
        name: "Eating in tune with your body.",
      }),
    ).toBeInTheDocument();
  });

  it("shows 'What you get' as a heading above the list", () => {
    // arrange
    // act
    render(<PublicNutrition />);

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "What you get" }),
    ).toBeInTheDocument();
  });

  it("lists exactly the five things the client gets, in order", () => {
    // arrange
    // act
    render(<PublicNutrition />);

    // assert
    const items = within(screen.getByRole("list")).getAllByRole("listitem");

    expect(items).toHaveLength(LEAD_INS.length);
    items.forEach((item, index) => {
      expect(item.textContent?.startsWith(LEAD_INS[index])).toBe(true);
    });
  });

  it("puts the lead-in sentence of each item in bold", () => {
    // arrange
    // act
    render(<PublicNutrition />);

    // assert
    const items = within(screen.getByRole("list")).getAllByRole("listitem");

    items.forEach((item, index) => {
      expect(item.querySelector("strong")).toHaveTextContent(LEAD_INS[index]);
    });
  });

  it("shows the phone as decoration, hidden from assistive technology", () => {
    // arrange
    // act
    const { container } = render(<PublicNutrition />);

    // assert
    expect(
      within(renderedPhone(container)).getByTestId("app-preview-phone-frame"),
    ).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getAllByRole("heading")).toHaveLength(2);
  });

  it("draws no control, heading or bubble in or around the phone", () => {
    // arrange
    // act
    const { container } = render(<PublicNutrition />);

    // assert
    expect(
      renderedPhone(container).querySelectorAll(
        'a, button, input, select, textarea, [tabindex], [role="button"], h1, h2, h3, h4, h5, h6, img',
      ),
    ).toHaveLength(0);
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.queryByRole("group", { name: "App capabilities" }),
    ).toBeNull();
  });

  it("shows the shared nutrition day in the phone", () => {
    // arrange
    const { container } = render(<PublicNutrition />);

    // act
    const day = within(renderedPhone(container)).getByTestId(
      "nutrition-day-screen",
    );

    // assert
    expect(day).toHaveTextContent("My nutrition");
    expect(day).toHaveTextContent("1,800");
    expect(day).toHaveTextContent("Protein 30%");
  });

  it("shows the heading, the list and the whole phone at once when motion is reduced", () => {
    // arrange
    // act
    const { container } = render(
      <MotionConfig reducedMotion="always">
        <PublicNutrition />
      </MotionConfig>,
    );

    // assert
    expect(screen.getByRole("heading", { level: 2 }).style.opacity).toBe("1");
    expect(renderedPhone(container).style.opacity).toBe("1");
    expect(renderedPhone(container).style.transform).not.toMatch(/translate/);
    expect(
      container.querySelectorAll('[data-testid^="nutrition-day-meal-"]'),
    ).toHaveLength(3);
  });
});
