// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  DOCUMENT_EYEBROW_CLASS,
  DOCUMENT_FIGURE_CLASS,
  DOCUMENT_META_CLASS,
} from "../lib/typography";
import { Reading } from "./reading";

afterEach(() => {
  cleanup();
});

describe("Reading", () => {
  it("reads as a term and its definition inside a description list", () => {
    // arrange
    // act
    render(
      <dl>
        <Reading
          as="dl-item"
          label="Bundle"
          value="3 months"
          valueParity="subscription-bundle"
        />
      </dl>,
    );

    // assert
    const term = screen.getByRole("term");
    const definition = screen.getByRole("definition");
    expect(term).toHaveTextContent("Bundle");
    expect(term).toHaveClass("text-xs", "font-medium", "text-text-secondary");
    expect(definition).toHaveTextContent("3 months");
    expect(definition).toHaveClass(
      "mt-1",
      "text-sm",
      "font-medium",
      "text-text-primary",
    );
    expect(definition).toHaveAttribute("data-parity", "subscription-bundle");
  });

  it("reads as a label paragraph above a value paragraph by default", () => {
    // arrange
    // act
    const { container } = render(
      <Reading label="Check-in day" value="Monday" />,
    );

    // assert
    expect(screen.queryByRole("term")).not.toBeInTheDocument();
    expect(
      Array.from(container.querySelectorAll("p"), (line) => line.textContent),
    ).toEqual(["Check-in day", "Monday"]);
  });

  it("sets a large value in the large rung with its unit beside it", () => {
    // arrange
    // act
    render(<Reading label="Weight" size="lg" unit="kg" value="72.4" />);

    // assert
    expect(screen.getByText("72.4")).toHaveClass(
      "text-value-lg",
      "tabular-nums",
    );
    expect(screen.getByText("kg")).toHaveClass(
      "ml-1",
      "text-sm",
      "font-medium",
      "text-text-secondary",
      "tracking-normal",
    );
  });

  it("sets an adornment after the label, centred on its line", () => {
    // arrange
    // act
    render(
      <dl>
        <Reading
          as="dl-item"
          label="Cycle mode"
          labelAdornment={<button type="button">What cycle mode means</button>}
          value="Phase-based"
        />
      </dl>,
    );

    // assert
    const term = screen.getByRole("term");
    expect(term).toHaveClass("flex", "items-center", "gap-1");
    expect(term.lastElementChild).toBe(
      screen.getByRole("button", { name: "What cycle mode means" }),
    );
  });

  it("keeps a plain label outside a flex row", () => {
    // arrange
    // act
    render(
      <dl>
        <Reading as="dl-item" label="Channel" value="Email" />
      </dl>,
    );

    // assert
    expect(screen.getByRole("term")).not.toHaveClass("flex");
  });

  it("lays itself out with the class it is given", () => {
    // arrange
    // act
    const { container } = render(
      <Reading className="col-span-full" label="Booking notes" value="—" />,
    );

    // assert
    expect(container.firstElementChild).toHaveClass("col-span-full");
  });
  it("adds a quieter detail line under the value as a second definition", () => {
    // arrange
    // act
    render(
      <dl>
        <Reading
          as="dl-item"
          detail="Full refund: cancelled within the 14-day withdrawal period."
          detailParity="subscription-refund-reason"
          label="Refund due"
          value="€447 by 16 October"
          valueParity="subscription-refund-due"
        />
      </dl>,
    );

    // assert
    const [value, detail] = screen.getAllByRole("definition");
    expect(value).toHaveTextContent("€447 by 16 October");
    expect(detail).toHaveTextContent(
      "Full refund: cancelled within the 14-day withdrawal period.",
    );
    expect(detail).toHaveClass("mt-1", "text-xs", "text-text-secondary");
    expect(detail).toHaveAttribute("data-parity", "subscription-refund-reason");
  });

  it("sets the detail as a paragraph outside a description list", () => {
    // arrange
    // act
    const { container } = render(
      <Reading detail="Paid by card." label="Payment" value="€447" />,
    );

    // assert
    expect(
      Array.from(container.querySelectorAll("p"), (line) => line.textContent),
    ).toEqual(["Payment", "€447", "Paid by card."]);
  });

  it("renders no detail line without a detail", () => {
    // arrange
    // act
    render(
      <dl>
        <Reading as="dl-item" label="Bundle" value="3 months" />
      </dl>,
    );

    // assert
    expect(screen.getAllByRole("definition")).toHaveLength(1);
  });

  it("sets a medium value in the widget-title rung with a small detail line and unit", () => {
    // arrange
    // act
    render(
      <dl>
        <Reading
          as="dl-item"
          detail="ends 14 June"
          label="Plan"
          size="md"
          unit="wk"
          value="Week 3 of 8"
        />
      </dl>,
    );

    // assert
    const [value, detail] = screen.getAllByRole("definition");
    expect(value).toHaveClass(
      "mt-1",
      "text-base",
      "font-semibold",
      "text-text-primary",
    );
    expect(detail).toHaveClass(
      "mt-0.5",
      "text-sm",
      "tabular-nums",
      "text-text-secondary",
    );
    expect(detail).not.toHaveClass("mt-1", "text-xs");
    expect(screen.getByText("wk")).toHaveClass(
      "ml-1",
      "text-sm",
      "font-normal",
      "text-text-secondary",
    );
  });

  it("sets a document reading's label, value and unit", () => {
    // arrange
    // act
    render(<Reading label="Rest" size="document" unit="min" value="90" />);

    // assert
    expect(screen.getByText("Rest")).toHaveClass(
      ...DOCUMENT_EYEBROW_CLASS.split(" "),
    );
    expect(screen.getByText("90")).toHaveClass(
      ...DOCUMENT_FIGURE_CLASS.split(" "),
    );
    const unit = screen.getByText("min");
    expect(unit).toHaveClass(...DOCUMENT_META_CLASS.split(" "), "font-normal");
    expect(unit.previousSibling).toHaveTextContent("90");
  });
});
