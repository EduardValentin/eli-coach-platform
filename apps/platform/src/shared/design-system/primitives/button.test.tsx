// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Button, buttonVariants } from "./button";

afterEach(() => {
  cleanup();
});

describe("button corner", () => {
  it("rounds every text button to the button corner", () => {
    // arrange
    // act
    render(<Button>Save</Button>);

    // assert
    expect(screen.getByRole("button", { name: "Save" })).toHaveClass(
      "rounded-field",
    );
  });

  it("gives a button-styled link the same corner", () => {
    // arrange
    // act
    const classes = buttonVariants({ variant: "outline" }).split(" ");

    // assert
    expect(classes).toContain("rounded-field");
    expect(classes).not.toContain("rounded-full");
  });

  it("rounds an icon button fully", () => {
    // arrange
    // act
    render(
      <Button aria-label="Sort ascending" size="icon-sm">
        <svg aria-hidden="true" />
      </Button>,
    );

    // assert
    expect(screen.getByRole("button", { name: "Sort ascending" })).toHaveClass(
      "rounded-full",
      "size-(--size-control-sm)",
    );
  });
});

describe("button icon glyph", () => {
  it.each(["xs", "sm", "md", "icon-xs", "icon-sm"] as const)(
    "sizes an unsized glyph in the %s button to 16px",
    (size) => {
      // arrange
      // act
      const classes = buttonVariants({ size }).split(" ");

      // assert
      expect(classes).toContain("[&_svg:not([class*='size-'])]:size-4");
    },
  );

  it("sizes an unsized glyph in the medium round button to 20px", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "icon-md" }).split(" ");

    // assert
    expect(classes).toContain("[&_svg:not([class*='size-'])]:size-5");
    expect(classes).not.toContain("[&_svg:not([class*='size-'])]:size-4");
  });

  it.each(["lg", "xl"] as const)(
    "leaves the glyph of the %s text button to the caller",
    (size) => {
      // arrange
      // act
      const classes = buttonVariants({ size }).split(" ");

      // assert
      expect(classes.some((name) => name.startsWith("[&_svg:not("))).toBe(
        false,
      );
    },
  );
});

describe("button ladder", () => {
  it("fills a primary button with the portal interaction colour", () => {
    // arrange
    // act
    render(<Button variant="primary">Save</Button>);

    // assert
    expect(screen.getByRole("button", { name: "Save" })).toHaveClass(
      "bg-primary",
      "text-primary-foreground",
      "not-aria-disabled:hover:bg-primary-hover",
    );
  });

  it("leaves a ghost button unfilled until it is hovered", () => {
    // arrange
    // act
    render(<Button variant="ghost">Clear</Button>);

    // assert
    expect(screen.getByRole("button", { name: "Clear" })).toHaveClass(
      "text-text-label",
      "not-aria-disabled:hover:bg-surface-quiet",
      "not-aria-disabled:hover:text-text-primary",
    );
  });

  it("rests a muted ghost button in secondary ink until it is hovered", () => {
    // arrange
    // act
    render(<Button variant="ghost-muted">Sign out</Button>);

    // assert
    const button = screen.getByRole("button", { name: "Sign out" });
    expect(button).toHaveClass(
      "text-text-secondary",
      "not-aria-disabled:hover:bg-surface-quiet",
      "not-aria-disabled:hover:text-text-primary",
    );
    expect(button).not.toHaveClass("text-text-label");
  });

  it("gives the small size its height and its own text size", () => {
    // arrange
    // act
    render(<Button size="sm">Clear filters</Button>);

    // assert
    expect(screen.getByRole("button", { name: "Clear filters" })).toHaveClass(
      "h-(--size-control-sm)",
      "text-md/5",
    );
  });

  it("keeps the public site's default size and text", () => {
    // arrange
    // act
    render(<Button>Book a call</Button>);

    // assert
    expect(screen.getByRole("button", { name: "Book a call" })).toHaveClass(
      "h-(--size-control-md)",
      "text-base",
    );
  });

  it("lets an explicit text size override the size's own", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "xs", textSize: "base" }).split(" ");

    // assert
    expect(classes).toContain("text-base");
    expect(classes).not.toContain("text-md/5");
  });

  it("merges a caller's classes into a button-styled link", () => {
    // arrange
    // act
    const classes = buttonVariants({
      className: "px-2.5 gap-1",
      size: "xs",
    }).split(" ");

    // assert
    expect(classes).toContain("px-2.5");
    expect(classes).toContain("gap-1");
    expect(classes).not.toContain("px-3");
    expect(classes).not.toContain("gap-2");
  });
});

