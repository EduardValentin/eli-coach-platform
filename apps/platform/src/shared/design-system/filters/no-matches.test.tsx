// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NoMatches } from "./no-matches";

afterEach(() => {
  cleanup();
});

describe("NoMatches", () => {
  it("says nothing matched and what to try next", () => {
    // arrange, act
    render(<NoMatches title="No foods match" />);

    // assert
    expect(screen.getByText("No foods match")).toBeInTheDocument();
    expect(
      screen.getByText("Try another filter or search."),
    ).toBeInTheDocument();
  });

  it("clears the filters from its button", async () => {
    // arrange
    const user = userEvent.setup();
    const onClearFilters = vi.fn();
    render(
      <NoMatches onClearFilters={onClearFilters} title="No foods match" />,
    );

    // act
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    // assert
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it("offers no button when there is nothing to clear", () => {
    // arrange, act
    render(<NoMatches title="No foods match" />);

    // assert
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
