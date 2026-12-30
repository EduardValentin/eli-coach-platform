// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RowTextField } from "./row-text-field";

const PROBLEM = "Enter a share from 0 to 100.";

afterEach(() => {
  cleanup();
});

function parseShare(text: string): number | null {
  const share = Number(text);

  return share >= 0 && share <= 100 ? share : null;
}

function renderShareField(
  overrides: Pick<
    ComponentProps<typeof RowTextField<number>>,
    "describedBy" | "disabled" | "problemRole" | "standingProblem"
  > = {},
) {
  const onCommit = vi.fn();
  render(
    <>
      <RowTextField
        commitOn="blur"
        format={String}
        label="Protein share"
        onCommit={onCommit}
        parse={parseShare}
        problem={PROBLEM}
        suffix="%"
        suffixPlacement="inside"
        value={30}
        {...overrides}
      />
      <p id="difference">Shares add up to 90%</p>
    </>,
  );

  return {
    field: screen.getByRole("textbox", { name: "Protein share" }),
    onCommit,
    user: userEvent.setup(),
  };
}

describe("a typed field with its unit inside", () => {
  it("shows the unit once and is described by it", () => {
    // arrange, act
    const { field } = renderShareField();

    // assert
    expect(screen.getAllByText("%")).toHaveLength(1);
    expect(field.parentElement).toContainElement(screen.getByText("%"));
    expect(field).toHaveAccessibleDescription("%");
  });

  it("adds the caller's description to its own", () => {
    // arrange, act
    const { field } = renderShareField({ describedBy: "difference" });

    // assert
    expect(field).toHaveAccessibleDescription("% Shares add up to 90%");
  });

  it("commits a valid value when she leaves the field", async () => {
    // arrange
    const { field, onCommit, user } = renderShareField();

    // act
    await user.clear(field);
    await user.type(field, "40");
    await user.tab();

    // assert
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(40);
  });

  it("alerts a problem and describes the field with it, until Escape restores the value", async () => {
    // arrange
    const { field, onCommit, user } = renderShareField({
      problemRole: "alert",
    });

    // act
    await user.clear(field);
    await user.type(field, "140");
    await user.tab();

    // assert
    expect(screen.getByRole("alert")).toHaveTextContent(PROBLEM);
    expect(field).toBeInvalid();
    expect(field).toHaveValue("140");
    expect(field).toHaveAccessibleDescription(`% ${PROBLEM}`);
    expect(onCommit).not.toHaveBeenCalled();

    // act
    await user.type(field, "{Escape}");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(field).toHaveValue("30");
  });

  it("marks a saved value that no longer fits, until a refused text brings its own problem", async () => {
    // arrange
    const standingProblem = "This share no longer fits.";
    const { field, onCommit, user } = renderShareField({ standingProblem });

    // assert
    expect(field).toBeInvalid();
    expect(field).toHaveValue("30");
    expect(field).toHaveAccessibleDescription(`% ${standingProblem}`);

    // act
    await user.clear(field);
    await user.type(field, "140");
    await user.tab();

    // assert
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(`% ${PROBLEM}`);
    expect(screen.queryByText(standingProblem)).not.toBeInTheDocument();

    // act
    await user.type(field, "{Escape}");

    // assert
    expect(field).toHaveAccessibleDescription(`% ${standingProblem}`);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("takes no typing while disabled", async () => {
    // arrange
    const { field, onCommit, user } = renderShareField({ disabled: true });

    // act
    await user.tab();
    await user.keyboard("5");

    // assert
    expect(field).toBeDisabled();
    expect(field).toHaveValue("30");
    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe("a typed field with its unit outside", () => {
  it("stays the default, with the unit beside the field and no alert role on its problem", async () => {
    // arrange
    const user = userEvent.setup();
    render(
      <RowTextField
        format={String}
        label="Rest"
        onCommit={vi.fn()}
        parse={parseShare}
        problem={PROBLEM}
        suffix="sec"
        value={30}
      />,
    );
    const field = screen.getByRole("textbox", { name: "Rest" });

    // act
    await user.type(field, "0");
    await user.tab();

    // assert
    expect(field.nextElementSibling).toHaveTextContent("sec");
    expect(field).toHaveAccessibleDescription(`sec ${PROBLEM}`);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
