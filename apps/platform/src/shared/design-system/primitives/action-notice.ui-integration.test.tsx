// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActionNotice } from "./action-notice";
import { Button } from "./button";

afterEach(() => {
  cleanup();
});

describe("ActionNotice", () => {
  it("groups its text and action under its name, without announcing itself", () => {
    // arrange, act
    render(
      <ActionNotice action={<Button>Undo</Button>} label="Week refitted">
        Week refitted to 2,124 kcal
      </ActionNotice>,
    );

    // assert
    const notice = screen.getByRole("group", { name: "Week refitted" });
    expect(notice).toHaveTextContent("Week refitted to 2,124 kcal");
    expect(
      within(notice)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Undo"]);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(notice).not.toHaveAttribute("aria-live");
  });

  it("is dismissed from a button with a name of its own, after the action", async () => {
    // arrange
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(
      <ActionNotice
        action={<Button>Refit the week</Button>}
        dismiss={{ label: "Dismiss refit", onDismiss }}
        label="Refit offer"
      >
        Daily calories changed
      </ActionNotice>,
    );

    // act
    await user.tab();
    await user.tab();

    // assert
    expect(screen.getByRole("button", { name: "Dismiss refit" })).toHaveFocus();
    expect(onDismiss).not.toHaveBeenCalled();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("hands its dismiss button to a caller that focuses it", () => {
    // arrange
    const dismissButton = createRef<HTMLButtonElement>();

    // act
    render(
      <ActionNotice
        action={<Button>Refit the week</Button>}
        dismiss={{
          label: "Dismiss refit",
          onDismiss: () => {},
          ref: dismissButton,
        }}
        label="Refit offer"
      >
        Daily calories changed
      </ActionNotice>,
    );

    // assert
    expect(dismissButton.current).toBe(
      screen.getByRole("button", { name: "Dismiss refit" }),
    );
  });
});
