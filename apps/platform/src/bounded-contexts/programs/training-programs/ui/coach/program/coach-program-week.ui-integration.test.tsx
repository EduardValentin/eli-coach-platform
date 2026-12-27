// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ProgramPageView } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { examplePublishedPage } from "~test-support/published-program-page";
import { SAMPLE_GUIDE_TEXTS } from "~test-support/sample-program-texts";

import { CoachProgram } from "./coach-program";
import {
  spokenText,
  timelineWeek,
  viewerIsIn,
  weekHeading,
  weekSection,
} from "~test-support/program-reader";

const WEDNESDAY_16_DECEMBER = "2026-12-16T10:00:00.000Z";
const MONDAY_21_DECEMBER = "2026-12-21T10:00:00.000Z";

let renderedRouter: ReturnType<typeof createBrowserRouter> | undefined;

const BLOCK_TEXTS = {
  introText: "**Building your base**\nLearn to move well.",
  clientNote: "Take the stairs.",
  split: {
    shape: "full-body" as const,
    name: "",
    text: "Every session trains your whole body.",
  },
  missedDayNote: "**If you miss a session:** Just continue with the next one.",
};

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  renderedRouter?.dispose();
  renderedRouter = undefined;
  window.history.replaceState(null, "", "/");
});

describe("the week card of the coach's program page", () => {
  it.each([
    ["the week she is in", WEDNESDAY_16_DECEMBER, "Plan week 2 of 11"],
    [
      "week 1 before week 1 ends",
      "2026-12-10T21:00:00.000Z",
      "Plan week 1 of 11",
    ],
  ])("opens on %s", async (_case, now, heading) => {
    // arrange, act
    await renderPage(examplePublishedPage({ now }));

    // assert
    expect(weekHeading()).toHaveTextContent(heading);
  });

  it("opens on the last week once the plan has ended, says when it ended and marks no day as today", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: "2027-02-19T12:00:00.000Z" }));

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 11 of 11");
    expect(weekSection()).toHaveTextContent("Ended 18 February");
    expect(weekSection().querySelector("[aria-current]")).toBeNull();
  });

  it("opens on week 1 before her calendar reaches day 1, says when it starts and marks no day as today", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: "2026-12-03T10:00:00.000Z" }));

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 1 of 11");
    expect(weekSection()).toHaveTextContent("Starts 4 December");
    expect(screen.queryByRole("tab", { current: "date" })).toBeNull();
    expect(screen.queryByText("Today")).toBeNull();
  });

  it("puts the plan after the week card and the day", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    const plan = screen.getByRole("heading", { name: "Plan" });
    expect(
      weekSection().compareDocumentPosition(openedDay()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      openedDay().compareDocumentPosition(plan) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("reads the week's dates, its block and week of the block, the split and the daily steps", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: "2026-12-04T13:00:00.000Z" }));

    // assert
    const section = weekSection();
    expect(within(section).getByText("4–10 Dec 2026")).toBeInTheDocument();
    expect(
      within(section).getByText("Foundation, week 1 of 4"),
    ).toBeInTheDocument();
    expect(within(section).getByText("Full Body")).toBeInTheDocument();
    const steps = within(section).getByText("Daily steps", { selector: "dt" });
    expect(steps.nextElementSibling).toHaveTextContent("8,000");
  });

  it("names a one-week block without a week of the block", async () => {
    // arrange, act
    await renderPage(examplePublishedPage(), "/?week=11");

    // assert
    expect(within(weekSection()).getByText("Deload")).toBeInTheDocument();
  });

  it.each([
    ["Previous week", "on week 1", "/?week=1", "Next week"],
    ["Next week", "on the last week", "/?week=11", "Previous week"],
  ])("has no %s button %s", async (action, _case, address, otherAction) => {
    // arrange, act
    await renderPage(examplePublishedPage(), address);

    // assert
    expect(screen.queryByRole("button", { name: action })).toBeNull();
    expect(
      screen.getByRole("button", { name: otherAction }),
    ).toBeInTheDocument();
  });

  it("moves one week with Previous week and Next week", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage(), "/?week=5");

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    const next = weekHeading().textContent;
    await user.click(screen.getByRole("button", { name: "Previous week" }));

    // assert
    expect(next).toBe("Plan week 6 of 11");
    expect(weekHeading()).toHaveTextContent("Plan week 5 of 11");
  });

  describe("keeps keyboard focus when a week arrow is pressed", () => {
    it("on the arrow while it stays on the page", async () => {
      // arrange
      const user = userEvent.setup();
      await renderPage(examplePublishedPage(), "/?week=5");
      const next = screen.getByRole("button", { name: "Next week" });
      next.focus();

      // act
      await user.keyboard("{Enter}");

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 6 of 11");
      expect(screen.getByRole("button", { name: "Next week" })).toHaveFocus();
    });

    it("on the week's heading when the plan's last week is an unwritten block", async () => {
      // arrange
      const user = userEvent.setup();
      await renderPage(examplePublishedPage(), "/?week=10");
      screen.getByRole("button", { name: "Next week" }).focus();

      // act
      await user.keyboard("{Enter}");

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 11 of 11");
      expect(weekHeading()).toHaveFocus();
      expect(screen.queryByRole("button", { name: "Next week" })).toBeNull();
    });

    it("on the arrow when leaving an unwritten block", async () => {
      // arrange
      const user = userEvent.setup();
      await renderPage(examplePublishedPage(), "/?week=11");
      screen.getByRole("button", { name: "Previous week" }).focus();

      // act
      await user.keyboard("{Enter}");

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 10 of 11");
      expect(screen.getByRole("tablist")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Previous week" }),
      ).toHaveFocus();
    });

    it("on the week's heading when Previous week disappears at week 1", async () => {
      // arrange
      const user = userEvent.setup();
      await renderPage(examplePublishedPage(), "/?week=2");
      screen.getByRole("button", { name: "Previous week" }).focus();

      // act
      await user.keyboard("{Enter}");

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 1 of 11");
      expect(weekHeading()).toHaveFocus();
      expect(
        screen.queryByRole("button", { name: "Previous week" }),
      ).toBeNull();
    });
  });

  it("offers This week only away from the current week, returns to it in one step and puts focus on the week's heading", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));
    expect(screen.queryByRole("button", { name: "This week" })).toBeNull();

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(screen.getByRole("button", { name: "This week" }));

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 2 of 11");
    expect(weekHeading()).toHaveFocus();
    expect(screen.queryByRole("button", { name: "This week" })).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("announces a week change by any of its actions with the week of the plan and its block", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));
    const status = within(weekSection()).getByRole("status");

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    const next = status.textContent;
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    const previous = status.textContent;
    await user.click(screen.getByRole("button", { name: "This week" }));

    // assert
    expect(next).toBe("Plan week 3 of 11, Foundation block, week 3 of 4");
    expect(previous).toBe("Plan week 3 of 11, Foundation block, week 3 of 4");
    expect(status).toHaveTextContent(
      "Plan week 2 of 11, Foundation block, week 2 of 4",
    );
  });

  it("marks a calibration week on the card", async () => {
    // arrange, act
    await renderPage(
      examplePublishedPage({ hypertrophy: { calibrationWeek: true } }),
      "/?week=5",
    );

    // assert
    expect(
      within(weekSection()).getByText("Calibration week"),
    ).toBeInTheDocument();
  });

  it("opens and closes the block's texts from the split's name, in their order", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      examplePublishedPage({ foundation: BLOCK_TEXTS }),
      "/?week=1",
    );
    const split = screen.getByRole("button", { name: "Full Body" });

    // act
    await user.click(split);
    const opened = within(
      screen.getByRole("region", { name: "Full Body" }),
    ).getAllByRole("heading", { level: 3 });
    await user.click(split);

    // assert
    expect(opened.map((heading) => heading.textContent)).toEqual([
      "Building your base",
      "A note from your coach",
      "Your split",
      "Daily steps",
    ]);
    expect(split).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Full Body" })).toBeNull();
  });
});

