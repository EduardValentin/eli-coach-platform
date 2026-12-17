// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DismissibleNotice } from "./dismissible-notice";

afterEach(() => {
  cleanup();
});

describe("DismissibleNotice", () => {
  it("announces its message as a status and closes from its Dismiss button", async () => {
    // arrange
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(
      <DismissibleNotice onDismiss={onDismiss}>
        Payment not completed. Your cart is saved.
      </DismissibleNotice>,
    );

    // act
    await user.click(screen.getByRole("button", { name: "Dismiss" }));

    // assert
    expect(screen.getByRole("status")).toHaveTextContent(
      "Payment not completed. Your cart is saved.",
    );
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("keeps a single paragraph around its children by default", () => {
    // arrange
    render(
      <DismissibleNotice onDismiss={vi.fn()}>
        Payment not completed
      </DismissibleNotice>,
    );

    // act
    const message = screen.getByText("Payment not completed");

    // assert
    expect(message.tagName).toBe("P");
  });

  it("holds the caller's paragraphs when its body is paragraphs", () => {
    // arrange
    render(
      <DismissibleNotice body="paragraphs" onDismiss={vi.fn()}>
        <p>One</p>
        <p>Two</p>
      </DismissibleNotice>,
    );

    // act
    const notice = screen.getByRole("status");

    // assert
    expect(notice.querySelectorAll("p")).toHaveLength(2);
    expect(notice.querySelector("p p")).toBeNull();
    expect(screen.getByText("One").parentElement).toHaveClass(
      "flex-1",
      "space-y-2",
      "text-sm",
      "text-text-secondary",
    );
  });
});
