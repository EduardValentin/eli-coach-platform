// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SidePanelFrame, SidePanelTitle } from "./side-panel-frame";

afterEach(() => {
  cleanup();
});

function renderDrawer({
  onDrawerEscapeKeyDown,
}: { onDrawerEscapeKeyDown?: (event: KeyboardEvent) => void } = {}) {
  const onClose = vi.fn();
  render(
    <SidePanelFrame
      headingId="panel-heading"
      onClose={onClose}
      onDrawerEscapeKeyDown={onDrawerEscapeKeyDown}
      presentation="drawer"
    >
      <SidePanelTitle headingId="panel-heading" presentation="drawer">
        Meals & times
      </SidePanelTitle>
    </SidePanelFrame>,
  );

  return { onClose, user: userEvent.setup() };
}

describe("SidePanelFrame as a drawer", () => {
  it("closes on Escape", async () => {
    // arrange
    const { onClose, user } = renderDrawer();

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open when Escape is spoken for", async () => {
    // arrange
    const { onClose, user } = renderDrawer({
      onDrawerEscapeKeyDown: (event) => event.preventDefault(),
    });

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByRole("dialog", { name: "Meals & times" }),
    ).toBeInTheDocument();
  });
});
