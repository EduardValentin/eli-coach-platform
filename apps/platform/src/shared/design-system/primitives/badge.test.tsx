// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Badge } from "./badge";

afterEach(() => {
  cleanup();
});

describe("badge", () => {
  it("reads its label out as ordinary text", () => {
    // arrange, act
    render(<Badge>Today</Badge>);

    // assert
    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  it("tints a brand-secondary badge with the secondary brand in its deep ink", () => {
    // arrange, act
    render(<Badge tone="brand-secondary">Today</Badge>);

    // assert
    expect(screen.getByText("Today")).toHaveClass(
      "bg-brand-secondary-surface",
      "text-brand-secondary-ink",
    );
  });

  it("sets a success badge's label in the deep success ink on its success tint", () => {
    // arrange, act
    render(<Badge tone="success">Published</Badge>);

    // assert
    expect(screen.getByText("Published")).toHaveClass(
      "bg-feedback-success-soft",
      "text-success-ink",
    );
  });

  it("fills a secondary badge with the secondary surface", () => {
    // arrange, act
    render(<Badge tone="secondary">Awaiting review</Badge>);

    // assert
    expect(screen.getByText("Awaiting review")).toHaveClass(
      "border-transparent",
      "bg-secondary",
      "text-secondary-foreground",
    );
  });

  it("keeps a muted badge quiet against its surface", () => {
    // arrange, act
    render(<Badge tone="muted">Past</Badge>);

    // assert
    expect(screen.getByText("Past")).toHaveClass(
      "border-border-default",
      "text-text-muted",
    );
  });

  it("stays muted when no tone is named", () => {
    // arrange, act
    render(<Badge>Past</Badge>);

    // assert
    expect(screen.getByText("Past")).toHaveClass(
      "border-border-default",
      "text-text-muted",
    );
  });

  it("warms a pending badge with the pending tint and sets its text in the pending ink", () => {
    // arrange, act
    render(<Badge tone="pending">Pending</Badge>);

    // assert
    const badge = screen.getByText("Pending");
    expect(badge).toHaveClass(
      "bg-status-pending-soft",
      "text-status-pending-ink",
    );
    expect(badge).not.toHaveClass("text-status-pending");
  });

  it("tints a danger badge and its icon with the danger colour and keeps the ink primary", () => {
    // arrange, act
    render(<Badge tone="danger">Pain reported</Badge>);

    // assert
    expect(screen.getByText("Pain reported")).toHaveClass(
      "border-feedback-danger/20",
      "bg-feedback-danger/5",
      "text-text-primary",
      "[&>svg]:text-feedback-danger",
    );
  });

  it("draws a count as a small pill in the current ink", () => {
    // arrange, act
    render(<Badge tone="count">3</Badge>);

    // assert
    expect(screen.getByText("3")).toHaveClass(
      "rounded-full",
      "bg-current/10",
      "text-xs",
      "tabular-nums",
    );
  });

  it("draws a count on a filled control on the base surface", () => {
    // arrange, act
    render(<Badge tone="count-on-fill">3</Badge>);

    // assert
    expect(screen.getByText("3")).toHaveClass(
      "rounded-full",
      "bg-surface-base",
      "text-xs",
      "tabular-nums",
    );
  });

  it("names its slot so a container can restyle it", () => {
    // arrange, act
    render(<Badge tone="count">3</Badge>);

    // assert
    expect(screen.getByText("3")).toHaveAttribute("data-slot", "badge");
  });

  it("takes extra classes from the caller", () => {
    // arrange, act
    render(<Badge className="ml-2">Today</Badge>);

    // assert
    expect(screen.getByText("Today")).toHaveClass("ml-2");
  });

  it.each(["tint-slate", "tint-violet", "tint-lime", "tint-cyan"] as const)(
    "fills a %s badge with its soft tint and keeps the ink primary",
    (tone) => {
      // arrange, act
      render(<Badge tone={tone}>Breakfast</Badge>);

      // assert
      expect(screen.getByText("Breakfast")).toHaveClass(
        "border-transparent",
        `bg-${tone}-soft`,
        "text-text-primary",
      );
    },
  );

  it.each(["tint-slate", "tint-violet", "tint-lime", "tint-cyan"] as const)(
    "draws the leading icon of a %s badge in secondary ink",
    (tone) => {
      // arrange, act
      render(<Badge tone={tone}>Breakfast</Badge>);

      // assert
      expect(screen.getByText("Breakfast")).toHaveClass(
        "[&>svg]:text-text-secondary",
      );
    },
  );

  it("tints a training-recovery badge with the recovery colour in its deep ink", () => {
    // arrange, act
    render(<Badge tone="training-recovery">Cardio</Badge>);

    // assert
    expect(screen.getByText("Cardio")).toHaveClass(
      "border-transparent",
      "bg-training-recovery-soft",
      "text-training-recovery-ink",
    );
  });
});
