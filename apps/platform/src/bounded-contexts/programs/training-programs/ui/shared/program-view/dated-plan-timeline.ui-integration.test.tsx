// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CalendarDay,
  PlanCalendar,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramPlanView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import {
  DatedPlanTimeline,
  type InteractiveWeekAction,
  type StaticWeekAction,
  type TimelineWeekAction,
} from "./dated-plan-timeline";
import {
  HOVER_CARD_OPEN_DELAY_MS,
  userOnFakeTimers,
} from "~test-support/program-reader";

const BLOCKS: ProgramPlanView["blocks"] = [
  { id: "block-1", type: "foundation", weeks: 4, written: true, filled: true },
  { id: "block-2", type: "hypertrophy", weeks: 6, written: true, filled: true },
  { id: "block-3", type: "deload", weeks: 1, written: false, filled: false },
];

const DAY_ONE = CalendarDay.of(2026, 12, 4);

const IN_WEEK_2 = CalendarDay.of(2026, 12, 11);

const WIDE_TIMELINE_PX = 1200;

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
});

describe("the dated plan timeline", () => {
  it("dates each block by its first and last day, and counts the weeks of a block longer than one", () => {
    // arrange
    timelineIsWide();

    // act
    renderTimeline({ today: IN_WEEK_2 });

    // assert
    expect(blockHeads()).toEqual([
      "1Foundation4 weeks · 4–31 Dec",
      "2Hypertrophy6 weeks · 1 Jan–11 Feb",
      "3Deload12–18 Feb",
    ]);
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
    expect(weekNames().filter((name) => name.endsWith("this week"))).toEqual(
      [],
    );
  });

  it("keys the form-day dot without a weekday, since each form week carries its own date", () => {
    // arrange, act
    renderTimeline({ today: IN_WEEK_2 });

    // assert
    expect(
      screen.getByText("Check-in form day, every two weeks"),
    ).toBeInTheDocument();
  });
});

