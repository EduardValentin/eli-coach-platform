// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Pencil } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IconActionButton } from "./icon-action-button";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderButton(tone?: "default" | "muted" | "brand") {
  render(
    <IconActionButton
      hint="Edit this text"
      icon={Pencil}
      label="Edit title"
      tone={tone}
    />,
  );
  return screen.getByRole("button", { name: "Edit title" });
}

describe("IconActionButton", () => {
  it("is a button named by its label", () => {
    // arrange, act
    const button = renderButton();

    // assert
    expect(button).toBeInTheDocument();
  });

  it("shows its hint when focused", async () => {
    // arrange
    const user = userEvent.setup();
    renderButton();

    // act
    await user.tab();

    // assert
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Edit this text",
    );
  });

  it("renders the ghost button variant by default", () => {
    // arrange, act
    const button = renderButton();

    // assert
    expect(button).toHaveClass("text-text-label");
  });

  it("renders the ghost-muted button variant when muted", () => {
    // arrange, act
    const button = renderButton("muted");

    // assert
    expect(button).toHaveClass("text-text-secondary");
    expect(button).not.toHaveClass("text-text-label");
  });

  it("renders the ghost-brand button variant in the brand tone", () => {
    // arrange, act
    const button = renderButton("brand");

    // assert
    expect(button).toHaveClass("text-brand-primary");
    expect(button).not.toHaveClass("text-text-label");
  });
});
