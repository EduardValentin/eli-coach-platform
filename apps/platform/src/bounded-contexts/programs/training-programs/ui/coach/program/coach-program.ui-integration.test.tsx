// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { programBuilderPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramPageView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { CoachProgram } from "./coach-program";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";

const JANE = {
  clientId: CLIENT_ID,
  firstName: "Jane",
  lastName: "Doe",
  gender: "female",
} as const;

const PUBLISHED_AT = "2026-12-04T12:00:00.000Z";

const PUBLISHED: Extract<ProgramPageView, { state: "published" }> = {
  state: "published",
  client: JANE,
  coachingEnded: false,
  reading: {
    content: {
      header: { title: "", focus: "", personalNote: "" },
      plan: { blocks: [] },
      nutritionNotes: "",
      lifestyleNotes: "",
    },
    level: "beginner",
    language: "en",
    libraryExercises: [],
  },
  plan: {
    versionNumber: 1,
    publishedAt: PUBLISHED_AT,
    dayOne: PUBLISHED_AT,
    blocks: [
      { id: "block-1", type: "foundation", weeks: 4, written: false },
      { id: "block-2", type: "hypertrophy", weeks: 6, written: false },
      { id: "block-3", type: "deload", weeks: 1, written: false },
    ],
    checkInWeekday: null,
    now: PUBLISHED_AT,
  },
};

beforeEach(() => {
  coachIsIn("Europe/Bucharest");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the coach's program page once version 1 is published", () => {
  it("heads the page with her name to go back to, Program, and the version she sees", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    const back = screen.getByRole("link", { name: /Jane Doe/ });
    expect(back).toHaveTextContent("Back to Jane Doe");
    expect(back).toHaveAttribute("href", `/coach/clients/${CLIENT_ID}`);
    expect(
      screen.getByRole("heading", { level: 1, name: "Program" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Version 1 · published 4 December"),
    ).toBeInTheDocument();
  });

  it("reads her plan in a labelled Plan panel, its timeline marking the week she is in and her form days", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    const plan = screen.getByRole("region", { name: "Plan" });
    expect(
      within(plan)
        .getAllByRole("term")
        .map((term) => term.parentElement?.textContent),
    ).toEqual([
      "PlanWeek 1 of 11ends 18 February",
      "Next check-in formMon 21 Decin 17 days",
    ]);
    expect(within(plan).getByText(/, this week$/)).toHaveTextContent(
      "Week 1 of 11, 4 Dec to 10 Dec, Foundation block, week 1 of 4, this week",
    );
    expect(within(plan).getAllByText(/check-in form Mon/)).toHaveLength(5);
  });

  it("lists version 1 as published on the day it was, with nothing to press", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    const versions = screen.getByRole("region", { name: "Versions" });
    const rows = within(versions).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Version 1Published4 December",
    ]);
    expect(within(versions).queryByRole("button")).not.toBeInTheDocument();
    expect(within(versions).queryByRole("link")).not.toBeInTheDocument();
  });

  it("orders its headings without skipping a level", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    expect(
      screen
        .getAllByRole("heading")
        .map((heading) => [heading.tagName, heading.textContent]),
    ).toEqual([
      ["H1", "Program"],
      ["H2", "Plan"],
      ["H2", "Versions"],
    ]);
  });

  it("stops the keyboard only on the way back, since no week is a control", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(PUBLISHED);

    // act
    await user.tab();
    const first = document.activeElement;
    await user.tab();

    // assert
    expect(first).toHaveTextContent("Back to Jane Doe");
    expect(document.body).toHaveFocus();
  });

  it("reads the plan as ended, with no next form day, once it has", async () => {
    // arrange, act
    await renderPage({
      ...PUBLISHED,
      plan: { ...PUBLISHED.plan, now: "2027-02-19T12:00:00.000Z" },
    });

    // assert
    const plan = screen.getByRole("region", { name: "Plan" });
    expect(
      within(plan)
        .getAllByRole("term")
        .map((term) => term.parentElement?.textContent),
    ).toEqual(["PlanEnded 18 February"]);
  });
});

describe("the coach's program page before the first publication", () => {
  it("says no version is published yet, names the draft, promises she sees it once published, and offers to continue it", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage({
      state: "draft",
      client: JANE,
      coachingEnded: false,
      versionNumber: 1,
    });

    // act
    await user.tab();
    await user.tab();

    // assert
    expect(screen.getByText("No published version yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Version 1 is a draft. Jane sees her program once you publish it.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Continue draft" }),
    ).toHaveAttribute("href", programBuilderPath(CLIENT_ID));
    expect(screen.getByRole("link", { name: "Continue draft" })).toHaveFocus();
    expect(screen.queryByText(/published \d/)).not.toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it.each([
    ["female", "Version 1 is a draft. Her coaching has ended."],
    ["male", "Version 1 is a draft. His coaching has ended."],
  ] as const)(
    "says a %s client's coaching has ended in place of the promise, and still offers the draft",
    async (gender, sentence) => {
      // arrange, act
      await renderPage({
        state: "draft",
        client: { ...JANE, gender },
        coachingEnded: true,
        versionNumber: 1,
      });

      // assert
      expect(screen.getByText(sentence)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Continue draft" }),
      ).toBeInTheDocument();
    },
  );
});

function coachIsIn(timeZone: string) {
  const actual = new Intl.DateTimeFormat().resolvedOptions();

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    ...actual,
    timeZone,
  });
}

async function renderPage(view: ProgramPageView) {
  const router = createMemoryRouter(
    [{ Component: () => <CoachProgram view={view} />, path: "/" }],
    { initialEntries: ["/"] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Program" });
}
