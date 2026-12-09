// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { afterEach, describe, expect, it } from "vitest";

import { PublicNutrition } from "./nutrition";

afterEach(() => {
  cleanup();
});

const WHAT_YOU_GET = [
  {
    leadIn: "Simple, flexible meals.",
    rest: "Built around foods you actually enjoy, so it's easier to stick with.",
  },
  {
    leadIn: "Easy recipes.",
    rest: "Clear portions and steps, no complicated ingredients.",
  },
  {
    leadIn: "Calories and macros made for you.",
    rest: "Calculated around your goals, so you know what supports your body and your training.",
  },
  {
    leadIn: "More than a plan.",
    rest: "Learn what your body needs and why, so you build habits that last, not just a diet.",
  },
  {
    leadIn: "A plan that adapts.",
    rest: "Reviewed every two weeks and adjusted to how you feel, so it keeps working for you.",
  },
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

    expect(items.map((item) => item.textContent)).toEqual(
      WHAT_YOU_GET.map(({ leadIn, rest }) => `${leadIn}${rest}`),
    );
  });

  it("puts the lead-in sentence of each item in bold", () => {
    // arrange
    // act
    render(<PublicNutrition />);

    // assert
    const items = within(screen.getByRole("list")).getAllByRole("listitem");

    items.forEach((item, index) => {
      expect(item.querySelector("strong")).toHaveTextContent(
        WHAT_YOU_GET[index].leadIn,
      );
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
    expect(arcs[0]).toHaveAttribute(
      "style",
      expect.stringMatching(/stroke-dasharray: 232 472/),
    );
    expect(arcs[1]).toHaveAttribute(
      "style",
      expect.stringMatching(/stroke-dasharray: 267 437/),
    );
    expect(arcs[2]).toHaveAttribute(
      "style",
      expect.stringMatching(/stroke-dasharray: 162 542/),
    );
    arcs.forEach((arc) =>
      expect(arc).toHaveAttribute(
        "style",
        expect.stringMatching(/transition: none/),
      ),
    );
  });

  it("carries no kicker", () => {
    // arrange
    // act
    render(<PublicNutrition />);

    // assert
    expect(screen.queryByText("Nutrition that fits the picture")).toBeNull();
  });
});
