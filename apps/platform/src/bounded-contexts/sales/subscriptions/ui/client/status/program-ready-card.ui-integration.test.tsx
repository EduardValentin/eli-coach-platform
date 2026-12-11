// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { ProgramReadyCard } from "./program-ready-card";

afterEach(() => {
  cleanup();
});

function renderCard() {
  const router = createMemoryRouter([
    {
      element: <ProgramReadyCard programHref="/client/program" />,
      path: "/",
    },
  ]);

  return render(<RouterProvider router={router} />);
}

describe("program ready card", () => {
  it("tells her the program is ready and leads her to it", () => {
    // arrange, act
    renderCard();

    // assert
    const card = screen.getByRole("region", { name: "Your program" });
    expect(within(card).getByText("Your program is ready")).toBeInTheDocument();
    expect(
      within(card).getByText("Head to your plan whenever you're ready."),
    ).toBeInTheDocument();
    expect(
      within(card).getByRole("link", { name: "See my program" }),
    ).toHaveAttribute("href", "/client/program");
  });

  it("carries the status card's parity hooks", () => {
    // arrange, act
    const { container } = renderCard();

    // assert
    const root = container.querySelector(
      '[data-parity-root="ProgramStatusCard"]',
    );
    expect(root).toHaveAttribute("data-parity", "program-status");
    expect(
      root?.querySelector('[data-parity="status-eyebrow"]'),
    ).toHaveTextContent("Your program");
    expect(
      root?.querySelector('[data-parity="status-label"]'),
    ).toHaveTextContent("Your program is ready");
    expect(
      root?.querySelector('[data-parity="status-line"]'),
    ).toHaveTextContent("Head to your plan whenever you're ready.");
  });
});
