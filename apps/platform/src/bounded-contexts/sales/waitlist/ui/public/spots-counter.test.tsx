// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { WaitlistReducedPricingPlaces } from "~/bounded-contexts/sales/waitlist/domain/waitlist";

import { presentWaitlist } from "../shared/waitlist-presentation";
import { WaitlistSpotsCounter } from "./spots-counter";

function presented(options: {
  enabled?: boolean;
  reducedPricingPlaces: WaitlistReducedPricingPlaces | null;
}) {
  return presentWaitlist({
    enabled: options.enabled ?? true,
    offer: { campaignSlug: "all-bundles-launch-1", plan: "all-bundles" },
    reducedPricingPlaces: options.reducedPricingPlaces,
  });
}

afterEach(() => {
  cleanup();
});

describe("WaitlistSpotsCounter", () => {
  it("shows the plural spots left as one live status", () => {
    // arrange
    render(
      <WaitlistSpotsCounter
        waitlist={presented({
          reducedPricingPlaces: { remaining: 8, total: 10 },
        })}
      />,
    );

    // act
    const status = screen.getByRole("status");

    // assert
    expect(status).toHaveTextContent("8 spots left");
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("uses the singular for one spot", () => {
    // arrange
    render(
      <WaitlistSpotsCounter
        waitlist={presented({
          reducedPricingPlaces: { remaining: 1, total: 10 },
        })}
      />,
    );

    // act
    const status = screen.getByRole("status");

    // assert
    expect(status).toHaveTextContent("1 spot left");
  });

  it("renders nothing when no spot is left", () => {
    // arrange
    const { container } = render(
      <WaitlistSpotsCounter
        waitlist={presented({
          reducedPricingPlaces: { remaining: 0, total: 10 },
        })}
      />,
    );

    // act
    // assert
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the outage message when availability is unknown", () => {
    // arrange
    render(
      <WaitlistSpotsCounter
        waitlist={presented({ reducedPricingPlaces: null })}
      />,
    );

    // act
    const alert = screen.getByRole("alert");

    // assert
    expect(alert).toHaveTextContent(
      "We couldn't load waitlist availability right now. Please try again in a moment.",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders nothing when the waitlist is disabled", () => {
    // arrange
    const { container } = render(
      <WaitlistSpotsCounter
        waitlist={presented({
          enabled: false,
          reducedPricingPlaces: { remaining: 10, total: 10 },
        })}
      />,
    );

    // act
    // assert
    expect(container).toBeEmptyDOMElement();
  });

  it("is plain text with no decorative mark beside it", () => {
    // arrange
    render(
      <WaitlistSpotsCounter
        waitlist={presented({
          reducedPricingPlaces: { remaining: 8, total: 10 },
        })}
      />,
    );

    // act
    const status = screen.getByRole("status");

    // assert
    expect(status.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(status.textContent).toBe("8 spots left");
  });
});
