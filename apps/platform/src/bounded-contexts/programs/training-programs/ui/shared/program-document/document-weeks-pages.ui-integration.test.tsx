// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { weekViewAt } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import { dayPlanName } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-wording";
import { examplePublishedPage } from "~test-support/published-program-page";

import { BlockOpener } from "./block-opener";
import { documentReadingOf, type DocumentReading } from "./document-reading";
import { WeekAgenda } from "./week-agenda";
import { WeekOverviewPage } from "./week-overview-page";

const TIME_ZONE = "Europe/Bucharest";

type ExampleChanges = Parameters<typeof examplePublishedPage>[0];

function readingWith(example?: ExampleChanges): DocumentReading {
  const { plan, reading } = examplePublishedPage(example);

  return documentReadingOf(
    {
      plan,
      reading,
      clientName: "Ana Pop",
      clientFirstName: "Ana",
      appAddress: "https://evoa.example/eli-coach-platform",
    },
    TIME_ZONE,
  );
}

function renderWeek(reading: DocumentReading, weekOfPlan: number) {
  return render(
    <WeekOverviewPage
      reading={reading}
      week={weekViewAt(reading, weekOfPlan)}
    />,
  );
}

function rangeName(range: string): RegExp {
  return new RegExp(`^${range.replaceAll(" ", "\\s")}$`);
}

function definitionOf(term: string): HTMLElement {
  const definition = screen
    .getAllByRole("term")
    .find((candidate) => candidate.textContent === term)?.nextElementSibling;
  if (!(definition instanceof HTMLElement)) throw new Error(`${term} missing`);

  return definition;
}

function weekWithCheckIn(reading: DocumentReading): number {
  const weeks = Array.from(
    { length: reading.calendar.totalWeeks() },
    (_, index) => index + 1,
  );
  const found = weeks.find((week) =>
    weekViewAt(reading, week).days.some((day) => day.checkIn),
  );
  if (!found) throw new Error("no check-in week");

  return found;
}

afterEach(cleanup);

describe("a block's opener", () => {
  it("opens the block with its number, name and dates alone, without its week, steps target or cardio", () => {
    // arrange
    const reading = readingWith();

    // act
    render(<BlockOpener blockIndex={1} reading={reading} />);

    // assert
    const opener = screen.getByRole("region", { name: "Hypertrophy" });
    expect(opener).toHaveAttribute("data-parity-root", "BlockOpener");
    expect(within(opener).getByText("2")).toBeInTheDocument();
    expect(within(opener).getByText("1 Jan–11 Feb")).toBeInTheDocument();
    expect(opener).not.toHaveTextContent(/Weeks 5–10|steps a day/);
    expect(within(opener).queryByText("Effort")).not.toBeInTheDocument();
    expect(
      within(opener).queryByRole("heading", { level: 4 }),
    ).not.toBeInTheDocument();
    expect(definitionOf("Daily steps")).toHaveTextContent(
      /^Walking is one of the most underrated tools/,
    );
    expect(definitionOf("Daily steps")).not.toHaveTextContent("8,000");
  });

  it("prints the block's coach texts under its intro title as labelled rows, the split's shape leading its text", () => {
    // arrange
    const reading = readingWith({
      foundation: {
        introText: "**Building your base**\nStart light and move well.",
        clientNote: "Go easy this week.",
        split: {
          shape: "full-body",
          name: "",
          text: "**Your split: Full Body, 2x per week**\nEvery session trains your whole body.",
        },
        missedDayNote: "**Missed one?** Pick up with the next session.",
      },
    });

    // act
    render(<BlockOpener blockIndex={0} reading={reading} />);

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "Building your base" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("A note from Eli").closest("figure"),
    ).toHaveTextContent("Go easy this week.");
    expect(definitionOf("Your split")).toHaveTextContent(
      /^Full Body, 2x per week\. /,
    );
    expect(
      screen.queryByRole("heading", { name: /Your split/ }),
    ).not.toBeInTheDocument();
    expect(definitionOf("Missed one?")).toHaveTextContent(
      "Pick up with the next session.",
    );
  });

  it("leaves an unwritten text out with its label", () => {
    // arrange
    const reading = readingWith();

    // act
    render(<BlockOpener blockIndex={0} reading={reading} />);

    // assert
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
    expect(screen.queryByText(/^A note from/)).not.toBeInTheDocument();
    expect(screen.queryByText("If you miss a session")).not.toBeInTheDocument();
  });
});

