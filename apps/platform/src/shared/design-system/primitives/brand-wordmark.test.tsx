// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BrandWordmark } from "./brand-wordmark";

afterEach(() => {
  cleanup();
});

describe("BrandWordmark", () => {
  it("writes the name as Evoa and draws it in spaced serif capitals", () => {
    // arrange
    // act
    render(<BrandWordmark />);

    // assert
    const wordmark = screen.getByTestId("brand-wordmark");
    expect(wordmark).toHaveTextContent(/^Evoa$/);
    expect(wordmark).toHaveClass(
      "font-heading",
      "font-medium",
      "uppercase",
      "leading-none",
      "tracking-wordmark",
    );
  });

  it.each([
    ["primary", "text-text-primary"],
    ["inverted", "text-text-inverted"],
    ["brand", "text-brand-primary"],
  ] as const)("takes the %s ink", (tone, className) => {
    // arrange
    // act
    render(<BrandWordmark tone={tone} />);

    // assert
    expect(screen.getByTestId("brand-wordmark")).toHaveClass(className);
  });

  it("takes its size from its caller and passes span attributes through", () => {
    // arrange
    // act
    render(<BrandWordmark aria-hidden="true" className="text-4xl" />);

    // assert
    const wordmark = screen.getByTestId("brand-wordmark");
    expect(wordmark).toHaveClass("text-4xl");
    expect(wordmark).toHaveAttribute("aria-hidden", "true");
  });
});
