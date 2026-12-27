// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { InlineWarning } from "./inline-warning";

afterEach(() => {
  cleanup();
});

describe("InlineWarning", () => {
  it("states the warning in the warning tone beside an icon assistive technology skips", () => {
    // arrange
    const message = "Not checked";

    // act
    render(<InlineWarning>{message}</InlineWarning>);

    // assert
    const warning = screen.getByText(message);
    expect(warning.tagName).toBe("SPAN");
    expect(warning).toHaveClass(
      "flex",
      "items-start",
      "gap-2",
      "text-sm",
      "text-feedback-warning",
    );
    const icon = warning.querySelector("svg");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveAttribute("width", "16");
    expect(icon).toHaveClass("mt-0.5", "shrink-0");
  });
});
