// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { afterEach, describe, expect, it } from "vitest";

import { PublicMyMethod } from "./my-method";

afterEach(() => {
  cleanup();
});

function renderMyMethod(
  options: {
    reducedMotion?: "always" | "never" | "user";
  } = {},
) {
  return render(
    <MotionConfig reducedMotion={options.reducedMotion ?? "never"}>
      <PublicMyMethod />
    </MotionConfig>,
  );
}

describe("PublicMyMethod", () => {
  it("renders the prototype header and three pillars in order", () => {
    // arrange
    // act
    renderMyMethod();

    // assert
    const section = screen.getByRole("region", {
      name: "Why progress is easier with support.",
    });

    expect(within(section).queryByText("My method")).not.toBeInTheDocument();
    expect(
      within(section).getByRole("heading", {
        level: 2,
        name: "Why progress is easier with support.",
      }),
    ).toBeInTheDocument();

    const pillars = within(section).getAllByRole("listitem");

    expect(pillars).toHaveLength(3);
    expect(pillars[0]).toHaveTextContent(
      "You’ll learn how your body works, so your training makes sense.",
    );
    expect(pillars[1]).toHaveTextContent(
      "Whether you have an active menstrual cycle or not, your plan is still personalized around your body, energy, lifestyle, and goals.",
    );
    expect(pillars[2]).toHaveTextContent(
      "You’ll get weekly support, workout reviews, and plan adjustments based on your progress, energy, and schedule.",
    );
  });

  it("renders visual numbering for the pillars", () => {
    // arrange
    // act
    renderMyMethod();

    // assert
    const section = screen.getByRole("region", {
      name: "Why progress is easier with support.",
    });
    const pillars = within(section).getAllByRole("listitem");

    expect(pillars[0]).toHaveTextContent(/^1/);
    expect(pillars[1]).toHaveTextContent(/^2/);
    expect(pillars[2]).toHaveTextContent(/^3/);
  });

  it("lists the three reasons as one ordered list", () => {
    // arrange
    // act
    renderMyMethod();

    // assert
    const list = screen.getByRole("list");

    expect(list.tagName).toBe("OL");
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  });

  it("exposes an accessible figure description while keeping graph SVG decorative", () => {
    // arrange
    // act
    renderMyMethod();

    // assert
    const figure = screen.getByRole("figure");

    expect(
      within(figure).queryByText("Progress, side by side"),
    ).not.toBeInTheDocument();
    expect(
      within(figure).getByRole("heading", {
        level: 3,
        name: "Less guesswork, more progress.",
      }),
    ).toBeInTheDocument();
    expect(
      within(figure).getByText(
        /The solid brand-colored curve labeled "With your coach" climbs steeper/,
      ),
    ).toBeInTheDocument();
    expect(within(figure).getByText("With your coach")).toBeInTheDocument();
    expect(within(figure).getByText("On your own")).toBeInTheDocument();
    expect(within(figure).getByText("Month 1")).toBeInTheDocument();
    expect(within(figure).getByText("Month 6")).toBeInTheDocument();
    expect(figure.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("names the graph figure by its heading and describes it by its summary", () => {
    // arrange
    // act
    renderMyMethod();

    // assert
    const figure = screen.getByRole("figure", {
      name: "Less guesswork, more progress.",
    });

    expect(figure).toHaveAccessibleDescription(
      expect.stringMatching(/^A line graph comparing two progress curves/),
    );
  });

  it("uses reduced-motion preference without removing the graph content", () => {
    // arrange
    // act
    renderMyMethod({ reducedMotion: "always" });

    // assert
    const figure = screen.getByRole("figure");

    expect(within(figure).getByText("With your coach")).toBeInTheDocument();
    expect(within(figure).getByText("On your own")).toBeInTheDocument();
    expect(within(figure).getByText("Month 1")).toBeInTheDocument();
    expect(within(figure).getByText("Month 6")).toBeInTheDocument();
  });
});
