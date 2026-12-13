// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { Reading } from "~/shared/design-system/portal";

import type { ProgramPlanView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { ProgramPlanSummary } from "./program-plan-summary";
import { datedPlanOf } from "./program-reading";
import { viewerIsIn } from "~test-support/program-reader";

const PUBLISHED_AT = "2026-12-04T12:00:00.000Z";

const PLAN: ProgramPlanView = {
  versionNumber: 1,
  publishedAt: PUBLISHED_AT,
  dayOne: PUBLISHED_AT,
  blocks: [
    {
      id: "block-1",
      type: "foundation",
      weeks: 4,
      written: false,
      filled: false,
    },
    {
      id: "block-2",
      type: "hypertrophy",
      weeks: 6,
      written: false,
      filled: false,
    },
    { id: "block-3", type: "deload", weeks: 1, written: false, filled: false },
  ],
  checkInWeekday: null,
  now: PUBLISHED_AT,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the plan summary", () => {
  it("reads the week she is in, when the plan ends and her next form day on the day she is published", () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    renderSummary(PLAN);

    // assert
    expect(readings()).toEqual([
      ["Plan", "Week 1 of 11", "ends 18 February"],
      ["Next check-in form", "Mon 21 Dec", "in 17 days"],
    ]);
  });

  it.each([
    ["2026-12-20T12:00:00.000Z", "in 1 day"],
    ["2026-12-21T12:00:00.000Z", "today"],
  ])("counts the days to her next form day on %s as %s", (now, inDays) => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    renderSummary({ ...PLAN, now });

    // assert
    expect(readings()[1]).toEqual(["Next check-in form", "Mon 21 Dec", inDays]);
  });

  it("names her form day by the weekday she prefers", () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    renderSummary({ ...PLAN, checkInWeekday: "thu" });

    // assert
    expect(readings()[1]).toEqual([
      "Next check-in form",
      "Thu 24 Dec",
      "in 20 days",
    ]);
  });

  it("names her form day on a Monday when she has no preferred weekday", () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    renderSummary({ ...PLAN, checkInWeekday: null });

    // assert
    expect(readings()[1]).toEqual([
      "Next check-in form",
      "Mon 21 Dec",
      "in 17 days",
    ]);
  });

  it("says when the plan ended, with no next form day and no week marked, once it has", () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    renderSummary({ ...PLAN, now: "2027-02-19T12:00:00.000Z" });

    // assert
    expect(readings()).toEqual([["Plan", "Ended 18 February"]]);
    expect(screen.queryByText(/this week/)).not.toBeInTheDocument();
  });

  it("turns to the next week at the viewer's own midnight", () => {
    // arrange
    const lateOnTheTenth = { ...PLAN, now: "2026-12-10T22:30:00.000Z" };
    viewerIsIn("Europe/Bucharest");
    renderSummary(lateOnTheTenth);
    const inBucharest = readings()[0];
    cleanup();
    viewerIsIn("America/Los_Angeles");

    // act
    renderSummary(lateOnTheTenth);

    // assert
    expect(inBucharest).toEqual(["Plan", "Week 2 of 11", "ends 18 February"]);
    expect(readings()[0]).toEqual(["Plan", "Week 1 of 11", "ends 18 February"]);
  });

  it("dates day 1 on the viewer's own calendar, so a late publish starts a day later east of it", () => {
    // arrange
    const lateFriday = "2026-12-04T23:30:00.000Z";
    const latePublish = { ...PLAN, dayOne: lateFriday, now: lateFriday };
    viewerIsIn("Europe/Bucharest");
    renderSummary(latePublish);
    const inBucharest = { readings: readings(), firstWeek: firstWeekDate() };
    cleanup();
    viewerIsIn("America/Los_Angeles");

    // act
    renderSummary(latePublish);

    // assert
    expect(inBucharest.readings[0]).toEqual([
      "Plan",
      "Week 1 of 11",
      "ends 19 February",
    ]);
    expect(inBucharest.firstWeek).toBe(
      "Show in the week card: Week 1 of 11, 5 Dec to 11 Dec, Foundation block, week 1 of 4, this week",
    );
    expect(readings()[0]).toEqual(["Plan", "Week 1 of 11", "ends 18 February"]);
    expect(firstWeekDate()).toBe(
      "Show in the week card: Week 1 of 11, 4 Dec to 10 Dec, Foundation block, week 1 of 4, this week",
    );
  });

  it("adds the reading it is given after its own", () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    renderSummary(PLAN, {
      reading: (
        <Reading
          as="dl-item"
          size="md"
          detail="published 4 December"
          label="Version"
          value="Version 1"
          valueParity="plan-version-reading"
        />
      ),
    });

    // assert
    expect(readings()[2]).toEqual([
      "Version",
      "Version 1",
      "published 4 December",
    ]);
  });
});

function renderSummary(
  plan: ProgramPlanView,
  extra: Partial<ComponentProps<typeof ProgramPlanSummary>> = {},
) {
  render(<DatedSummary extra={extra} plan={plan} />);
}

type DatedSummaryProps = {
  plan: ProgramPlanView;
  extra: Partial<ComponentProps<typeof ProgramPlanSummary>>;
};

function DatedSummary({ plan, extra }: DatedSummaryProps) {
  const timeZone = useCalendarDayTimeZone();

  return (
    <ProgramPlanSummary
      {...datedPlanOf(plan, timeZone)}
      plan={plan}
      voice="coach"
      weekAction={{
        kind: "select",
        label: "Show in the week card",
        onSelect: () => {},
      }}
      {...extra}
    />
  );
}

function readings(): string[][] {
  return screen.getAllByRole("term").map((term) => {
    const values = within(term.parentElement as HTMLElement).getAllByRole(
      "definition",
    );

    return [
      term.textContent ?? "",
      ...values.map((value) => value.textContent ?? ""),
    ];
  });
}

function firstWeekDate(): string | null {
  return (
    within(screen.getByRole("list", { name: "Foundation weeks" }))
      .getAllByRole("listitem")[0]
      .querySelector("[aria-label]")
      ?.getAttribute("aria-label") ?? null
  );
}
