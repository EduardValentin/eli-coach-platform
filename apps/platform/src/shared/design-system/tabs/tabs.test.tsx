// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./index";

afterEach(() => {
  cleanup();
});

function renderTabs() {
  const user = userEvent.setup();

  render(
    <Tabs defaultValue="upcoming" variant="segmented">
      <TabsList aria-label="Call status">
        <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
        <TabsTrigger value="past">Past</TabsTrigger>
      </TabsList>
      <TabsContent value="upcoming">Two upcoming calls</TabsContent>
      <TabsContent value="past">One past call</TabsContent>
    </Tabs>,
  );

  return user;
}

describe("segmented tabs", () => {
  it("shows the panel of the selected tab and hides the others", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tab", { name: "Upcoming" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Two upcoming calls")).toBeInTheDocument();
    expect(screen.queryByText("One past call")).not.toBeInTheDocument();
  });

  it("moves between tabs from the keyboard", async () => {
    // arrange
    const user = renderTabs();

    // act
    await user.tab();
    await user.keyboard("{ArrowRight}");

    // assert
    expect(screen.getByRole("tab", { name: "Past" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("One past call")).toBeInTheDocument();
  });

  it("wraps its bar instead of overflowing a narrow panel", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tablist")).toHaveClass("max-w-full", "flex-wrap");
  });

  it("draws its bar inside the soft control border", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tablist")).toHaveClass(
      "border",
      "border-control-border-soft",
    );
  });

  it("spans an odd last tab across both columns when the bar pairs up", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tablist")).toHaveClass(
      "max-sm:has-[>*:nth-child(4)]:[&>*:nth-child(odd):last-child]:col-span-2",
    );
  });

  it("lets every tab share the width of the bar", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tab", { name: "Upcoming" })).toHaveClass(
      "flex-auto",
    );
  });

  it("pads each tab narrower below the small breakpoint", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tab", { name: "Upcoming" })).toHaveClass(
      "px-4",
      "sm:px-5",
    );
  });

  it("fills the selected tab with the portal's interaction colour", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tab", { name: "Upcoming" })).toHaveClass(
      "data-[state=active]:bg-primary",
      "data-[state=active]:text-primary-foreground",
    );
  });

  it("inverts a count badge inside the selected tab", () => {
    // arrange, act
    renderTabs();

    // assert
    expect(screen.getByRole("tab", { name: "Upcoming" })).toHaveClass(
      "data-[state=active]:[&_[data-slot=badge]]:bg-surface-base",
      "data-[state=active]:[&_[data-slot=badge]]:text-primary",
      "data-[state=active]:[&_[data-slot=badge]]:opacity-100",
    );
  });
});

function renderWeekRail() {
  const user = userEvent.setup();

  render(
    <Tabs defaultValue="monday" variant="rail">
      <TabsList aria-label="Days of the week">
        <TabsTrigger value="monday">Monday</TabsTrigger>
        <TabsTrigger value="tuesday">Tuesday</TabsTrigger>
        <TabsTrigger value="wednesday">Wednesday</TabsTrigger>
      </TabsList>
      <TabsContent value="monday">Lower body</TabsContent>
      <TabsContent value="tuesday">Rest</TabsContent>
      <TabsContent value="wednesday">Upper body</TabsContent>
    </Tabs>,
  );

  return user;
}

describe("pointer focus", () => {
  it("focuses a pressed tab without the keyboard focus ring", async () => {
    // arrange
    const user = renderTabs();
    const focus = vi.spyOn(HTMLElement.prototype, "focus");

    // act
    await user.click(screen.getByRole("tab", { name: "Past" }));

    // assert
    expect(focus.mock.calls[0]).toEqual([{ focusVisible: false }]);
    expect(screen.getByRole("tab", { name: "Past" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Past" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    focus.mockRestore();
  });
});

describe("rail tabs", () => {
  it("marks the selected day as the active one", () => {
    // arrange, act
    renderWeekRail();

    // assert
    expect(screen.getByRole("tab", { name: "Monday" })).toHaveAttribute(
      "data-state",
      "active",
    );
    expect(screen.getByRole("tab", { name: "Tuesday" })).toHaveAttribute(
      "data-state",
      "inactive",
    );
  });

  it("moves between days from the keyboard", async () => {
    // arrange
    const user = renderWeekRail();

    // act
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}");

    // assert
    expect(screen.getByRole("tab", { name: "Wednesday" })).toHaveAttribute(
      "data-state",
      "active",
    );
    expect(screen.getByText("Upper body")).toBeInTheDocument();
  });

  it("lays its days out as one full-width grid without the pill bar", () => {
    // arrange, act
    renderWeekRail();

    // assert
    expect(screen.getByRole("tablist")).toHaveClass(
      "grid",
      "w-full",
      "bg-transparent",
      "p-0",
    );
    expect(screen.getByRole("tablist")).not.toHaveClass("inline-flex", "w-fit");
  });

  it("fills the selected day with the portal's interaction colour", () => {
    // arrange, act
    renderWeekRail();

    // assert
    const day = screen.getByRole("tab", { name: "Monday" });
    expect(day).toHaveClass(
      "data-[state=active]:bg-primary",
      "data-[state=active]:text-primary-foreground",
    );
    expect(day).not.toHaveClass("data-[state=active]:selected-cell");
  });

  it("draws the selected day's focus line inside its fill and keeps its bottom edge", () => {
    // arrange, act
    renderWeekRail();

    // assert
    expect(screen.getByRole("tab", { name: "Monday" })).toHaveClass(
      "data-[state=active]:[--focus-ring-offset:-4px]!",
      "data-[state=active]:[--focus-ring-halo:inset_0_-6px_0_var(--color-selected-day-edge)]!",
    );
  });
});

function renderViewSwitch() {
  const user = userEvent.setup();

  render(
    <Tabs defaultValue="training" variant="raised">
      <TabsList aria-label="Program view">
        <TabsTrigger value="training">Training</TabsTrigger>
        <TabsTrigger value="nutrition">Nutrition</TabsTrigger>
      </TabsList>
      <TabsContent value="training">Lower body</TabsContent>
      <TabsContent value="nutrition">Breakfast</TabsContent>
    </Tabs>,
  );

  return user;
}

describe("raised tabs", () => {
  it("moves between views from the keyboard", async () => {
    // arrange
    const user = renderViewSwitch();

    // act
    await user.tab();
    await user.keyboard("{ArrowRight}");

    // assert
    expect(screen.getByRole("tab", { name: "Nutrition" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Breakfast")).toBeInTheDocument();
  });

  it("splits a full-width muted track into two equal halves", () => {
    // arrange, act
    renderViewSwitch();

    // assert
    const track = screen.getByRole("tablist");
    expect(track).toHaveClass(
      "grid",
      "w-full",
      "grid-cols-2",
      "h-(--size-control-lg)",
      "rounded-control",
      "bg-surface-muted",
      "p-1",
    );
    expect(track).not.toHaveClass("border");
    expect(track).not.toHaveClass("bg-surface-neutral");
  });

  it("lifts the selected view in white with brand text, never the portal's interaction colour", () => {
    // arrange, act
    renderViewSwitch();

    // assert
    const view = screen.getByRole("tab", { name: "Training" });
    expect(view).toHaveClass(
      "data-[state=active]:bg-surface-base",
      "data-[state=active]:text-brand-primary-hover",
      "data-[state=active]:shadow-card",
      "hover:text-brand-primary-hover",
    );
    expect(view).not.toHaveClass("data-[state=active]:bg-primary");
    expect(view).not.toHaveClass("hover:text-primary");
  });
});
