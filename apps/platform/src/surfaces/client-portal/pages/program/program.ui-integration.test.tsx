// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CLIENT_PORTAL_PATH } from "~/bounded-contexts/access/public/paths";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ExerciseRow } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramStatus } from "~/bounded-contexts/sales/subscriptions/public/program-status";
import { examplePublishedPage } from "~test-support/published-program-page";
import { spokenText, viewerIsIn } from "~test-support/program-reader";
import { stubMatchMedia } from "~test-support/viewport";

import ClientProgramRoute, { type loader } from "./program";

type ProgramPageLoad = Awaited<ReturnType<typeof loader>>;

type PlannedSet = ExerciseRow["startSets"][number];

const ON_ITS_WAY = "Your program is on its way";
const DASHBOARD_LINK = "Go to your dashboard";

const NEEDS_DETAILS: ProgramStatus = {
  kind: "needs-details",
  submittedAt: "2026-12-05T09:00:00.000Z",
  workStartsOn: null,
  startNowUntil: null,
};

const PUBLISHED = (() => {
  const page = examplePublishedPage({ now: "2026-12-16T10:00:00.000Z" });

  return {
    state: "published" as const,
    plan: page.plan,
    reading: page.reading,
    versions: [{ number: 1, publishedAt: page.plan.publishedAt }],
  };
})();

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
  Element.prototype.scrollIntoView = () => {};
  stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
});

function renderProgramPage(loaded: ProgramPageLoad, search = "") {
  const router = createMemoryRouter(
    [
      {
        Component: ClientProgramRoute,
        loader: () => loaded,
        path: CLIENT_PROGRAM_PATH,
      },
    ],
    { initialEntries: [`${CLIENT_PROGRAM_PATH}${search}`] },
  );

  return render(<RouterProvider router={router} />);
}

describe("her Program page", () => {
  it("has one Program heading with nothing beside it, and carries the prototype's page root", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: { state: "awaiting" },
      programStatus: null,
    });

    // assert
    const headings = await screen.findAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Program");
    expect(screen.queryByRole("link", { name: /PDF/ })).not.toBeInTheDocument();
    expect(
      container.querySelector('[data-parity-root="ClientProgram"]'),
    ).toContainElement(headings[0] ?? null);
  });

  it("shows PDF beside the title, named with the version, leading to /client/program/document", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
    });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    const header = container.querySelector("header") as HTMLElement;
    const pdf = within(header).getByRole("link", {
      name: "PDF: download version 1",
    });
    expect(pdf).toHaveAttribute("href", "/client/program/document");
    expect(pdf).toHaveTextContent("PDF");
  });

  it("shows no versions list and still the PDF link with a single published version", async () => {
    // arrange, act
    renderProgramPage({ program: PUBLISHED, programStatus: null });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    expect(
      screen.queryByRole("heading", { name: "Versions" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "PDF: download version 1" }),
    ).toBeInTheDocument();
  });

  it("keeps the title and any action on one row once her program is published", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
    });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    const header = container.querySelector("header");
    expect(header).toHaveClass("flex-row", "flex-wrap", "justify-between");
    expect(header).not.toHaveClass("flex-col");
  });

  it("says her program is on its way and shows nothing of the reading view while nothing is published", async () => {
    // arrange, act
    renderProgramPage({
      program: { state: "awaiting" },
      programStatus: NEEDS_DETAILS,
    });

    // assert
    expect(await screen.findByText(ON_ITS_WAY)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: DASHBOARD_LINK })).toHaveAttribute(
      "href",
      CLIENT_PORTAL_PATH,
    );
    expect(
      screen.queryByRole("heading", { name: "Plan" }),
    ).not.toBeInTheDocument();
  });

  it("shows her published reading and not the on-its-way panel", async () => {
    // arrange, act
    renderProgramPage({ program: PUBLISHED, programStatus: null });

    // assert
    expect(
      await screen.findByRole("heading", { level: 2, name: "Plan" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(ON_ITS_WAY)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: DASHBOARD_LINK }),
    ).not.toBeInTheDocument();
  });
});

describe("her published sets", () => {
  it("shows week 3 with the weight the coach typed for it and the weeks beside it without it", async () => {
    // arrange
    const user = userEvent.setup();
    renderProgramPage(
      { program: publishedWithWeightTypedInWeek3(), programStatus: null },
      "?week=3&day=mon",
    );
    const week3 = await squatSets();

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(screen.getByRole("tab", { name: /^Monday 28 December/ }));
    const week4 = await squatSets();
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    await user.click(screen.getByRole("tab", { name: /^Monday 14 December/ }));
    const week2 = await squatSets();

    // assert
    expect(
      [week2, week3, week4].map((sets) => sets.map(([mark]) => mark)),
    ).toEqual(
      Array.from({ length: 3 }, () => ["Warm-up set 1", "Set 1", "Set 2"]),
    );
    expect(week3.filter((cells) => cells.includes("60 kg"))).toEqual([
      expect.arrayContaining(["Set 1", "60 kg"]),
    ]);
    expect(week2.flat()).not.toContain("60 kg");
    expect(week4.flat()).not.toContain("60 kg");
  });
});

function plannedSet(id: string, kind: PlannedSet["kind"]): PlannedSet {
  return { id, kind, start: { reps: { min: 8, max: 10 }, rir: 2 } };
}

function publishedWithWeightTypedInWeek3() {
  const [foundation] = PUBLISHED.reading.content.plan.blocks;
  const [mondaySession, ...otherSessions] = foundation.sessions;
  const [squat] = mondaySession.rows;
  const typedSquat: ExerciseRow = {
    ...squat,
    startSets: [
      plannedSet("squat-w", "warm-up"),
      plannedSet("squat-1", "working"),
      plannedSet("squat-2", "working"),
    ],
    weekChanges: { 3: { typed: { "squat-1": { weightKg: 60 } } } },
  };
  const page = examplePublishedPage({
    now: "2026-12-16T10:00:00.000Z",
    foundation: {
      sessions: [{ ...mondaySession, rows: [typedSquat] }, ...otherSessions],
    },
  });

  return {
    state: "published" as const,
    plan: page.plan,
    reading: page.reading,
    versions: [{ number: 1, publishedAt: page.plan.publishedAt }],
  };
}

async function squatSets(): Promise<string[][]> {
  const table = await screen.findByRole("table", {
    name: "Sets for Back squat",
  });

  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((tableRow) => Array.from(tableRow.children).map(spokenText));
}
