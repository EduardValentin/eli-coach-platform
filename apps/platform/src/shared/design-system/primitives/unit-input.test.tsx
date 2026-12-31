// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { UnitInput } from "./unit-input";

afterEach(() => {
  cleanup();
});

describe("UnitInput", () => {
  it("keeps its own name and is described by its unit", () => {
    // arrange, act
    render(<UnitInput aria-label="Protein share" unit="%" />);

    // assert
    expect(
      screen.getByRole("textbox", { name: "Protein share" }),
    ).toHaveAccessibleDescription("%");
  });

  it("keeps the caller's description beside the unit", () => {
    // arrange, act
    render(
      <>
        <UnitInput
          aria-describedby="limits"
          aria-label="Daily calories"
          unit="kcal"
        />
        <p id="limits">Up to 10,000</p>
      </>,
    );

    // assert
    expect(
      screen.getByRole("textbox", { name: "Daily calories" }),
    ).toHaveAccessibleDescription("kcal Up to 10,000");
  });

  it("is described by grams and keeps the number clear of them", () => {
    // arrange, act
    render(<UnitInput aria-label="Banana grams" unit="g" />);

    // assert
    const field = screen.getByRole("textbox", { name: "Banana grams" });
    expect(field).toHaveAccessibleDescription("g");
    expect(field).toHaveClass("pr-7");
    expect(field.parentElement).toContainElement(screen.getByText("g"));
  });

  it.each([
    { unit: "serving", clearance: "pr-16" },
    { unit: "servings", clearance: "pr-17.5" },
  ] as const)(
    "is described by $unit and keeps the number clear of it",
    ({ unit, clearance }) => {
      // arrange, act
      render(<UnitInput aria-label="Amount" unit={unit} />);

      // assert
      const field = screen.getByRole("textbox", { name: "Amount" });
      expect(field).toHaveAccessibleDescription(unit);
      expect(field).toHaveClass(clearance);
    },
  );

  it("has the plain field border by default", () => {
    // arrange, act
    render(<UnitInput aria-label="Protein share" unit="%" />);

    // assert
    const field = screen.getByRole("textbox", { name: "Protein share" });
    expect(field).toHaveClass("border-control-border-soft");
    expect(field).not.toHaveClass("border-brand-primary");
  });

  it("marks the key value with the brand border and a larger number at every width", () => {
    // arrange, act
    render(
      <UnitInput aria-label="Daily calories" emphasis="key" unit="kcal" />,
    );

    // assert
    const field = screen.getByRole("textbox", { name: "Daily calories" });
    expect(field).toHaveClass(
      "border-brand-primary",
      "text-value-lg",
      "h-(--size-control-md)",
      "aria-invalid:border-feedback-danger",
    );
    expect(field).not.toHaveClass("md:text-sm");
  });

  it("sizes the field and its unit together", () => {
    // arrange, act
    render(<UnitInput aria-label="Share" className="w-20" unit="%" />);

    // assert
    const field = screen.getByRole("textbox", { name: "Share" });
    expect(field).toHaveClass("w-full");
    expect(field.parentElement).toHaveClass("w-20");
    expect(field.parentElement).toContainElement(screen.getByText("%"));
  });

  it("hands its ref to the field", () => {
    // arrange
    const ref = createRef<HTMLInputElement>();

    // act
    render(<UnitInput aria-label="Share" ref={ref} unit="%" />);

    // assert
    expect(ref.current).toBe(screen.getByRole("textbox", { name: "Share" }));
  });
});