describe("a week whose block is not written", () => {
  it("says so, names the block and when it starts, with the week, its dates and its block, no days, and New version", async () => {
    // arrange, act
    await renderPage(examplePublishedPage(), "/?week=11");

    // assert
    const section = weekSection();
    const panel = unwrittenPanel();
    expect(weekHeading()).toHaveTextContent("Plan week 11 of 11");
    expect(within(section).getByText("12–18 Feb 2027")).toBeInTheDocument();
    expect(
      within(panel).getByText(
        "Deload has no sessions. It must be published before it starts on 12 February.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("tabpanel")).toBeNull();
    expect(
      within(section)
        .getAllByRole("button")
        .map(
          (button) => button.getAttribute("aria-label") ?? button.textContent,
        ),
    ).toEqual(["Previous week", "This week"]);
    expect(
      section.compareDocumentPosition(
        within(panel).getByRole("button", { name: "New version" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("says only that the block has no sessions once her coaching has ended", async () => {
    // arrange, act
    await renderPage(
      examplePublishedPage({ coachingEnded: true }),
      "/?week=11",
    );

    // assert
    expect(
      within(unwrittenPanel()).getByText("Deload has no sessions."),
    ).toBeInTheDocument();
  });
});

describe("the days of the week", () => {
  it("lists its seven days from the week's first day, each with its date and what it holds, today marked", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    const days = screen.getByRole("tablist", {
      name: "Days of plan week 2 of 11",
    });
    expect(
      within(days)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual([
      expect.stringContaining("Friday 11 December, Full Body B"),
      expect.stringContaining("Saturday 12 December, Rest"),
      expect.stringContaining("Sunday 13 December, Rest"),
      expect.stringContaining("Monday 14 December, Full Body A"),
      expect.stringContaining("Tuesday 15 December, Rest"),
      expect.stringContaining("Wednesday 16 December, Easy walk, today"),
      expect.stringContaining("Thursday 17 December, Rest"),
    ]);
    expect(
      within(days).getByRole("tab", { current: "date" }),
    ).toHaveAccessibleName("Wednesday 16 December, Easy walk, today");
  });

  it("opens today when she trains today, read as today with its date and name", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    const day = openedDay();
    expect(day).toHaveAccessibleName("Easy walk");
    expect(within(day).getByText("Today")).toBeInTheDocument();
    expect(within(day).getByText("Wednesday 16 December")).toBeInTheDocument();
    expect(within(day).getByText("30 min", { selector: "p" })).toBeVisible();
  });

  it("reads a session day's estimated length", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // act
    await user.click(screen.getByRole("tab", { name: /^Monday 14 December/ }));

    // assert
    const day = openedDay();
    expect(day).toHaveAccessibleName("Full Body A");
    expect(within(day).getByText("Monday 14 December")).toBeInTheDocument();
    expect(within(day).getByText(/^~\d+ min$/)).toBeInTheDocument();
  });

  it("marks no day and shows no check-in form note in the week of 21 December", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?week=3",
    );

    // act
    await user.click(screen.getByRole("tab", { name: /^Monday 21 December/ }));

    // assert
    expect(
      screen.getByRole("tab", { name: /^Monday 21 December/ }),
    ).toHaveAccessibleName("Monday 21 December, Full Body A");
    expect(openedDay()).not.toHaveTextContent(/check-in form day/i);
    expect(openedDay()).not.toHaveTextContent(/send your form/i);
  });

  it("opens a rest day, which shows only its date and Rest", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // act
    await user.click(screen.getByRole("tab", { name: /^Tuesday 15 December/ }));

    // assert
    expect(openedDay()).toHaveAccessibleName("Rest");
    expect(openedDay().textContent).toBe("Tuesday 15 DecemberRest");
    expect(window.location.search).toBe("?day=tue");
  });

  it("moves through all seven days with the arrow keys, Home and End", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));
    screen.getByRole("tab", { selected: true }).focus();

    // act
    await user.keyboard("{ArrowLeft}");
    const left = document.activeElement?.textContent;
    await user.keyboard("{Home}");
    const home = document.activeElement?.textContent;
    await user.keyboard("{ArrowRight}");
    const right = document.activeElement?.textContent;
    await user.keyboard("{End}");
    const end = document.activeElement?.textContent;

    // assert
    expect([left, home, right, end]).toEqual([
      expect.stringContaining("Tuesday 15 December"),
      expect.stringContaining("Friday 11 December"),
      expect.stringContaining("Saturday 12 December"),
      expect.stringContaining("Thursday 17 December"),
    ]);
  });

  it("opens how to read the session and the low-energy session one at a time", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      examplePublishedPage({
        now: MONDAY_21_DECEMBER,
        guideTexts: SAMPLE_GUIDE_TEXTS,
      }),
    );
    const howToRead = screen.getByRole("button", { name: "How to read this" });
    const lowEnergy = screen.getByRole("button", { name: "Low energy today?" });

    // act
    await user.click(howToRead);
    const legend = screen.getByRole("region", { name: "How to read this" });
    const legendTerms = within(legend)
      .getAllByRole("term")
      .map((term) => term.textContent);
    await user.click(lowEnergy);

    // assert
    expect(legendTerms).toEqual(["Reps 8–10", "RIR 2", "Warm-up set"]);
    expect(howToRead).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("region", { name: "How to read this" }),
    ).toBeNull();
    expect(
      screen.getByRole("region", { name: "Low energy today?" }),
    ).toHaveTextContent(
      "Low-energy session (20–30 min): mobility, an easy walk or light exercises. It still counts.",
    );
  });

  it("offers Effort levels and the low-energy session on a cardio day", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    expect(
      within(openedDay())
        .getAllByRole("button", { expanded: false })
        .map((button) => button.textContent),
    ).toEqual(["Effort levels", "Low energy today?"]);
  });
});

