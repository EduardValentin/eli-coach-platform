// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen } from "@testing-library/react";
import { Dialog as RadixDialog } from "radix-ui";
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ResponsiveSheetDialog } from "./responsive-sheet-dialog";
import {
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "./sheet-dialog-parts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, "matchMedia");
});

type Screen = "phone" | "desktop";

function screenIs(shown: Screen) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      addEventListener: () => {},
      matches: shown === "phone" && query.includes("<"),
      media: query,
      removeEventListener: () => {},
    }),
  });
}

function renderSheet(body: ReactNode) {
  return render(
    <ResponsiveSheetDialog onOpenChange={() => {}} open title="Publish">
      <SheetDialogHeader title="Publish" />
      {body}
      <SheetDialogFooter>
        <button type="button">Publish</button>
      </SheetDialogFooter>
    </ResponsiveSheetDialog>,
  );
}

function sheetFooter(): HTMLElement | null {
  return screen.getByRole("button", { name: "Publish" }).parentElement;
}

function layOutBody({ body, content }: { body: number; content: number }) {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(body);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(
    content,
  );
}

function watchResizes() {
  const measures = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly measure: () => void) {}
      observe() {
        measures.add(this.measure);
      }
      unobserve() {}
      disconnect() {
        measures.delete(this.measure);
      }
    },
  );

  return () => act(() => measures.forEach((measure) => measure()));
}

function renderInDialog(header: ReactNode) {
  return render(<RadixDialog.Root>{header}</RadixDialog.Root>);
}

describe("SheetDialogHeader", () => {
  it("describes its title by the element a caller names", () => {
    // arrange
    // act
    renderInDialog(
      <SheetDialogHeader
        title="Back squat"
        titleDescribedBy="archived-badge"
      />,
    );

    // assert
    expect(screen.getByRole("heading", { name: "Back squat" })).toHaveAttribute(
      "aria-describedby",
      "archived-badge",
    );
  });

  it("leaves its title undescribed when no caller names an element", () => {
    // arrange
    // act
    renderInDialog(<SheetDialogHeader title="Back squat" />);

    // assert
    expect(
      screen.getByRole("heading", { name: "Back squat" }),
    ).not.toHaveAttribute("aria-describedby");
  });

  it("heads the sheet with its visible title and description above a rule", () => {
    // arrange
    // act
    renderInDialog(
      <SheetDialogHeader
        description="Same time of day, same tape."
        title="Add measurements"
      />,
    );

    // assert
    const title = screen.getByRole("heading", {
      level: 2,
      name: "Add measurements",
    });
    const description = screen.getByText("Same time of day, same tape.");
    expect(title).toHaveClass(
      "pr-10",
      "text-lg",
      "leading-snug",
      "font-semibold",
      "text-text-primary",
      "md:text-xl",
    );
    expect(description).toHaveClass(
      "mt-1",
      "text-xs",
      "text-text-secondary",
      "sm:text-sm",
    );
    expect(title.parentElement).toHaveClass(
      "relative",
      "shrink-0",
      "border-b",
      "border-border-subtle",
      "px-5",
      "pt-6",
      "pb-4",
      "md:px-8",
      "md:pt-8",
    );
  });

  it("hands its title to a caller that focuses it, reachable by script but not by Tab and without an outline", () => {
    // arrange
    const titleRef = createRef<HTMLHeadingElement>();

    // act
    renderInDialog(
      <SheetDialogHeader title="Request a check-in" titleRef={titleRef} />,
    );

    // assert
    const title = screen.getByRole("heading", { name: "Request a check-in" });
    expect(titleRef.current).toBe(title);
    expect(title).toHaveAttribute("tabindex", "-1");
    expect(title).toHaveClass("outline-none");
  });

  it("keeps its title out of the focus order when no caller focuses it", () => {
    // arrange
    // act
    renderInDialog(<SheetDialogHeader title="Add measurements" />);

    // assert
    expect(
      screen.getByRole("heading", { name: "Add measurements" }),
    ).not.toHaveAttribute("tabindex");
  });

  it("draws its rule in the faint stroke when the sheet asks for it", () => {
    // arrange
    // act
    renderInDialog(
      <SheetDialogHeader rule="faint" title="Request a check-in" />,
    );

    // assert
    const band = screen.getByRole("heading", {
      name: "Request a check-in",
    }).parentElement;
    expect(band).toHaveClass("border-b", "border-stroke-faint");
    expect(band).not.toHaveClass("border-border-subtle");
  });

  it("shows a caller's eyebrow above the title", () => {
    // arrange
    // act
    renderInDialog(
      <SheetDialogHeader eyebrow={<p>Strength day</p>} title="Add exercise" />,
    );

    // assert
    const eyebrow = screen.getByText("Strength day");
    const title = screen.getByRole("heading", { name: "Add exercise" });
    expect(eyebrow.nextElementSibling).toBe(title);
  });

  it("leaves the description out when there is none", () => {
    // arrange
    // act
    renderInDialog(<SheetDialogHeader title="Add resource" />);

    // assert
    expect(
      screen.getByRole("heading", { name: "Add resource" }).parentElement
        ?.children,
    ).toHaveLength(1);
  });
});

