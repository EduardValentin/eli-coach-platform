// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Card } from "./card";

afterEach(() => {
  cleanup();
});

describe("Card", () => {
  it("sets an inset block on a tint of the quiet surface inside a larger frame", () => {
    // arrange
    const content = "Progress photos";

    // act
    render(<Card variant="inset">{content}</Card>);

    // assert
    expect(screen.getByText(content)).toHaveClass(
      "rounded-card",
      "border",
      "border-border-subtle",
      "bg-surface-quiet/60",
      "p-4",
    );
  });

  it("frames an item in a soft-shadowed card with a subtle border", () => {
    // arrange
    const content = "Lentil soup";

    // act
    render(<Card variant="item">{content}</Card>);

    // assert
    expect(screen.getByText(content)).toHaveClass(
      "rounded-card",
      "border",
      "border-border-subtle",
      "bg-surface-base",
      "shadow-soft",
    );
  });

  it("lifts a floating card off the page with a subtle border and a raised shadow", () => {
    // arrange
    const content = "Optional analytics";

    // act
    render(<Card variant="floating">{content}</Card>);

    // assert
    expect(screen.getByText(content)).toHaveClass(
      "rounded-card",
      "border",
      "border-border-subtle",
      "bg-surface-base",
      "shadow-raised",
    );
  });

  it("frames a table in the portal panel, clipping it to the corner and rising in", () => {
    // arrange
    const content = "Exercises";

    // act
    render(<Card variant="table-panel">{content}</Card>);

    // assert
    expect(screen.getByText(content)).toHaveClass(
      "rounded-panel",
      "border",
      "border-border-default/50",
      "bg-surface-base",
      "shadow-soft",
      "overflow-hidden",
      "motion-safe:animate-panel-enter",
    );
  });
});
