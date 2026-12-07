// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PhoneFrame } from "./phone-frame";

afterEach(() => {
  cleanup();
});

describe("PhoneFrame", () => {
  it("renders reusable phone chrome around children", () => {
    render(
      <PhoneFrame aria-label="Story preview">
        <p>Inside the phone</p>
      </PhoneFrame>,
    );

    expect(screen.getByLabelText("Story preview")).toHaveClass(
      "ui-phone-frame",
    );
    expect(screen.getByText("Inside the phone")).toBeInTheDocument();
  });

  it("renders decorative status chrome hidden from assistive tech", () => {
    const { container } = render(
      <PhoneFrame statusBarVariant="light" time="10:08">
        <p>Screen</p>
      </PhoneFrame>,
    );

    expect(container.querySelector(".ui-phone-frame__notch")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(
      container.querySelector(".ui-phone-frame__status-bar"),
    ).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("10:08")).toBeInTheDocument();
  });

  it("shows the time by default", () => {
    // arrange
    // act
    render(<PhoneFrame aria-label="Story preview" time="10:08" />);

    // assert
    expect(screen.getByText("10:08")).toBeInTheDocument();
  });

  it("drops the time but keeps the notch and the three status dots when the clock is hidden", () => {
    // arrange
    // act
    const { container } = render(
      <PhoneFrame aria-label="Story preview" clock="hidden" time="10:08" />,
    );

    // assert
    expect(screen.queryByText("10:08")).not.toBeInTheDocument();
    expect(
      container.querySelector(".ui-phone-frame__notch"),
    ).toBeInTheDocument();
    expect(
      container.querySelectorAll(".ui-phone-frame__status-dot"),
    ).toHaveLength(3);
  });
});