describe("SheetDialogBody", () => {
  it("scrolls its content under the fixed header", () => {
    // arrange
    // act
    render(
      <SheetDialogBody>
        <p>Fields</p>
      </SheetDialogBody>,
    );

    // assert
    expect(screen.getByText("Fields").parentElement).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
      "px-5",
      "pt-5",
      "pb-6",
      "md:px-8",
      "md:pt-6",
      "md:pb-8",
    );
  });

  it("leaves no space under its last row when the sheet asks for none", () => {
    // arrange
    // act
    render(
      <SheetDialogBody endSpace="none">
        <p>Fields</p>
      </SheetDialogBody>,
    );

    // assert
    const body = screen.getByText("Fields").parentElement;
    expect(body).toHaveClass("px-5", "pt-5", "md:px-8", "md:pt-6");
    expect(body).not.toHaveClass("pb-6");
    expect(body).not.toHaveClass("md:pb-8");
  });

  it.each<Screen>(["desktop", "phone"])(
    "is a focusable region named by the %s sheet's title while text read by keyboard overflows",
    (shown) => {
      // arrange
      screenIs(shown);
      layOutBody({ body: 400, content: 900 });

      // act
      renderSheet(
        <SheetDialogBody scroll="keyboard">
          <p>Monday</p>
        </SheetDialogBody>,
      );

      // assert
      const body = screen.getByRole("region", { name: "Publish" });
      expect(body).toHaveAttribute("tabindex", "0");
      expect(body).toHaveClass("overflow-y-auto");
      expect(body).toContainElement(screen.getByText("Monday"));
    },
  );

  it("stays out of the focus order while text read by keyboard fits", () => {
    // arrange
    screenIs("desktop");
    layOutBody({ body: 400, content: 400 });

    // act
    renderSheet(
      <SheetDialogBody scroll="keyboard">
        <p>Monday</p>
      </SheetDialogBody>,
    );

    // assert
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.getByText("Monday").closest("[tabindex='0']")).toBeNull();
  });

  it("joins and leaves the focus order as its text starts and stops overflowing", () => {
    // arrange
    const resize = watchResizes();
    screenIs("desktop");
    layOutBody({ body: 400, content: 400 });
    renderSheet(
      <SheetDialogBody scroll="keyboard">
        <p>Monday</p>
      </SheetDialogBody>,
    );

    // act
    layOutBody({ body: 400, content: 900 });
    resize();

    // assert
    expect(screen.getByRole("region", { name: "Publish" })).toBeInTheDocument();

    // act
    layOutBody({ body: 900, content: 900 });
    resize();

    // assert
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("stays out of the focus order by default, even when it overflows", () => {
    // arrange
    screenIs("desktop");
    layOutBody({ body: 400, content: 900 });

    // act
    renderSheet(
      <SheetDialogBody>
        <p>Fields</p>
      </SheetDialogBody>,
    );

    // assert
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.getByText("Fields").parentElement).not.toHaveAttribute(
      "tabindex",
    );
  });
});

describe("SheetDialogFooter", () => {
  it("pins its content under the body on the base surface above a rule", () => {
    // arrange
    // act
    render(
      <SheetDialogFooter>
        <button type="button">Request</button>
      </SheetDialogFooter>,
    );

    // assert
    expect(
      screen.getByRole("button", { name: "Request" }).parentElement,
    ).toHaveClass(
      "shrink-0",
      "border-t",
      "border-border-subtle",
      "bg-surface-base",
      "px-5",
      "py-3",
      "md:px-8",
      "md:py-4",
    );
  });

  it("draws its rule in the faint stroke when the sheet asks for it", () => {
    // arrange
    // act
    render(
      <SheetDialogFooter rule="faint">
        <button type="button">Request</button>
      </SheetDialogFooter>,
    );

    // assert
    const footer = screen.getByRole("button", {
      name: "Request",
    }).parentElement;
    expect(footer).toHaveClass("border-t", "border-stroke-faint");
    expect(footer).not.toHaveClass("border-border-subtle");
  });
});

describe("SheetDialogFooter in a sheet", () => {
  it.each<Screen>(["desktop", "phone"])(
    "draws no rule of its own on the %s sheet when there is no body, so the header's rule is the only one",
    (shown) => {
      // arrange
      screenIs(shown);

      // act
      renderSheet(null);

      // assert
      expect(sheetFooter()).not.toHaveClass("border-t");
    },
  );

  it.each<Screen>(["desktop", "phone"])(
    "keeps its rule on the %s sheet under a body",
    (shown) => {
      // arrange
      screenIs(shown);

      // act
      renderSheet(
        <SheetDialogBody>
          <p>Before you can publish</p>
        </SheetDialogBody>,
      );

      // assert
      expect(sheetFooter()).toHaveClass("border-t", "border-border-subtle");
    },
  );
});

describe("SheetDialogActions", () => {
  it("puts the first action last: below the others on phones, to their right on wider screens", () => {
    // arrange
    // act
    render(
      <SheetDialogActions>
        <button type="submit">Save</button>
        <button type="button">Cancel</button>
      </SheetDialogActions>,
    );

    // assert
    expect(
      screen.getByRole("button", { name: "Save" }).parentElement,
    ).toHaveClass("flex", "flex-col-reverse", "gap-3", "sm:flex-row-reverse");
  });
});
