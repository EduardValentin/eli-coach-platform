// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import {
  CalendarDay,
  PlanCalendar,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramPlanView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { DatedPlanTimeline } from "./dated-plan-timeline";

const BLOCKS: ProgramPlanView["blocks"] = [
  { id: "block-1", type: "foundation", weeks: 4, written: false },
  { id: "block-2", type: "hypertrophy", weeks: 6, written: false },
  { id: "block-3", type: "deload", weeks: 1, written: false },
];

const DAY_ONE = CalendarDay.of(2026, 12, 4);

afterEach(() => {
  cleanup();
});

describe("the dated plan timeline", () => {
  it("dates each block by its first and last day, and counts the weeks of a block longer than one", () => {
    // arrange, act
    renderTimeline({ today: CalendarDay.of(2026, 12, 11) });

    // assert
    expect(blockHeads()).toEqual([
      "1Foundation4 weeks · 4–31 Dec",
      "2Hypertrophy6 weeks · 1 Jan–11 Feb",
      "3Deload12–18 Feb",
    ]);
  });

  it("names every week for a screen reader with its dates, its block and its form day, and marks the week she is in", () => {
    // arrange, act
    renderTimeline({ today: CalendarDay.of(2026, 12, 11) });

    // assert
    expect(spokenWeeks("Foundation weeks")).toEqual([
      "Week 1 of 11, 4 Dec to 10 Dec, Foundation block, week 1 of 4",
      "Week 2 of 11, 11 Dec to 17 Dec, Foundation block, week 2 of 4, this week",
      "Week 3 of 11, 18 Dec to 24 Dec, Foundation block, week 3 of 4, check-in form Mon 21 Dec",
      "Week 4 of 11, 25 Dec to 31 Dec, Foundation block, week 4 of 4",
    ]);
    expect(spokenWeeks("Deload weeks")).toEqual([
      "Week 11 of 11, 12 Feb to 18 Feb, Deload block, check-in form Mon 15 Feb",
    ]);
  });

  it("shows each week's number over its start date, and Now in place of the date in the week she is in", () => {
    // arrange, act
    renderTimeline({ today: CalendarDay.of(2026, 12, 11) });

    // assert
    const weeks = within(
      screen.getByRole("list", { name: "Foundation weeks" }),
    ).getAllByRole("listitem");
    expect(visibleFace(weeks[0])).toEqual(["1", "4 Dec"]);
    expect(visibleFace(weeks[1])).toEqual(["2", "Now"]);
  });

  it("marks the block she is in as the current step, and none once the plan has ended", () => {
    // arrange
    renderTimeline({ today: CalendarDay.of(2027, 1, 8) });
    const during = currentSteps();
    cleanup();

    // act
    renderTimeline({ today: CalendarDay.of(2027, 2, 19) });

    // assert
    expect(during).toEqual(["2Hypertrophy6 weeks · 1 Jan–11 Feb"]);
    expect(currentSteps()).toEqual([]);
    expect(screen.queryByText(/this week/)).not.toBeInTheDocument();
  });

  it.each([
    [null, "Check-in form day, every two weeks, on Mondays"],
    ["fri", "Check-in form day, every two weeks, on Fridays"],
  ] as const)(
    "keys the form-day dot with her weekday, %s",
    (weekday: Weekday | null, key) => {
      // arrange, act
      renderTimeline({ today: CalendarDay.of(2026, 12, 11), weekday });

      // assert
      expect(screen.getByText(key)).toBeInTheDocument();
    },
  );

  it("draws no week as a control, so the keyboard passes over the timeline", async () => {
    // arrange
    const user = userEvent.setup();
    renderTimeline({ today: CalendarDay.of(2026, 12, 11) });

    // act
    await user.tab();

    // assert
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(document.body).toHaveFocus();
  });
});

function renderTimeline({
  today,
  weekday = null,
}: {
  today: CalendarDay;
  weekday?: Weekday | null;
}) {
  const calendar = PlanCalendar.of(
    DAY_ONE,
    BLOCKS.map((block) => block.weeks),
    weekday,
  );

  render(
    <DatedPlanTimeline blocks={BLOCKS} calendar={calendar} today={today} />,
  );
}

function blockItems(): HTMLElement[] {
  return within(screen.getByRole("list", { name: "Plan blocks" }))
    .getAllByRole("listitem")
    .filter((item) => item.dataset.parity === "plan-block");
}

function blockHeads(): (string | null)[] {
  return blockItems().map(
    (block) =>
      block.querySelector("[data-parity='plan-block-head']")?.textContent ??
      null,
  );
}

function currentSteps(): (string | null)[] {
  return blockItems()
    .filter((block) => block.getAttribute("aria-current") === "step")
    .map(
      (block) =>
        block.querySelector("[data-parity='plan-block-head']")?.textContent ??
        null,
    );
}

function spokenWeeks(listName: string): (string | null)[] {
  return within(screen.getByRole("list", { name: listName }))
    .getAllByRole("listitem")
    .map((week) => week.querySelector(".sr-only")?.textContent ?? null);
}

function visibleFace(week: HTMLElement): (string | null)[] {
  return [...week.querySelectorAll("[aria-hidden='true']")]
    .map((part) => part.textContent)
    .filter((text) => text !== "");
}
