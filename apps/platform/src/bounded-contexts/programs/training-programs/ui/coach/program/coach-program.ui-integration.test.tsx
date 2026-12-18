// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
} from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { clientAction as startVersion } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-version-start";
import {
  programBuilderPath,
  programDocumentPath,
  programSetupPath,
  programVersionStartPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";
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

  it("shows Open document beside the title, leading to the published version's document", async () => {
    // arrange, act
    await renderPage(examplePublishedPage());

    // assert
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("link", { name: "Open document" }),
    ).toHaveAttribute("href", programDocumentPath(CLIENT_ID, 1));
  });

  it("lists version 1 as published on the day it was, with only its document to open", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    const versions = screen.getByRole("region", { name: "Versions" });
    const rows = within(versions).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Version 1Published4 DecemberOpen document, version 1",
    ]);
    expect(within(versions).queryByRole("button")).not.toBeInTheDocument();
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

  it("stops the keyboard on the way back, then on Open document, then on New version, then on the timeline's week she is in, then on the week's actions", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(PUBLISHED);

    // act
    await user.tab();
    const first = document.activeElement;
    await user.tab();
    const second = document.activeElement;
    await user.tab();
    const third = document.activeElement;
    await user.tab();
    const fourth = document.activeElement;
    await user.tab();

    // assert
    expect(first).toHaveTextContent("Back to Jane Doe");
    expect(second).toHaveAccessibleName("Open document");
    expect(third).toHaveAccessibleName("New version");
    expect(fourth).toHaveAccessibleName(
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

describe("the coach's program page for a client with no program", () => {
  it.each([
    [
      "waiting",
      "No program yet",
      "The program opens once her answers are approved.",
    ],
    ["ready-to-build", "No program yet", "Build it from her profile."],
    ["coaching-ended", "No program", "Her coaching has ended."],
  ] as const)(
    "says %s as the Program card does",
    async (standing, title, description) => {
      // arrange, act
      await renderPage({ state: "no-program", client: JANE, standing });

      // assert
      expect(
        screen.getByRole("heading", { level: 1, name: "Program" }),
      ).toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByText(title)).toBeInTheDocument();
      expect(screen.getByText(description)).toBeInTheDocument();
    },
  );

  it("offers Build program, to the set-up page, only once her answers are approved", async () => {
    // arrange, act
    await renderPage({
      state: "no-program",
      client: JANE,
      standing: "ready-to-build",
    });

    // assert
    expect(screen.getByRole("link", { name: "Build program" })).toHaveAttribute(
      "href",
      programSetupPath(CLIENT_ID),
    );
  });

  it.each(["waiting", "coaching-ended"] as const)(
    "offers no Build program while she is %s",
    async (standing) => {
      // arrange, act
      await renderPage({ state: "no-program", client: JANE, standing });

      // assert
      expect(
        screen.queryByRole("link", { name: "Build program" }),
      ).not.toBeInTheDocument();
    },
  );

  it("stops the keyboard on the way back to her page, then on Build program", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage({
      state: "no-program",
      client: JANE,
      standing: "ready-to-build",
    });

    // act
    await user.tab();
    const first = document.activeElement;
    await user.tab();

    // assert
    expect(first).toBe(screen.getByRole("link", { name: /Jane Doe/ }));
    expect(screen.getByRole("link", { name: "Build program" })).toHaveFocus();
  });
});

