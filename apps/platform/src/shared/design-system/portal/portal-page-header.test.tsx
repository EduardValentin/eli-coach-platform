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

  it("binds a label to its title in one heading group, 4px apart", () => {
    // arrange, act
    render(
      <PortalPageHeader
        eyebrow="Exercise"
        subtitle="Quads"
        title="Back squat"
      />,
    );

    // assert
    const group = screen.getByText("Exercise").parentElement;
    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Back squat",
    });
    expect(group?.tagName).toBe("HGROUP");
    expect(group).toHaveClass("space-y-1");
    expect(heading.parentElement).toBe(group);
    expect(group?.nextElementSibling).toBe(screen.getByText("Quads"));
    expect(group?.parentElement).toHaveClass("space-y-2");
  });

  it.each([undefined, ""])(
    "renders no heading group for the label %j",
    (eyebrow) => {
      // arrange, act
      render(
        <PortalPageHeader
          eyebrow={eyebrow}
          subtitle="Quads"
          title="Back squat"
        />,
      );

      // assert
      const heading = screen.getByRole("heading", {
        level: 1,
        name: "Back squat",
      });
      expect(screen.getByRole("banner").querySelector("hgroup")).toBeNull();
      expect(heading.parentElement).toHaveClass("space-y-2");
      expect(heading.nextElementSibling).toBe(screen.getByText("Quads"));
    },
  );

  it("renders as before without a visual", () => {
    // arrange, act
    const { container } = render(
      <PortalPageHeader
        actions={<a href="/x">Act</a>}
        eyebrow="Ana Popescu"
        subtitle="Quads"
        title="Back squat"
      />,
    );

    // assert
    expect(container.innerHTML).toMatchInlineSnapshot(
      `"<header class="mb-8 flex gap-4 flex-col md:flex-row md:items-end md:justify-between"><div class="space-y-2"><hgroup class="space-y-1"><p class="text-label uppercase text-text-secondary">Ana Popescu</p><h1 class="font-heading text-3xl tracking-tight text-text-primary lg:text-4xl">Back squat</h1></hgroup><p class="text-text-secondary">Quads</p></div><div class="flex flex-wrap items-center gap-x-3 gap-y-4 md:shrink-0"><a href="/x">Act</a></div></header>"`,
    );
  });

  it("leads the header with the visual, before the one heading", () => {
    // arrange, act
    render(
      <PortalPageHeader
        subtitle="Monday · Lunch"
        title="Chicken pilaf"
        visual={<img alt="Dish" src="/dish.jpg" />}
      />,
    );

    // assert
    const header = screen.getByRole("banner");
    const visual = screen.getByRole("img", { name: "Dish" });
    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Chicken pilaf",
    });
    expect(header).toContainElement(visual);
    expect(visual.compareDocumentPosition(heading)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("takes meta groups beside a visual without nesting blocks in a paragraph", () => {
    // arrange, act
    render(
      <PortalPageHeader
        subtitle={
          <>
            <span>Monday · Lunch</span> <span>1 serving · 35 min</span>
          </>
        }
        title="Chicken pilaf"
        visual={<img alt="Dish" src="/dish.jpg" />}
      />,
    );

    // assert
    const group = screen.getByText("Monday · Lunch").parentElement;
    expect(group?.tagName).toBe("P");
    expect(screen.getByText("1 serving · 35 min").parentElement).toBe(group);
    expect(group).toHaveClass("flex", "flex-wrap", "gap-x-6", "gap-y-1");
  });
});
