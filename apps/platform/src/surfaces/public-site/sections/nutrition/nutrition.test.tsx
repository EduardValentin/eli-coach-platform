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

  it("hides the plate illustration from assistive technology and adds no image", () => {
    // arrange
    // act
    const { container } = render(<PublicNutrition />);

    // assert
    expect(
      container.querySelector('[data-parity="nutrition-plate"]'),
    ).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("draws the three rim arcs fully and without animation when motion is reduced", () => {
    // arrange
    // act
    const { container } = render(
      <MotionConfig reducedMotion="always">
        <PublicNutrition />
      </MotionConfig>,
    );

    // assert
    const arcs = Array.from(
      container.querySelectorAll('[data-parity^="nutrition-plate-arc-"]'),
    );

    expect(arcs).toHaveLength(3);
    arcs.forEach((arc) => {
      expect(arc.getAttribute("style")).toMatch(/stroke-dasharray:\s*[1-9]/);
      expect(arc.getAttribute("style")).toMatch(/opacity:\s*1/);
      expect(arc.getAttribute("style")).toMatch(/transition:\s*none/);
    });
  });
});
