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

  it("cancels the spacing after its last letter so a centred logo sits on centre", () => {
    // arrange
    // act
    render(<BrandWordmark />);

    // assert
    expect(screen.getByTestId("brand-wordmark")).toHaveClass(
      "-mr-(--tracking-wordmark)",
    );
  });

  it("draws only its initial in the compact form and is still announced as Evoa", () => {
    // arrange
    // act
    render(<BrandWordmark form="initial" />);

    // assert
    const initial = screen.getByRole("img", { name: "Evoa" });
    expect(initial).toHaveTextContent(/^E$/);
    expect(initial).toHaveAttribute("data-testid", "brand-initial");
    expect(initial).toHaveClass("font-heading", "font-medium", "leading-none");
  });
});
