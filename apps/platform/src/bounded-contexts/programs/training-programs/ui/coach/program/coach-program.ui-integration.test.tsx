// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { programBuilderPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramPageView } from "~/bounded-contexts/programs/training-programs/public/program-page";
import {
  examplePublishedPage,
  type PublishedProgramPage as PublishedPage,
} from "~test-support/published-program-page";

import { CoachProgram } from "./coach-program";
import { spokenText, viewerIsIn } from "~test-support/program-reader";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";

const JANE = {
  clientId: CLIENT_ID,
  firstName: "Jane",
  lastName: "Doe",
  gender: "female",
} as const;

const PUBLISHED = examplePublishedPage();

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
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
    expect(
      within(plan).getByRole("button", { name: /, this week$/ }),
    ).toHaveAccessibleName(
      "Show in the week card: Week 1 of 11, 4 Dec to 10 Dec, Foundation block, week 1 of 4, this week",
    );
    expect(
      within(plan).getAllByRole("button", { name: /check-in form Mon/ }),
    ).toHaveLength(5);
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
        .map((heading) => [heading.tagName, spokenText(heading)]),
    ).toEqual([
      ["H1", "Program"],
      ["H2", "Plan"],
      ["H2", "Week 1 of 11"],
      ["H3", "Full Body B"],
      ["H4", "Back squat"],
      ["H2", "Versions"],
    ]);
  });

  it("stops the keyboard on the way back, then on the timeline's week she is in, then on the week's actions", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(PUBLISHED);

    // act
    await user.tab();
    const first = document.activeElement;
    await user.tab();
    const second = document.activeElement;
    await user.tab();

    // assert
    expect(first).toHaveTextContent("Back to Jane Doe");
    expect(second).toHaveAccessibleName(
      /^Show in the week card: Week 1 of 11,/,
    );
    expect(document.activeElement).toHaveAccessibleName("Next week");
  });

  it("reads the plan as ended, with no next form day, once it has", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: "2027-02-19T12:00:00.000Z" }));

    // assert
    const plan = screen.getByRole("region", { name: "Plan" });
    expect(
      within(plan)
        .getAllByRole("term")
        .map((term) => term.parentElement?.textContent),
    ).toEqual(["PlanEnded 18 February"]);
  });
});

describe("the Plan section's lead", () => {
  it("leads the Plan section with the focus and the personal note when they are written", async () => {
    // arrange, act
    await renderPage(
      withTexts({
        header: {
          title: "",
          focus: "Build the habit of three sessions a week.",
          personalNote: "Message me after your first week.",
        },
      }),
    );

    // assert
    const plan = screen.getByRole("region", { name: "Plan" });
    expect(
      within(plan)
        .getAllByRole("term")
        .map((term) => term.parentElement?.textContent),
    ).toEqual([
      "FocusBuild the habit of three sessions a week.",
      "Personal noteMessage me after your first week.",
      "PlanWeek 1 of 11ends 18 February",
      "Next check-in formMon 21 Decin 17 days",
    ]);
  });

  it.each([
    ["the focus", { focus: "Build the habit.", personalNote: "" }, "Focus"],
    [
      "the personal note",
      { focus: "", personalNote: "Message me." },
      "Personal note",
    ],
  ])("shows %s alone when only it is written", async (_case, lead, label) => {
    // arrange, act
    await renderPage(withTexts({ header: { title: "", ...lead } }));

    // assert
    const terms = within(screen.getByRole("region", { name: "Plan" }))
      .getAllByRole("term")
      .map((term) => term.textContent);
    expect(terms).toEqual([label, "Plan", "Next check-in form"]);
  });

  it("has no lead when neither is written", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    expect(screen.queryByText("Focus")).not.toBeInTheDocument();
    expect(screen.queryByText("Personal note")).not.toBeInTheDocument();
  });
});

describe("nutrition and lifestyle", () => {
  it("shows nutrition alone as a section under its own name, between the plan and the week", async () => {
    // arrange, act
    await renderPage(
      withTexts({ nutritionNotes: "Eat protein at every meal." }),
    );

    // assert
    const section = screen.getByRole("region", { name: "Nutrition" });
    expect(section).toHaveTextContent("Eat protein at every meal.");
    expect(sectionNames()).toEqual([
      "Plan",
      "Nutrition",
      "Week 1 of 11",
      "Versions",
    ]);
  });

  it("shows both under Nutrition and lifestyle, each topic opening on request", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      withTexts({
        nutritionNotes: "Eat protein at every meal.",
        lifestyleNotes: "Sleep eight hours.",
      }),
    );
    const section = screen.getByRole("region", {
      name: "Nutrition and lifestyle",
    });
    const closed = section.textContent;

    // act
    await user.click(
      within(section).getByRole("button", { name: "Lifestyle" }),
    );

    // assert
    expect(closed).not.toContain("Sleep eight hours.");
    expect(section).toHaveTextContent("Sleep eight hours.");
    expect(
      within(section).getByRole("button", { name: "Nutrition" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("renders a repeated list line and a repeated term once per occurrence", async () => {
    // arrange
    const user = userEvent.setup();
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    await renderPage(
      withTexts({
        nutritionNotes: "— Eat protein\n— Eat protein",
        lifestyleNotes: "**Sleep:** eight hours\n**Sleep:** no screens",
      }),
    );
    const section = screen.getByRole("region", {
      name: "Nutrition and lifestyle",
    });

    // act
    await user.click(
      within(section).getByRole("button", { name: "Nutrition" }),
    );

    // assert
    expect(
      within(section)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Eat protein", "Eat protein"]);

    // act
    await user.click(
      within(section).getByRole("button", { name: "Lifestyle" }),
    );

    // assert
    expect(
      within(section)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["Sleep:", "Sleep:"]);
    expect(
      consoleError.mock.calls.filter((call) =>
        String(call[0]).includes("same key"),
      ),
    ).toEqual([]);
  });

  it("shows no such section when neither is written", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    expect(sectionNames()).toEqual(["Plan", "Week 1 of 11", "Versions"]);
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

type ProgramTexts = Partial<
  Pick<
    PublishedPage["reading"]["content"],
    "header" | "nutritionNotes" | "lifestyleNotes"
  >
>;

function withTexts(texts: ProgramTexts): PublishedPage {
  return {
    ...PUBLISHED,
    reading: {
      ...PUBLISHED.reading,
      content: { ...PUBLISHED.reading.content, ...texts },
    },
  };
}

function sectionNames(): string[] {
  return screen
    .getAllByRole("region")
    .filter((region) => region.parentElement?.closest("section") === null)
    .map((region) => region.getAttribute("aria-labelledby") ?? "")
    .map((id) => document.getElementById(id)?.textContent ?? "");
}

async function renderPage(view: ProgramPageView) {
  const router = createMemoryRouter(
    [{ Component: () => <CoachProgram view={view} />, path: "/" }],
    { initialEntries: ["/"] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Program" });
}