describe("the dated plan timeline that shows a week in the week card", () => {
  it("names every week in full, led by what choosing it does", () => {
    // arrange, act
    renderTimeline({ today: IN_WEEK_2 });

    // assert
    const names = weekNames();
    expect(names).toHaveLength(11);
    expect(names.slice(0, 3)).toEqual([
      "Show in the week card: Week 1 of 11, 4 Dec to 10 Dec, Foundation block, week 1 of 4",
      "Show in the week card: Week 2 of 11, 11 Dec to 17 Dec, Foundation block, week 2 of 4, this week",
      "Show in the week card: Week 3 of 11, 18 Dec to 24 Dec, Foundation block, week 3 of 4, check-in form Mon 21 Dec",
    ]);
    expect(names[10]).toBe(
      "Show in the week card: Week 11 of 11, 12 Feb to 18 Feb, Deload block, check-in form Mon 15 Feb",
    );
  });

  it("dates only the check-in weeks on a row and reads Now beside the number of the week she is in", () => {
    // arrange
    timelineIsWide();

    // act
    renderTimeline({ today: IN_WEEK_2 });

    // assert
    const weeks = foundationWeeks();
    expect(visibleFace(weeks[0])).toEqual(["1", " "]);
    expect(visibleFace(weeks[1])).toEqual(["2Now", " "]);
    expect(visibleFace(weeks[2])).toEqual(["3", "21 Dec"]);
  });

  it("stacks Now under the number and drops the dates when the weeks wrap", () => {
    // arrange, act
    renderTimeline({ today: IN_WEEK_2 });

    // assert
    const weeks = foundationWeeks();
    expect(visibleFace(weeks[1])).toEqual(["2Now"]);
    expect(visibleFace(weeks[2])).toEqual(["3"]);
  });

  it("is one tab stop on the week shown, which it marks as current", async () => {
    // arrange
    const user = userEvent.setup();
    renderTimeline({ today: IN_WEEK_2, shownWeek: 5 });

    // act
    await user.tab();
    const first = document.activeElement;
    await user.tab();

    // assert
    expect(first).toHaveAccessibleName(/^Show in the week card: Week 5 of 11,/);
    expect(first).toHaveAttribute("aria-current", "true");
    expect(document.body).toHaveFocus();
    expect(
      screen
        .getAllByRole("button")
        .filter((week) => week.getAttribute("aria-current") === "true"),
    ).toHaveLength(1);
  });

  it("moves across the weeks with the arrow keys, Home and End, and chooses a week with Enter or Space", async () => {
    // arrange
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderTimeline({ today: IN_WEEK_2, shownWeek: 5, onSelect });
    await user.tab();

    // act
    await user.keyboard("{ArrowRight}{ArrowRight}{Enter}{ArrowLeft} ");
    await user.keyboard("{End}{Enter}{Home}{Enter}");

    // assert
    expect(onSelect.mock.calls).toEqual([[7], [6], [11], [1]]);
  });

  it("chooses a week on a click", async () => {
    // arrange
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderTimeline({ today: IN_WEEK_2, onSelect });

    // act
    await user.click(screen.getByRole("button", { name: /Week 7 of 11,/ }));

    // assert
    expect(onSelect).toHaveBeenCalledWith(7);
  });

  it("peeks a hovered week with its dates and its block", async () => {
    // arrange
    const user = userEvent.setup();
    renderTimeline({ today: IN_WEEK_2, shownWeek: 2 });

    // act
    await user.hover(screen.getByRole("button", { name: /Week 8 of 11,/ }));

    // assert
    expect(peekLines(await findPeek())).toEqual([
      "Week 8 of 1122–28 Jan",
      "2Hypertrophy, week 4 of 6",
    ]);
  });

  it("peeks a week's form day", async () => {
    // arrange
    const user = userEvent.setup();
    renderTimeline({ today: IN_WEEK_2, shownWeek: 2 });

    // act
    await user.hover(screen.getByRole("button", { name: /Week 3 of 11,/ }));

    // assert
    expect(peekLines(await findPeek())).toContain("Check-in form Mon 21 Dec");
  });

  it("peeks a week of a block not written yet as such", async () => {
    // arrange
    const user = userEvent.setup();
    renderTimeline({ today: IN_WEEK_2, shownWeek: 2 });

    // act
    await user.hover(screen.getByRole("button", { name: /Week 11 of 11,/ }));

    // assert
    expect(peekLines(await findPeek())).toEqual([
      "Week 11 of 1112–18 Feb",
      "3Deload",
      "Check-in form Mon 15 Feb",
      "Not written yet",
    ]);
  });

  it("does not peek a week once the pointer and focus have left it", async () => {
    // arrange
    const user = userOnFakeTimers();
    renderTimeline({
      today: IN_WEEK_2,
      shownWeek: 5,
      onSelect: blurActiveElement,
    });
    const week = screen.getByRole("button", { name: /Week 2 of 11,/ });

    // act
    await user.click(week);
    await user.unhover(week);
    await act(() => vi.advanceTimersByTime(HOVER_CARD_OPEN_DELAY_MS));

    // assert
    expect(queryPeek()).not.toBeInTheDocument();
  });

  it("peeks a week on keyboard focus, says when it is already shown and closes the peek on Escape", async () => {
    // arrange
    const user = userEvent.setup();
    renderTimeline({ today: IN_WEEK_2, shownWeek: 5 });

    // act
    await user.tab();

    // assert
    expect(
      await screen.findByText("Shown in the week card"),
    ).toBeInTheDocument();

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => {
      expect(
        screen.queryByText("Shown in the week card"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Week 5 of 11,/ })).toHaveFocus();
  });

  it("peeks only the week that holds focus as focus moves along the weeks", async () => {
    // arrange
    const user = userOnFakeTimers();
    renderTimeline({ today: IN_WEEK_2, shownWeek: 5 });

    // act
    await user.tab();
    await act(() => vi.advanceTimersByTime(HOVER_CARD_OPEN_DELAY_MS));
    await user.keyboard("{ArrowRight}");
    await act(() => vi.advanceTimersByTime(HOVER_CARD_OPEN_DELAY_MS));
    await act(() => vi.advanceTimersByTime(200));

    // assert
    expect(screen.getAllByText(/^Week \d+ of \d+$/)).toHaveLength(1);
    expect(peekLines(await findPeek())[0]).toMatch(/^Week 6 of 11/);
  });
});

