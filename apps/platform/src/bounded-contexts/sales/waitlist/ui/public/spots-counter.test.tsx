// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { WaitlistSpotsCounter } from "./spots-counter";

afterEach(() => {
  cleanup();
});

describe("WaitlistSpotsCounter", () => {
  it("shows the plural spots left as one live status", () => {
    // arrange
    render(<WaitlistSpotsCounter placesRemaining={8} />);

    // act
    const status = screen.getByRole("status");

    // assert
    expect(status).toHaveTextContent("8 spots left");
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("uses the singular for one spot", () => {
    // arrange
    render(<WaitlistSpotsCounter placesRemaining={1} />);

    // act
    const status = screen.getByRole("status");

    // assert
    expect(status).toHaveTextContent("1 spot left");
  });

  it("renders nothing when no spot is left", () => {
    // arrange
    const { container } = render(<WaitlistSpotsCounter placesRemaining={0} />);

    // act
    // assert
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the outage message when availability is unknown", () => {
    // arrange
    render(<WaitlistSpotsCounter placesRemaining={null} />);

    // act
    const alert = screen.getByRole("alert");

    // assert
    expect(alert).toHaveTextContent(
      "We couldn't load waitlist availability right now. Please try again in a moment.",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