describe("the week and day in the address", () => {
  it("opens the week and day the address names", async () => {
    // arrange, act
    await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?week=3&day=mon",
    );

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 3 of 11");
    expect(openedDay()).toHaveAccessibleName("Full Body A");
    expect(
      within(openedDay()).getByText("Monday 21 December"),
    ).toBeInTheDocument();
  });

  it.each([
    ["week 1 for a week below 1", "/?week=0", "Plan week 1 of 11"],
    ["the last week for one above it", "/?week=99", "Plan week 11 of 11"],
    [
      "the current week for one that is not a whole number",
      "/?week=abc",
      "Plan week 2 of 11",
    ],
    ["the current week for an empty week", "/?week=", "Plan week 2 of 11"],
    ["the current week for a blank week", "/?week=%20", "Plan week 2 of 11"],
  ])("shows %s", async (_case, address, heading) => {
    // arrange, act
    await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      address,
    );

    // assert
    expect(weekHeading()).toHaveTextContent(heading);
  });

  it("opens the current week on the asked day for an empty week beside a day", async () => {
    // arrange, act
    await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?week=&day=mon",
    );

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 2 of 11");
    expect(openedDay()).toHaveAccessibleName("Full Body A");
    expect(
      within(openedDay()).getByText("Monday 14 December"),
    ).toBeInTheDocument();
  });

  it("opens the rest day the address names", async () => {
    // arrange, act
    await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?day=tue",
    );

    // assert
    expect(openedDay()).toHaveAccessibleName("Rest");
  });

  it.each([
    [
      "the current week's first day for a day that is not a weekday",
      "/?day=abc",
      /^Friday 11 December/,
    ],
    [
      "another week's first day for a day that is not a weekday",
      "/?week=3&day=abc",
      /^Friday 18 December/,
    ],
    ["today for an empty day", "/?day=", /^Wednesday 16 December/],
  ])("opens %s", async (_case, address, day) => {
    // arrange, act
    await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      address,
    );

    // assert
    expect(screen.getByRole("tab", { selected: true })).toHaveAccessibleName(
      day,
    );
  });

  it("replaces the address with each choice, keeps its other parameters, and drops the day when the week changes", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?from=client",
    );
    const entries = window.history.length;

    // act
    await user.click(screen.getByRole("tab", { name: /^Monday 14 December/ }));
    const withDay = window.location.search;
    const entriesWithDay = window.history.length;
    await user.click(screen.getByRole("button", { name: "Next week" }));

    // assert
    expect(withDay).toBe("?from=client&day=mon");
    expect(entriesWithDay).toBe(entries);
    expect(window.location.search).toBe("?from=client&week=3");
    expect(window.history.length).toBe(entries);
    expect(router.state.location.search).toBe("?from=client");
    expect(openedDay()).toHaveAccessibleName("Full Body B");
  });
});

