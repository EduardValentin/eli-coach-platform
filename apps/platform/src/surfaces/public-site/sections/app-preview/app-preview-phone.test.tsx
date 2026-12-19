// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { AppPreviewPhone } from "./app-preview-phone";

afterEach(() => {
  cleanup();
});

describe("AppPreviewPhone", () => {
  it("frames its screen as decoration and keeps what stands around it reachable", () => {
    // arrange
    render(
      <AppPreviewPhone around={<button type="button">Pick</button>}>
        <p>Screen</p>
      </AppPreviewPhone>,
    );

    // act
    const frame = screen.getByTestId("app-preview-phone-frame");

    // assert
    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(frame).toHaveTextContent("Screen");
    expect(frame).toHaveTextContent("9:41");
    expect(frame).not.toContainElement(
      screen.getByRole("button", { name: "Pick" }),
    );
  });

  it("hands its root element to the ref", () => {
    // arrange
    const ref = createRef<HTMLDivElement>();

    // act
    render(
      <AppPreviewPhone ref={ref}>
        <p>Screen</p>
      </AppPreviewPhone>,
    );

    // assert
    expect(ref.current).toBe(screen.getByTestId("app-preview-phone"));
  });

  it("is fully visible at once, without a slide, when motion is reduced", () => {
    // arrange
    render(
      <MotionConfig reducedMotion="always">
        <AppPreviewPhone>
          <p>Screen</p>
        </AppPreviewPhone>
      </MotionConfig>,
    );

    // act
    const phone = screen.getByTestId("app-preview-phone");

    // assert
    expect(phone.style.opacity).toBe("1");
    expect(phone.style.transform).not.toMatch(/translate/);
  });
});
