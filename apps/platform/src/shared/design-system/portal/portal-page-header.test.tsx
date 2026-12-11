// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { PortalPageHeader } from "./portal-page-header";

afterEach(() => {
  cleanup();
});

describe("PortalPageHeader", () => {
  it("renders the title as the page's one heading", () => {
    // arrange
    // act
    render(<PortalPageHeader title="Assessment calls" />);

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Assessment calls" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("stacks the actions below the title on a phone by default", () => {
    // arrange
    // act
    render(<PortalPageHeader actions={<a href="/x">Act</a>} title="Page" />);

    // assert
    const header = screen.getByRole("banner");
    expect(header).toHaveClass("flex-col", "md:flex-row");
    expect(header).not.toHaveClass("flex-wrap");
  });

  it("keeps the actions beside the title at every width when asked", () => {
    // arrange
    // act
    render(
      <PortalPageHeader
        actions={<a href="/x">Act</a>}
        actionsPlacement="beside-title"
        title="Page"
      />,
    );

    // assert
    const header = screen.getByRole("banner");
    expect(header).toHaveClass(
      "flex-row",
      "flex-wrap",
      "items-end",
      "justify-between",
    );
    expect(header).not.toHaveClass("flex-col");
  });

  it("gives the heading the id a region below names itself after", () => {
    // arrange
    // act
    render(
      <PortalPageHeader headingId="setup-heading" title="Build program" />,
    );

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Build program" }),
    ).toHaveAttribute("id", "setup-heading");
  });

  it("reads the subtitle under the title when given", () => {
    // arrange
    // act
    render(
      <PortalPageHeader
        title="Assessment calls"
        subtitle="Everyone who booked a call with you."
      />,
    );

    // assert
    expect(
      screen.getByText("Everyone who booked a call with you."),
    ).toHaveClass("text-text-secondary");
  });

  it("renders no subtitle paragraph without one", () => {
    // arrange
    // act
    render(<PortalPageHeader title="Settings" />);

    // assert
    expect(screen.getByRole("banner").querySelector("p")).toBeNull();
  });

  it("places the actions beside the title", () => {
    // arrange
    // act
    render(
      <PortalPageHeader
        title="Settings"
        actions={<button type="button">Save</button>}
      />,
    );

    // assert
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("lets the page move focus to the heading through its ref", () => {
    // arrange
    const headingRef = createRef<HTMLHeadingElement>();
    render(<PortalPageHeader headingRef={headingRef} title="Resources" />);

    // act
    act(() => headingRef.current?.focus());

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Resources" }),
    ).toHaveFocus();
  });

  it("keeps the heading out of focus without a ref", () => {
    // arrange
    render(<PortalPageHeader title="Resources" />);
    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Resources",
    });

    // act
    act(() => heading.focus());

    // assert
    expect(heading).not.toHaveFocus();
  });
  it("sets an eyebrow above the title in the tracked label type", () => {
    // arrange, act
    render(<PortalPageHeader eyebrow="Ana Popescu" title="Profile" />);

    // assert
    const eyebrow = screen.getByText("Ana Popescu");
    expect(eyebrow.tagName).toBe("P");
    expect(eyebrow).toHaveClass(
      "text-label",
      "uppercase",
      "text-text-secondary",
    );
    expect(eyebrow.nextElementSibling).toBe(
      screen.getByRole("heading", { level: 1, name: "Profile" }),
    );
  });
});
