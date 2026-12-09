// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PublicList, PublicListHeading } from "./public-list";

afterEach(() => {
  cleanup();
});

const ITEMS = [
  { text: "First thing." },
  { text: "Second thing." },
  { text: "Third thing." },
];

function firstMarker() {
  return screen
    .getAllByRole("listitem")[0]
    .querySelector('[data-parity="list-marker-1"]');
}

describe("PublicList", () => {
  it("lists a tick list as a list with one item per entry and no numerals", () => {
    // arrange
    // act
    render(<PublicList items={ITEMS} marker="tick" />);

    // assert
    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");

    expect(list.tagName).toBe("UL");
    expect(items.map((item) => item.textContent)).toEqual([
      "First thing.",
      "Second thing.",
      "Third thing.",
    ]);
    expect(list.textContent).not.toMatch(/\d/);
  });

  it("lists a number list as an ordered list whose items start with 1, 2, 3", () => {
    // arrange
    // act
    render(<PublicList items={ITEMS} marker="number" />);

    // assert
    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");

    expect(list.tagName).toBe("OL");
    expect(items.map((item) => item.textContent)).toEqual([
      "1First thing.",
      "2Second thing.",
      "3Third thing.",
    ]);
  });

  it("shows a lead-in in bold before its sentence", () => {
    // arrange
    // act
    render(
      <PublicList
        items={[{ leadIn: "Easy recipes.", text: "Clear portions." }]}
        marker="tick"
      />,
    );

    // assert
    const item = screen.getByRole("listitem");

    expect(item.querySelector("strong")).toHaveTextContent("Easy recipes.");
    expect(item).toHaveTextContent("Easy recipes.Clear portions.");
  });

  it("renders nothing when there are no items", () => {
    // arrange
    // act
    const { container } = render(<PublicList items={[]} marker="tick" />);

    // assert
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps the marker out of the accessibility tree", () => {
    // arrange
    // act
    render(<PublicList items={ITEMS} marker="number" />);

    // assert
    expect(firstMarker()).toHaveAttribute("aria-hidden", "true");
  });

  it("sets the two-column contract class from md", () => {
    // arrange
    // act
    render(<PublicList columns="two" items={ITEMS} marker="tick" />);

    // assert
    expect(screen.getByRole("list")).toHaveClass("md:grid-cols-2");
  });

  it("uses the primary tone on the marker by default", () => {
    // arrange
    // act
    render(<PublicList items={ITEMS} marker="tick" />);

    // assert
    expect(firstMarker()).toHaveClass(
      "bg-brand-primary-surface",
      "text-brand-primary",
    );
  });

  it("uses the secondary tone on the marker", () => {
    // arrange
    // act
    render(<PublicList items={ITEMS} marker="tick" tone="secondary" />);

    // assert
    expect(firstMarker()).toHaveClass(
      "bg-brand-secondary-surface",
      "text-brand-secondary",
    );
  });
});

describe("PublicListHeading", () => {
  it("renders a heading at the level the caller names with its text", () => {
    // arrange
    // act
    render(<PublicListHeading level="h3">What you get</PublicListHeading>);

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "What you get" }),
    ).toHaveClass(
      "mb-4",
      "font-heading",
      "text-xl",
      "font-medium",
      "text-text-primary",
      "md:text-2xl",
    );
  });

  it("sets a plain item in the relaxed leading token", () => {
    // arrange
    // act
    render(<PublicList items={[{ text: "One line" }]} marker="tick" />);

    // assert
    expect(screen.getByText("One line")).toHaveClass(
      "text-base",
      "leading-relaxed",
    );
  });

  it("renders two identical lines without a duplicate-key warning", () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    // act
    render(
      <PublicList items={[{ text: "Same" }, { text: "Same" }]} marker="tick" />,
    );

    // assert
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