describe("the plan's timeline", () => {
  it("is one toolbar named Plan weeks, one tab stop between the opened day and the versions", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));
    const dayControls = within(openedDay()).getAllByRole("button");
    (dayControls.at(-1) as HTMLElement).focus();

    // act
    await user.tab();
    const onTimeline = document.activeElement;
    await user.tab();

    // assert
    const timeline = screen.getByRole("toolbar", { name: "Plan weeks" });
    expect(timeline).toContainElement(onTimeline as HTMLElement);
    expect(onTimeline).toHaveAccessibleName(
      /^Show in the week card: Week 2 of 11,/,
    );
    expect(document.activeElement).toHaveAccessibleName("Versions");
  });

  it("shows the chosen week in the week card, brings it into view, puts focus on its heading and marks it as shown", async () => {
    // arrange
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // act
    await user.click(timelineWeek(3));

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 3 of 11");
    expect(weekHeading()).toHaveFocus();
    expect(scrollIntoView.mock.contexts).toContain(weekHeading());
    expect(timelineWeek(3)).toHaveAttribute("aria-current", "true");
    expect(window.location.search).toBe("?week=3");
    expect(within(weekSection()).getByRole("status")).toHaveTextContent(
      "Plan week 3 of 11, Foundation block, week 3 of 4",
    );
    expect(timelineWeek(2)).toHaveAccessibleName(/, this week$/);
    expect(timelineWeek(2)).not.toHaveAttribute("aria-current");
  });

  it("puts focus on the week heading when the week already shown is chosen again in the timeline", async () => {
    // arrange
    const user = userEvent.setup();
    Element.prototype.scrollIntoView = vi.fn();
    await renderPage(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?week=3",
    );

    // act
    await user.click(timelineWeek(3));

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 3 of 11");
    expect(weekHeading()).toHaveFocus();
  });

  it("chooses a week by keyboard, moving with the arrow keys, Home and End", async () => {
    // arrange
    const user = userEvent.setup();
    Element.prototype.scrollIntoView = () => {};
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));
    timelineWeek(2).focus();

    // act
    await user.keyboard("{ArrowRight}{ArrowRight}{Enter}");
    const fourth = weekHeading().textContent;
    timelineWeek(4).focus();
    await user.keyboard("{End} ");
    const last = weekHeading().textContent;
    timelineWeek(11).focus();
    await user.keyboard("{Home}{ArrowRight}{Enter}");

    // assert
    expect(fourth).toBe("Plan week 4 of 11");
    expect(last).toBe("Plan week 11 of 11");
    expect(weekHeading()).toHaveTextContent("Plan week 2 of 11");
  });

  it("peeks the week it would show and its block, and the week already shown", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // act
    await user.hover(timelineWeek(3));
    const peeked = await screen.findByText("Foundation, week 3 of 4");
    await user.unhover(timelineWeek(3));
    await user.hover(timelineWeek(2));

    // assert
    expect(peeked.closest("[aria-hidden='true']")).toHaveTextContent(
      "Week 3 of 1118–24 Dec1Foundation, week 3 of 4",
    );
    expect(
      await screen.findByText("Shown in the week card"),
    ).toBeInTheDocument();
  });
});

