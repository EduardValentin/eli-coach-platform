// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderCard(options: { open?: true } = {}) {
  return render(
    <HoverCard {...options}>
      <HoverCardTrigger asChild>
        <button type="button">Week 1</button>
      </HoverCardTrigger>
      <HoverCardContent className="w-62">Peek</HoverCardContent>
    </HoverCard>,
  );
}

function focusTrigger() {
  act(() => screen.getByRole("button", { name: "Week 1" }).focus());
}

function leaveTrigger() {
  act(() => screen.getByRole("button", { name: "Week 1" }).blur());
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("HoverCard", () => {
  it("shows its content on the design-system surface when open", () => {
    // arrange
    // act
    renderCard({ open: true });

    // assert
    expect(screen.getByText("Peek")).toHaveClass(
      "z-floating-over-sheet",
      "rounded-card",
      "border",
      "bg-surface-base",
      "p-4",
      "shadow-action",
      "w-62",
    );
  });

  it("renders no content while closed", () => {
    // arrange
    // act
    renderCard();

    // assert
    expect(screen.queryByText("Peek")).toBeNull();
  });

  it("opens 150 ms after its trigger takes focus", () => {
    // arrange
    renderCard();

    // act
    focusTrigger();
    advance(149);
    const before = screen.queryByText("Peek");
    advance(1);

    // assert
    expect(before).toBeNull();
    expect(screen.getByText("Peek")).toBeInTheDocument();
  });

  it("closes 200 ms after its trigger loses focus", () => {
    // arrange
    renderCard();
    focusTrigger();
    advance(150);

    // act
    leaveTrigger();
    advance(199);
    const before = screen.queryByText("Peek");
    advance(1);

    // assert
    expect(before).not.toBeNull();
    expect(screen.queryByText("Peek")).toBeNull();
  });
});