describe("the dated plan timeline that links each week", () => {
  it("links every week to its address, named by what following it does", () => {
    // arrange, act
    renderTimeline({
      today: IN_WEEK_2,
      weekAction: {
        kind: "link",
        label: "Open in the program",
        hrefOf: (week) => `/program?week=${week}`,
      },
    });

    // assert
    const toolbar = screen.getByRole("toolbar", { name: "Plan weeks" });
    expect(within(toolbar).getAllByRole("link")).toHaveLength(11);
    expect(
      screen.getByRole("link", {
        name: /^Open in the program: Week 7 of 11,/,
      }),
    ).toHaveAttribute("href", "/program?week=7");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("the dated plan timeline that anchors to the weeks that have pages", () => {
  const anchorWeeks: AnchorWeeks = {
    kind: "anchor",
    hrefOf: (week) => (week >= 5 ? `#week-${week}` : null),
  };

  it("links only the weeks that have pages", () => {
    // arrange, act
    renderStaticTimeline(anchorWeeks);

    // assert
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(7);
    expect(links[0]).toHaveAttribute("href", "#week-5");
  });

  it("marks no current week and offers no week control", () => {
    // arrange, act
    renderStaticTimeline(anchorWeeks);

    // assert
    expect(document.querySelector("[aria-current]")).toBeNull();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });

  it("dates every week by its start and keeps the check-in form days and their key", () => {
    // arrange
    timelineIsWide();

    // act
    renderStaticTimeline(anchorWeeks);

    // assert
    const weeks = foundationWeeks();
    expect(visibleFace(weeks[0])).toEqual(["1", "4 Dec"]);
    expect(visibleFace(weeks[1])).toEqual(["2", "11 Dec"]);
    expect(weeks[2]).toHaveTextContent(/check-in form/);
    expect(weeks[1]).not.toHaveTextContent(/check-in form/);
    expect(
      screen.getByText("Check-in form day, every two weeks"),
    ).toBeInTheDocument();
  });

  it("names the check-in weekday in the key when the action gives it", () => {
    // arrange, act
    renderStaticTimeline({ ...anchorWeeks, checkInWeekday: "mon" });

    // assert
    expect(
      screen.getByText("Check-in form day, every two weeks, on Mondays"),
    ).toBeInTheDocument();
  });
});

describe("the dated plan timeline whose weeks lead nowhere", () => {
  it("links no week and shows every week as an ordinary week", () => {
    // arrange, act
    renderStaticTimeline({ kind: "none", checkInWeekday: "mon" });

    // assert
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(foundationWeeks()[0].querySelector(".bg-surface-subtle")).toBeNull();
    expect(
      screen.getByText("Check-in form day, every two weeks, on Mondays"),
    ).toBeInTheDocument();
  });
});

type TimelineSetup = {
  today: CalendarDay;
  shownWeek?: number;
  onSelect?: (weekOfPlan: number) => void;
  weekAction?: InteractiveWeekAction;
};

type AnchorWeeks = Extract<TimelineWeekAction, { kind: "anchor" }>;

function planCalendar(): PlanCalendar {
  return PlanCalendar.of(
    DAY_ONE,
    BLOCKS.map((block) => block.weeks),
    null,
  );
}

function renderTimeline({
  today,
  shownWeek,
  onSelect = () => {},
  weekAction = { kind: "select", label: "Show in the week card", onSelect },
}: TimelineSetup) {
  render(
    <MemoryRouter>
      <DatedPlanTimeline
        blocks={BLOCKS}
        calendar={planCalendar()}
        shownWeek={shownWeek}
        today={today}
        weekAction={weekAction}
      />
    </MemoryRouter>,
  );
}

function renderStaticTimeline(weekAction: StaticWeekAction) {
  render(
    <DatedPlanTimeline
      blocks={BLOCKS}
      calendar={planCalendar()}
      weekAction={weekAction}
    />,
  );
}

/** Choosing a week moves focus off it, as the program viewer does when it focuses the week's heading. */
function blurActiveElement() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

/** jsdom lays nothing out, so the timeline measures itself as wide as a desktop panel only when told. */
function timelineIsWide() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(
        private readonly report: (
          entries: { contentRect: { width: number } }[],
        ) => void,
      ) {}

      observe() {
        this.report([{ contentRect: { width: WIDE_TIMELINE_PX } }]);
      }

      disconnect() {}
    },
  );
}

function weekNames(): string[] {
  return within(screen.getByRole("toolbar", { name: "Plan weeks" }))
    .getAllByRole("button")
    .map((week) => week.getAttribute("aria-label") ?? "");
}

function foundationWeeks(): HTMLElement[] {
  return within(
    screen.getByRole("list", { name: "Foundation weeks" }),
  ).getAllByRole("listitem");
}

function blockItems(): HTMLElement[] {
  const blocks = screen.getByRole("list", { name: "Plan blocks" });

  return within(blocks)
    .getAllByRole("listitem")
    .filter((item) => item.parentElement === blocks);
}

function blockHeads(): (string | null)[] {
  return blockItems().map(
    (block) => block.firstElementChild?.textContent ?? null,
  );
}

function currentSteps(): (string | null)[] {
  return blockItems()
    .filter((block) => block.getAttribute("aria-current") === "step")
    .map((block) => block.firstElementChild?.textContent ?? null);
}

function visibleFace(week: HTMLElement): (string | null)[] {
  return [...week.querySelectorAll("[aria-hidden='true']")]
    .filter(
      (part) => part.parentElement?.closest("[aria-hidden='true']") === null,
    )
    .map((part) => part.textContent)
    .filter((text) => text !== "");
}

async function findPeek(): Promise<HTMLElement> {
  return waitFor(() => {
    const peek = queryPeek();
    if (!peek) throw new Error("No week is peeked.");

    return peek;
  });
}

function queryPeek(): HTMLElement | null {
  const title = screen.queryByText(/^Week \d+ of \d+$/);

  return title?.closest<HTMLElement>("[aria-hidden='true']") ?? null;
}

function peekLines(peek: HTMLElement): string[] {
  return [...peek.querySelectorAll("p")].map((line) => line.textContent ?? "");
}