describe("the coach's program page offering the next version", () => {
  it("offers New version in the header while no draft exists", async () => {
    // arrange, act
    await renderPage(PUBLISHED);

    // assert
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("button", { name: "New version" }),
    ).toBeInTheDocument();
    expect(
      within(header).queryByRole("link", { name: "Continue draft" }),
    ).toBeNull();
  });

  it("offers Continue draft in the header, to the builder, while a draft exists", async () => {
    // arrange, act
    await renderPage(withVersionThreeDrafted(PUBLISHED));

    // assert
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("link", { name: "Continue draft" }),
    ).toHaveAttribute("href", programBuilderPath(CLIENT_ID));
    expect(within(header).queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers nothing in the header once her coaching has ended and no draft exists", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ coachingEnded: true }));

    // assert
    const header = screen.getByRole("banner");
    expect(within(header).queryByRole("button")).not.toBeInTheDocument();
    expect(
      within(header).queryByRole("link", { name: "Continue draft" }),
    ).not.toBeInTheDocument();
  });

  it("moves focus to the page's heading when a start is refused because her coaching has ended", async () => {
    // arrange
    answerStart(() =>
      HttpResponse.json({ error: "coaching-ended" }, { status: 409 }),
    );
    const user = userEvent.setup();
    await renderReloadingPage(
      PUBLISHED,
      examplePublishedPage({ coachingEnded: true }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "New version" }));

    // assert
    const heading = screen.getByRole("heading", { level: 1, name: "Program" });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "New version" }),
      ).not.toBeInTheDocument();
    });
  });

  it("offers the same action in the panel of a week whose block is not written", async () => {
    // arrange, act
    await renderPage(PUBLISHED, "?week=11");

    // assert
    const panel = unwrittenPanel();
    expect(
      within(panel).getByRole("button", { name: "New version" }),
    ).toBeInTheDocument();
  });

  it("offers Continue draft in that panel while a draft exists", async () => {
    // arrange, act
    await renderPage(withVersionThreeDrafted(PUBLISHED), "?week=11");

    // assert
    expect(
      within(unwrittenPanel()).getByRole("link", { name: "Continue draft" }),
    ).toHaveAttribute("href", programBuilderPath(CLIENT_ID));
  });
});

