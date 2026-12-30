// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ListingToolbar } from "./listing-toolbar";

afterEach(() => {
  cleanup();
});

describe("ListingToolbar", () => {
  it("lays the view, the filters and the search out in their slots", () => {
    // arrange, act
    const { container } = render(
      <ListingToolbar
        filters={<button type="button">Type</button>}
        search={<input aria-label="Search exercises" />}
        view={<button type="button">All</button>}
      />,
    );

    // assert
    const toolbar = container.firstElementChild;
    expect(toolbar).toContainElement(
      screen.getByRole("button", { name: "All" }),
    );
    expect(toolbar).toContainElement(
      screen.getByRole("button", { name: "Type" }),
    );
    expect(toolbar).toContainElement(
      screen.getByRole("textbox", { name: "Search exercises" }),
    );
  });

  it("sets the filters out as one row of equal columns from the small breakpoint", () => {
    // arrange, act
    render(<ListingToolbar filters={<button type="button">Type</button>} />);

    // assert
    expect(
      screen.getByRole("button", { name: "Type" }).parentElement,
    ).toHaveClass("grid gap-3 sm:grid-flow-col sm:auto-cols-fr");
  });

  it.each([
    ["three", ["Type", "Tags", "Equipment"]],
    ["four", ["Type", "Tags", "Equipment", "Status"]],
  ])("keeps %s filters in the order they are given", (_count, names) => {
    // arrange, act
    render(
      <ListingToolbar
        filters={
          <>
            {names.map((name) => (
              <button key={name} type="button">
                {name}
              </button>
            ))}
          </>
        }
      />,
    );

    // assert
    expect(
      screen.getAllByRole("button").map((filter) => filter.textContent),
    ).toEqual(names);
  });

  it("pairs four filters two to a row between the small and medium breakpoints", () => {
    // arrange, act
    render(<ListingToolbar filters={<button type="button">Type</button>} />);

    // assert
    expect(
      screen.getByRole("button", { name: "Type" }).parentElement,
    ).toHaveClass(
      "sm:max-md:has-[>*:nth-child(4)]:grid-flow-row sm:max-md:has-[>*:nth-child(4)]:grid-cols-2",
    );
  });

  it("renders no filters row and no search column when neither is given", () => {
    // arrange, act
    const { container } = render(
      <ListingToolbar view={<button type="button">All</button>} />,
    );

    // assert
    const toolbar = container.firstElementChild;
    expect(toolbar?.children).toHaveLength(1);
    expect(toolbar?.firstElementChild?.children).toHaveLength(1);
  });
});