describe("button call-to-action options", () => {
  it("rounds a button to the control corner when asked", () => {
    // arrange
    // act
    const classes = buttonVariants({ corner: "control" }).split(" ");

    // assert
    expect(classes).toContain("rounded-control");
    expect(classes).not.toContain("rounded-field");
  });

  it("keeps an icon button fully round whatever the corner", () => {
    // arrange
    // act
    const classes = buttonVariants({
      corner: "control",
      size: "icon-sm",
    }).split(" ");

    // assert
    expect(classes).toContain("rounded-full");
    expect(classes).not.toContain("rounded-control");
  });

  it("gives the extra large size its height, padding and text size", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "xl" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining(["h-(--size-control-xl)", "px-12", "text-lg"]),
    );
  });

  it("keeps the wide medium size's padding beside an icon", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "md-wide" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining(["h-(--size-control-md)", "px-6", "text-base"]),
    );
    expect(classes.some((name) => name.startsWith("has-"))).toBe(false);
  });

  it("lets the medium grow size wrap its label and outgrow its minimum height", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "md-grow" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "min-h-(--size-control-md)",
        "px-5",
        "py-2",
        "text-base",
        "whitespace-normal",
      ]),
    );
    expect(classes).not.toContain("h-(--size-control-md)");
    expect(classes).not.toContain("whitespace-nowrap");
  });

  it("rests a card elevation button on the card shadow without a hover lift", () => {
    // arrange
    // act
    const classes = buttonVariants({ elevation: "card" }).split(" ");

    // assert
    expect(classes).toContain("shadow-card");
    expect(classes.some((name) => name.includes("hover:shadow"))).toBe(false);
  });

  it("presses a scale button down only when motion is welcome", () => {
    // arrange
    // act
    const classes = buttonVariants({ press: "scale" }).split(" ");

    // assert
    expect(classes).toContain(
      "motion-safe:not-aria-disabled:active:scale-[0.98]",
    );
    expect(classes).not.toContain("active:scale-[0.98]");
  });

  it("fills an ink button with the text colour and turns it brand on hover", () => {
    // arrange
    // act
    const classes = buttonVariants({ variant: "ink" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-text-primary",
        "text-surface-base",
        "not-aria-disabled:hover:bg-brand-primary",
      ]),
    );
  });

  it("keeps a ghost-ink button quiet at rest and fills it with the ink pairing on hover", () => {
    // arrange
    // act
    const classes = buttonVariants({ variant: "ghost-ink" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "text-text-label",
        "not-aria-disabled:hover:bg-text-primary",
        "not-aria-disabled:hover:text-surface-base",
      ]),
    );
    expect(classes).not.toContain("not-aria-disabled:hover:bg-surface-quiet");
  });

  it("fills an on-brand button with the base surface and brand text", () => {
    // arrange
    // act
    const classes = buttonVariants({ variant: "on-brand" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-surface-base",
        "text-brand-primary",
        "not-aria-disabled:hover:bg-surface-subtle",
      ]),
    );
  });
});

describe("button marked aria-disabled", () => {
  it("keeps the disabled look while staying focusable", async () => {
    // arrange
    render(<Button aria-disabled="true">Request check-in</Button>);
    const button = screen.getByRole("button", { name: "Request check-in" });

    // act
    button.focus();

    // assert
    expect(button).toHaveFocus();
    expect(button).toHaveClass(
      "aria-disabled:opacity-50",
      "aria-disabled:cursor-not-allowed",
    );
  });

  it("changes on hover only while it is not aria-disabled", () => {
    // arrange
    // act
    const classes = buttonVariants({
      elevation: "raised",
      variant: "outline",
    }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "not-aria-disabled:hover:bg-surface-quiet",
        "not-aria-disabled:hover:text-text-primary",
        "not-aria-disabled:hover:shadow-action-hover",
      ]),
    );
    expect(classes.filter((name) => name.startsWith("hover:"))).toEqual([]);
  });

  it("lets a caller's hover replace the variant's", () => {
    // arrange
    // act
    const classes = buttonVariants({
      className: "hover:bg-surface-muted",
      variant: "outline",
    }).split(" ");

    // assert
    expect(classes).toContain("hover:bg-surface-muted");
    expect(classes).not.toContain("not-aria-disabled:hover:bg-surface-quiet");
  });
});