describe("the coach's versions list", () => {
  it("lists every version newest first: the draft with where it came from and a way to continue it, then the published and the superseded with their dates", async () => {
    // arrange, act
    await renderPage(withVersionThreeDrafted(PUBLISHED));

    // assert
    const versions = screen.getByRole("region", { name: "Versions" });
    const rows = within(versions).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Version 3Draftfrom version 2Deload moved a week earlier.Continue draft",
      "Version 2Published16 DecemberSquats moved to Friday.Open document, version 2",
      "Version 1Superseded4 DecemberOpen document, version 1",
    ]);
    expect(
      within(rows[0] as HTMLElement).getByRole("link", {
        name: "Continue draft",
      }),
    ).toHaveAttribute("href", programBuilderPath(CLIENT_ID));
  });

  it("shows no what-changed notice and no Dismiss control on the coach's page", async () => {
    // arrange, act
    await renderPage(withVersionThreeDrafted(PUBLISHED));

    // assert
    expect(screen.queryByText(/What changed/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });

  it("names the draft's source by the published version's number, not by counting back from the draft", async () => {
    // arrange
    const page = withVersionThreeDrafted(PUBLISHED);

    // act
    await renderPage({
      ...page,
      versions: page.versions.map((version) =>
        version.status === "draft" ? { ...version, number: 4 } : version,
      ),
    });

    // assert
    const [draft] = within(
      screen.getByRole("region", { name: "Versions" }),
    ).getAllByRole("listitem");
    expect(draft).toHaveTextContent(/from version 2/);
  });

  it("gives every published and superseded row Open document named with its version, and the draft row Continue draft alone", async () => {
    // arrange, act
    await renderPage(withVersionThreeDrafted(PUBLISHED));

    // assert
    const [draft, published, superseded] = within(
      screen.getByRole("region", { name: "Versions" }),
    ).getAllByRole("listitem") as [HTMLElement, HTMLElement, HTMLElement];
    expect(
      within(draft)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Continue draft"]);
    expect(
      within(published).getByRole("link", {
        name: "Open document, version 2",
      }),
    ).toHaveAttribute("href", programDocumentPath(CLIENT_ID, 2));
    expect(
      within(superseded).getByRole("link", {
        name: "Open document, version 1",
      }),
    ).toHaveAttribute("href", programDocumentPath(CLIENT_ID, 1));
    expect(
      within(screen.getByRole("region", { name: "Versions" })).queryByRole(
        "button",
      ),
    ).not.toBeInTheDocument();
  });
});

describe("the warning of a block coming unfilled", () => {
  it.each([
    ["2026-12-18T12:00:00.000Z", "Block 2 starts in 14 days, not filled"],
    ["2026-12-31T12:00:00.000Z", "Block 2 starts in 1 day, not filled"],
  ])("warns in the Plan section on %s", async (now, warning) => {
    // arrange, act
    await renderPage(withHypertrophyUnfilled({ now }));

    // assert
    const plan = screen.getByRole("region", { name: "Plan" });
    expect(within(plan).getByText(warning)).toBeInTheDocument();
  });

  it("does not warn more than 14 days ahead", async () => {
    // arrange, act
    await renderPage(
      withHypertrophyUnfilled({ now: "2026-12-17T12:00:00.000Z" }),
    );

    // assert
    expect(screen.queryByText(/not filled/)).not.toBeInTheDocument();
  });

  it("does not warn of a filled block", async () => {
    // arrange, act
    await renderPage(examplePublishedPage({ now: "2026-12-18T12:00:00.000Z" }));

    // assert
    expect(screen.queryByText(/not filled/)).not.toBeInTheDocument();
  });

  it("does not warn once her coaching has ended", async () => {
    // arrange, act
    await renderPage(
      withHypertrophyUnfilled({
        now: "2026-12-18T12:00:00.000Z",
        coachingEnded: true,
      }),
    );

    // assert
    expect(screen.queryByText(/not filled/)).not.toBeInTheDocument();
  });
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

function withVersionThreeDrafted(page: PublishedPage): PublishedPage {
  return {
    ...page,
    plan: {
      ...page.plan,
      versionNumber: 2,
      publishedAt: "2026-12-16T12:00:00.000Z",
    },
    versions: [
      {
        number: 1,
        status: "superseded",
        publishedAt: page.plan.publishedAt,
        changeNote: "",
      },
      {
        number: 2,
        status: "published",
        publishedAt: "2026-12-16T12:00:00.000Z",
        changeNote: "Squats moved to Friday.",
      },
      {
        number: 3,
        status: "draft",
        publishedAt: null,
        changeNote: "Deload moved a week earlier.",
      },
    ],
    nextVersion: "continue-draft",
  };
}

function withHypertrophyUnfilled({
  now,
  coachingEnded = false,
}: {
  now: string;
  coachingEnded?: boolean;
}): PublishedPage {
  const hypertrophy = PUBLISHED.reading.content.plan.blocks[1];

  return examplePublishedPage({
    now,
    coachingEnded,
    hypertrophy: {
      sessions: hypertrophy?.sessions.map((session) => ({
        ...session,
        rows: [],
      })),
    },
  });
}

function unwrittenPanel(): HTMLElement {
  const title = screen.getByText("This block isn't written yet");
  const panel = title.parentElement?.parentElement;

  if (!(panel instanceof HTMLElement)) {
    throw new Error("No panel holds the unwritten block's title.");
  }

  return panel;
}

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

function answerStart(answer: () => Response) {
  server.use(http.post(`*${programVersionStartPath(CLIENT_ID)}`, answer));
}

async function renderPage(view: ProgramPageView, search = "") {
  const router = createMemoryRouter(
    [{ Component: () => <CoachProgram view={view} />, path: "/" }],
    { initialEntries: [`/${search}`] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Program" });
}

/** The page as its route serves it: the first view, then the second on every reload. */
async function renderReloadingPage(
  first: ProgramPageView,
  reloaded: ProgramPageView,
) {
  let loads = 0;
  const router = createMemoryRouter(
    [
      {
        Component: function Page() {
          return <CoachProgram view={useLoaderData<ProgramPageView>()} />;
        },
        loader: () => (loads++ === 0 ? first : reloaded),
        path: "/",
      },
      {
        action: frameworkModeAction(startVersion),
        path: TRAINING_PROGRAMS_API_PATHS.programVersionStart,
      },
    ],
    { initialEntries: ["/"] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Program" });
}
