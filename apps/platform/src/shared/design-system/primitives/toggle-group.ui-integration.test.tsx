// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

afterEach(() => {
  cleanup();
});

function FormattingTools(props: { disabledItem?: string }) {
  return (
    <>
      <button type="button">Before</button>
      <ToggleGroup aria-label="Formatting">
        {["Bold", "Italic", "List"].map((name) => (
          <ToggleGroupItem
            aria-label={name}
            disabled={props.disabledItem === name}
            key={name}
            value={name}
          >
            {name[0]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <button type="button">After</button>
    </>
  );
}

describe("ToggleGroup", () => {
  it("is a toolbar with the name it is given", () => {
    // arrange, act
    render(<FormattingTools />);

    // assert
    expect(
      screen.getByRole("toolbar", { name: "Formatting" }),
    ).toBeInTheDocument();
  });

  it("takes one Tab stop and moves between its buttons with the arrow keys", async () => {
    // arrange
    const user = userEvent.setup();
    render(<FormattingTools />);
    screen.getByRole("button", { name: "Before" }).focus();

    // act
    await user.tab();
    const first = screen.getByRole("button", { name: "Bold" });
    const enteredAt = document.activeElement;
    await user.keyboard("{ArrowRight}");
    const afterArrow = document.activeElement;
    await user.tab();

    // assert
    expect(enteredAt).toBe(first);
    expect(afterArrow).toBe(screen.getByRole("button", { name: "Italic" }));
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("keeps several buttons pressed at once", async () => {
    // arrange
    const user = userEvent.setup();
    render(<FormattingTools />);

    // act
    await user.click(screen.getByRole("button", { name: "Bold" }));
    await user.click(screen.getByRole("button", { name: "List" }));

    // assert
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Italic" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("turns a pressed button off when pressed again", async () => {
    // arrange
    const user = userEvent.setup();
    render(<FormattingTools />);
    await user.click(screen.getByRole("button", { name: "Bold" }));

    // act
    await user.click(screen.getByRole("button", { name: "Bold" }));

    // assert
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("does not press a disabled button", async () => {
    // arrange
    const user = userEvent.setup();
    render(<FormattingTools disabledItem="Italic" />);

    // act
    await user.click(screen.getByRole("button", { name: "Italic" }));

    // assert
    expect(screen.getByRole("button", { name: "Italic" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Italic" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