describe("button marked aria-invalid", () => {
  it("draws its border in the danger colour", () => {
    // arrange
    // act
    render(
      <Button aria-invalid variant="outline">
        Replace
      </Button>,
    );

    // assert
    expect(screen.getByRole("button", { name: "Replace" })).toHaveClass(
      "border",
      "aria-invalid:border-feedback-danger",
    );
  });

  it.each(["ghost", "ghost-brand", "ghost-ink", "ghost-muted"] as const)(
    "turns the borderless %s look's ink danger-toned",
    (variant) => {
      // arrange
      // act
      render(
        <Button aria-invalid variant={variant}>
          Replace
        </Button>,
      );

      // assert
      expect(screen.getByRole("button", { name: "Replace" })).toHaveClass(
        "aria-invalid:text-feedback-danger",
      );
    },
  );
});

describe("button disclosure variant", () => {
  it("renders the disclosure look with regular weight", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "xs", variant: "disclosure" }).split(
      " ",
    );

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "font-normal",
        "text-text-secondary",
        "not-aria-disabled:hover:bg-surface-quiet",
        "not-aria-disabled:hover:text-text-primary",
        "data-[state=open]:text-text-primary",
        "[&>svg:last-child]:transition-transform",
        "motion-reduce:[&>svg:last-child]:transition-none",
        "data-[state=open]:[&>svg:last-child]:rotate-180",
      ]),
    );
    expect(classes).not.toContain("font-medium");
  });

  it("lets an explicit weight replace the regular weight", () => {
    // arrange
    // act
    const classes = buttonVariants({
      variant: "disclosure",
      weight: "semibold",
    }).split(" ");

    // assert
    expect(classes).toContain("font-semibold");
    expect(classes).not.toContain("font-normal");
  });
});

describe("button soft-brand variant", () => {
  it("renders brand ink on a resting brand surface", () => {
    // arrange
    // act
    const classes = buttonVariants({ variant: "soft-brand" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-brand-primary-surface",
        "text-brand-primary-hover",
        "not-aria-disabled:hover:bg-brand-primary/15",
      ]),
    );
  });
});

describe("button drop variant", () => {
  it("renders the dashed drop target with its drag states", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "sm", variant: "drop" }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "w-full",
        "border",
        "border-dashed",
        "border-control-border-soft",
        "bg-surface-subtle",
        "text-text-secondary",
        "not-aria-disabled:hover:border-primary",
        "not-aria-disabled:hover:bg-primary-soft",
        "not-aria-disabled:hover:text-primary",
        "data-[drop=ready]:border-primary/40",
        "data-[drop=ready]:bg-primary-soft",
        "data-[drop=over]:border-primary",
        "data-[drop=over]:bg-primary-soft",
        "data-[drop=over]:text-primary",
      ]),
    );
  });

  it("sets the medium drop button's text to small", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "md", variant: "drop" }).split(" ");

    // assert
    expect(classes).toContain("text-md/5");
    expect(classes).not.toContain("text-base");
  });

  it.each(["xs", "sm", "inline"] as const)(
    "sets the %s size's label on the 15px step",
    (size) => {
      // arrange
      // act
      const classes = buttonVariants({ size }).split(" ");

      // assert
      expect(classes).toContain("text-md/5");
      expect(classes).not.toContain("text-sm");
    },
  );

  it("sets the small text size option on the 15px step", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "md", textSize: "sm" }).split(" ");

    // assert
    expect(classes).toContain("text-md/5");
    expect(classes).not.toContain("text-base");
  });

  it("lets a caller's own text class replace the small label step", () => {
    // arrange
    // act
    const classes = buttonVariants({ size: "sm", className: "text-lg" }).split(
      " ",
    );

    // assert
    expect(classes).toContain("text-lg");
    expect(classes).not.toContain("text-md/5");
  });
});

describe("glass button", () => {
  it("lays a dark tint under its white label so the label stays readable over any photo", () => {
    // arrange
    const variant = "glass";

    // act
    const classes = buttonVariants({ variant }).split(" ");

    // assert
    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-surface-inverted/5",
        "not-aria-disabled:hover:bg-surface-inverted/15",
        "text-text-inverted",
      ]),
    );
    expect(classes).not.toContain("bg-text-inverted/15");
  });
});