describe("a week's overview", () => {
  it("heads the week by its dates and block week, states its daily steps as a figure, and lists its seven days", () => {
    // arrange
    const reading = readingWith();

    // act
    renderWeek(reading, 1);

    // assert
    const week = screen.getByRole("article", {
      name: rangeName("4–10 December"),
    });
    expect(week).toHaveAttribute("id", "week-1");
    expect(week).toHaveAttribute("data-parity-root", "WeekOverviewPage");
    expect(within(week).getByRole("heading", { level: 3 })).toBeInTheDocument();
    expect(
      within(within(week).getByRole("banner")).getByText(
        "Foundation · week 1 of 4",
      ),
    ).toBeInTheDocument();
    expect(
      within(week).getByText("Daily steps").nextElementSibling,
    ).toHaveTextContent("8,000every day");
    expect(within(week).getByRole("banner")).not.toHaveTextContent("steps");
    expect(week).not.toHaveTextContent(/Week 1 of 11|Effort|Done|today/i);
    const days = within(
      within(week).getByRole("list", { name: "Days of the week" }),
    ).getAllByRole("listitem");
    expect(days).toHaveLength(7);
    expect(
      within(days[0]).getByText(/^Friday 4 December, Full Body B/),
    ).toBeInTheDocument();
    expect(within(week).getAllByText("Rest")).toHaveLength(4);
  });

  it("names the block week of later weeks and a one-week block's week", () => {
    // arrange
    const reading = readingWith();

    // act
    const { unmount } = renderWeek(reading, 5);

    // assert
    expect(screen.getByText("Hypertrophy · week 1 of 6")).toBeInTheDocument();
    expect(
      screen.getByRole("article", { name: rangeName("1–7 January") }),
    ).toBeInTheDocument();

    // act
    unmount();
    const { unmount: unmountNinth } = renderWeek(reading, 9);

    // assert
    expect(
      screen.getByRole("article", {
        name: rangeName("29 January – 4 February"),
      }),
    ).toBeInTheDocument();

    // act
    unmountNinth();
    renderWeek(reading, 11);

    // assert
    expect(screen.getByText("Deload week")).toBeInTheDocument();
  });

  it("links every day with a page to its own page and no rest day", () => {
    // arrange
    const reading = readingWith();

    // act
    renderWeek(reading, 1);

    // assert
    const week = screen.getByRole("article", {
      name: rangeName("4–10 December"),
    });
    const links = within(week).getAllByRole("link", {
      name: /\d{1,2} December/,
    });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "#week-1-fri",
      "#week-1-mon",
      "#week-1-wed",
    ]);
    expect(
      within(week).queryByRole("link", { name: /Rest/ }),
    ).not.toBeInTheDocument();
  });

  it("reads every day of an unwritten block's week as sessions to come, without links", () => {
    // arrange
    const reading = readingWith();

    // act
    renderWeek(reading, 11);

    // assert
    const week = screen.getByRole("article");
    expect(within(week).getAllByText("Sessions to come")).toHaveLength(7);
    expect(
      within(week).queryByRole("link", { name: /December|February/ }),
    ).not.toBeInTheDocument();
  });

  it("asks for the check-in form on the day's own page, not on the overview, when the check-in day has a page", () => {
    // arrange
    const reading = readingWith();

    // act
    renderWeek(reading, weekWithCheckIn(reading));

    // assert
    expect(screen.queryByText("Check-in form day.")).not.toBeInTheDocument();
  });

  it("asks for the check-in form on the overview when the check-in day has no page of its own", () => {
    // arrange
    const { calendar } = readingWith().content.plan.blocks[0];
    const reading = readingWith({
      foundation: { calendar: { ...calendar, mon: { kind: "rest" } } },
    });

    // act
    renderWeek(reading, weekWithCheckIn(reading));

    // assert
    expect(
      screen.getByText("Check-in form day.").parentElement,
    ).toHaveTextContent(/^Check-in form day\. Send your form/);
  });

  it("asks for the check-in form once on the overview of an unwritten block's week", () => {
    // arrange
    const reading = readingWith();

    // act
    renderWeek(reading, 11);

    // assert
    expect(screen.getAllByText("Check-in form day.")).toHaveLength(1);
    expect(
      screen.getByText("Check-in form day.").parentElement,
    ).toHaveTextContent(
      "Check-in form day. Send your form with photos of your log pages from weeks 9 and 10.",
    );
  });

  it("prints the calibration text on the overview of a calibration week only", () => {
    // arrange
    const reading = readingWith({ foundation: { calibrationWeek: true } });

    // act
    const { unmount } = renderWeek(reading, 1);

    // assert
    expect(screen.getByRole("term")).toHaveTextContent(
      "Week 1 — finding your weights",
    );

    // act
    unmount();
    renderWeek(reading, 2);

    // assert
    expect(
      screen.queryByText("Week 1 — finding your weights"),
    ).not.toBeInTheDocument();
  });

  it("links back to the program at a glance", () => {
    // arrange
    const reading = readingWith();

    // act
    renderWeek(reading, 1);

    // assert
    expect(
      screen.getByRole("link", { name: "Back to your program at a glance" }),
    ).toHaveAttribute("href", "#program-at-a-glance");
  });
});

describe("a week's agenda", () => {
  it("dates each of the seven days over its name and length, a training day linking to its page where there is one", () => {
    // arrange
    const week = weekViewAt(readingWith(), 1);
    const session = week.days.find((day) => day.plan.kind === "session");
    if (!session) throw new Error("session missing");

    // act
    render(
      <WeekAgenda
        days={week.days}
        hrefOf={(day) =>
          day.plan.kind === "session" ? `#${day.weekday}` : undefined
        }
      />,
    );

    // assert
    const days = within(
      screen.getByRole("list", { name: "Days of the week" }),
    ).getAllByRole("listitem");
    expect(days).toHaveLength(7);
    expect(
      within(days[0]).getByText(/^Friday 4 December, /),
    ).toBeInTheDocument();
    expect(
      within(days[6]).getByText("Thursday 10 December, Rest"),
    ).toBeInTheDocument();
    const link = within(days[week.days.indexOf(session)]).getByRole("link", {
      name: new RegExp(
        `^\\w+day \\d+ December, ${dayPlanName(session.plan)}, about \\d+ min$`,
      ),
    });
    expect(link).toHaveAttribute("href", `#${session.weekday}`);
    expect(
      screen.queryByRole("link", { name: /Rest/ }),
    ).not.toBeInTheDocument();
  });

  it("reads every day as sessions to come while the block is not written, without links", () => {
    // arrange
    const week = weekViewAt(readingWith(), 1);

    // act
    render(
      <WeekAgenda
        days={week.days}
        hrefOf={(day) => `#${day.weekday}`}
        state="to-come"
      />,
    );

    // assert
    expect(screen.getAllByText("Sessions to come")).toHaveLength(7);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });
});