describe("the same program read in two time zones either side of midnight", () => {
  it.each([
    [
      "Europe/Bucharest",
      "Plan week 2 of 11",
      "Friday 11 December, Full Body B, today",
    ],
    [
      "America/New_York",
      "Plan week 1 of 11",
      "Thursday 10 December, Rest, today",
    ],
  ])(
    "shows a viewer in %s her own current week and today",
    async (timeZone, heading, today) => {
      // arrange
      viewerIsIn(timeZone);

      // act
      await renderPage(
        examplePublishedPage({ now: "2026-12-10T23:30:00.000Z" }),
      );

      // assert
      expect(weekHeading()).toHaveTextContent(heading);
      expect(screen.getByRole("tab", { current: "date" })).toHaveAccessibleName(
        today,
      );
    },
  );
});

describe("the page's outline", () => {
  it("has one h1, the week's heading as an h2 and the opened day's title as an h3", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    expect(
      screen
        .getAllByRole("heading")
        .map((heading) => [heading.tagName, spokenText(heading)]),
    ).toEqual([
      ["H1", "Program"],
      ["H2", "Plan week 2 of 11"],
      ["H3", "Easy walk"],
      ["H4", "Treadmill walk"],
      ["H2", "Plan"],
      ["H2", "Versions"],
    ]);
    expect(weekSection()).toHaveAccessibleName("Plan week 2 of 11");
  });
});

function unwrittenPanel(): HTMLElement {
  const title = screen.getByText("This block isn't written yet");
  const panel = title.parentElement?.parentElement;
  if (!(panel instanceof HTMLElement)) {
    throw new Error("No panel holds the unwritten block's title.");
  }

  return panel;
}

function openedDay(): HTMLElement {
  return within(screen.getByRole("tabpanel")).getByRole("region");
}

async function renderPage(view: ProgramPageView, address = "/") {
  window.history.replaceState(null, "", address);
  const router = createBrowserRouter([
    { Component: () => <CoachProgram view={view} />, path: "/" },
  ]);
  renderedRouter = router;

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Program" });

  return { router };
}
