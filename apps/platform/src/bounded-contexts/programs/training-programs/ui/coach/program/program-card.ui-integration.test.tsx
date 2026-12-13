// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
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
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { clientAction as startVersion } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-version-start";
import {
  programBuilderPath,
  programPagePath,
  programSetupPath,
  programVersionStartPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramCardView } from "~/bounded-contexts/programs/training-programs/public/program-card";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import { ProgramCard } from "./program-card";
import { viewerIsIn } from "~test-support/program-reader";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";

type CardDraft = Extract<ProgramCardView, { state: "draft" }>["draft"];

const FILLED_DRAFT: CardDraft = {
  versionNumber: 1,
  blocks: [
    {
      type: "foundation",
      typeLabel: "Foundation",
      weeks: 4,
      filledSessions: 3,
      sessions: 3,
    },
    {
      type: "hypertrophy",
      typeLabel: "Hypertrophy",
      weeks: 6,
      filledSessions: 3,
      sessions: 3,
    },
    {
      type: "deload",
      typeLabel: "Deload",
      weeks: 1,
      filledSessions: 3,
      sessions: 3,
    },
  ],
};

const UNFILLED_DRAFT: CardDraft = {
  versionNumber: 1,
  blocks: [
    {
      type: "foundation",
      typeLabel: "Foundation",
      weeks: 4,
      filledSessions: 0,
      sessions: 3,
    },
    {
      type: "hypertrophy",
      typeLabel: "Hypertrophy",
      weeks: 6,
      filledSessions: 0,
      sessions: 3,
    },
    {
      type: "deload",
      typeLabel: "Deload",
      weeks: 1,
      filledSessions: 0,
      sessions: 3,
    },
  ],
};

const server = setupServer();

let shownCard: ProgramCardView;

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe("the Program card", () => {
  it("holds the program back until her answers are approved", async () => {
    // arrange, act
    await renderCard({ state: "waiting", gender: "female" });

    // assert
    const card = programCard();
    expect(within(card).getByText("No program yet")).toBeInTheDocument();
    expect(
      within(card).getByText(
        "The program opens once her answers are approved.",
      ),
    ).toBeInTheDocument();
    expect(within(card).queryByRole("link")).not.toBeInTheDocument();
  });

  it("offers to build a program once her answers are approved", async () => {
    // arrange, act
    await renderCard({ state: "ready-to-build", gender: "female" });

    // assert
    const card = programCard();
    expect(within(card).getByText("No program yet")).toBeInTheDocument();
    expect(
      within(card).getByText("Build it from her profile."),
    ).toBeInTheDocument();
    expect(
      within(card).getByRole("link", { name: "Build program" }),
    ).toHaveAttribute("href", programSetupPath(CLIENT_ID));
  });

  it("says there is no program once her coaching has ended and offers nothing", async () => {
    // arrange, act
    await renderCard({ state: "coaching-ended", gender: "female" });

    // assert
    const card = programCard();
    expect(within(card).getByText("No program")).toBeInTheDocument();
    expect(
      within(card).getByText("Her coaching has ended."),
    ).toBeInTheDocument();
    expect(within(card).queryByText("No program yet")).not.toBeInTheDocument();
    expect(within(card).queryByRole("link")).not.toBeInTheDocument();
    expect(within(card).queryByRole("button")).not.toBeInTheDocument();
  });

  it.each([
    ["male", "His coaching has ended."],
    ["prefer_not_to_say", "Their coaching has ended."],
  ] as const)(
    "words the ended coaching for a %s client",
    async (gender, line) => {
      // arrange, act
      await renderCard({ state: "coaching-ended", gender });

      // assert
      expect(within(programCard()).getByText(line)).toBeInTheDocument();
    },
  );

  it("words the reasons for his program with his pronoun", async () => {
    // arrange, act
    await renderCard({ state: "ready-to-build", gender: "male" });

    // assert
    expect(
      within(programCard()).getByText("Build it from his profile."),
    ).toBeInTheDocument();
  });

  it("lists the draft blocks and says it is ready to publish", async () => {
    // arrange, act
    await renderCard({
      state: "draft",
      gender: "female",
      draft: FILLED_DRAFT,
      stillMissing: [],
    });

    // assert
    const card = programCard();
    expect(within(card).getByText("Version 1 · draft")).toBeInTheDocument();
    expect(blockLines(card)).toEqual([
      "1Foundation · 4 wk3 of 3 sessions",
      "2Hypertrophy · 6 wk3 of 3 sessions",
      "3Deload · 1 wk3 of 3 sessions",
    ]);
    expect(within(card).getByText("Ready to publish")).toBeInTheDocument();
    expect(
      within(card).queryByRole("list", { name: "Still missing" }),
    ).not.toBeInTheDocument();
    expect(
      within(card).queryByRole("link", { name: "Build program" }),
    ).not.toBeInTheDocument();
  });

  it("counts the sessions that still have no exercises", async () => {
    // arrange, act
    await renderCard({
      state: "draft",
      gender: "female",
      draft: UNFILLED_DRAFT,
      stillMissing: ["9 sessions without exercises"],
    });

    // assert
    const card = programCard();
    expect(blockLines(card)).toEqual([
      "1Foundation · 4 wk0 of 3 sessions",
      "2Hypertrophy · 6 wk0 of 3 sessions",
      "3Deload · 1 wk0 of 3 sessions",
    ]);
    const missing = within(card).getByRole("list", { name: "Still missing" });
    expect(
      within(missing)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["9 sessions without exercises"]);
    expect(
      within(card).queryByText("Ready to publish"),
    ).not.toBeInTheDocument();
  });

  it("still shows her draft after her coaching has ended and says it can’t be published", async () => {
    // arrange, act
    await renderCard({
      state: "draft-coaching-ended",
      gender: "female",
      draft: FILLED_DRAFT,
    });

    // assert
    const card = programCard();
    expect(within(card).getByText("Version 1 · draft")).toBeInTheDocument();
    expect(blockLines(card)).toEqual([
      "1Foundation · 4 wk3 of 3 sessions",
      "2Hypertrophy · 6 wk3 of 3 sessions",
      "3Deload · 1 wk3 of 3 sessions",
    ]);
    expect(
      within(card).getByText(
        "Her coaching has ended, so this draft can’t be published.",
      ),
    ).toBeInTheDocument();
    expect(within(card).queryByText("No program")).not.toBeInTheDocument();
    expect(
      within(card).queryByText("Ready to publish"),
    ).not.toBeInTheDocument();
  });

  it("says his unfinished draft can’t be published once his coaching has ended, in place of what is missing", async () => {
    // arrange, act
    await renderCard({
      state: "draft-coaching-ended",
      gender: "male",
      draft: UNFILLED_DRAFT,
    });

    // assert
    const card = programCard();
    expect(within(card).getAllByText("0 of 3 sessions")).toHaveLength(3);
    expect(
      within(card).getByText(
        "His coaching has ended, so this draft can’t be published.",
      ),
    ).toBeInTheDocument();
    expect(within(card).queryByText("Still missing")).not.toBeInTheDocument();
  });

  it.each(["draft", "draft-coaching-ended"] as const)(
    "offers to continue the %s in the builder",
    async (state) => {
      // arrange, act
      await renderCard(
        state === "draft"
          ? { state, gender: "female", draft: FILLED_DRAFT, stillMissing: [] }
          : { state, gender: "female", draft: FILLED_DRAFT },
      );

      // assert
      expect(
        within(programCard()).getByRole("link", { name: "Continue draft" }),
      ).toHaveAttribute("href", programBuilderPath(CLIENT_ID));
    },
  );
});

describe("the Program card once version 1 is published", () => {
  const PUBLISHED_AT = "2026-12-04T12:00:00.000Z";
  const PUBLISHED: ProgramCardView = {
    state: "published",
    gender: "female",
    plan: {
      versionNumber: 1,
      publishedAt: PUBLISHED_AT,
      dayOne: PUBLISHED_AT,
      blocks: [
        {
          id: "block-1",
          type: "foundation",
          weeks: 4,
          written: true,
          filled: true,
        },
        {
          id: "block-2",
          type: "hypertrophy",
          weeks: 6,
          written: false,
          filled: false,
        },
        {
          id: "block-3",
          type: "deload",
          weeks: 1,
          written: false,
          filled: false,
        },
      ],
      checkInWeekday: null,
      now: PUBLISHED_AT,
    },
    nextVersion: "new-version",
    coachingEnded: false,
  };

  it("reads her plan, her next form day and the published version over the dated timeline", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard(PUBLISHED);

    // assert
    const card = programCard();
    expect(
      within(card)
        .getAllByRole("term")
        .map((term) => term.parentElement?.textContent),
    ).toEqual([
      "PlanWeek 1 of 11ends 18 February",
      "Next check-in formMon 21 Decin 17 days",
      "VersionVersion 1published 4 December",
    ]);
    expect(
      within(card).getByRole("list", { name: "Plan blocks" }),
    ).toBeInTheDocument();
  });

  it("drops the next form day once her plan has ended", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard({
      ...PUBLISHED,
      plan: { ...PUBLISHED.plan, now: "2027-02-19T12:00:00.000Z" },
    });

    // assert
    expect(
      within(programCard())
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["Plan", "Version"]);
  });

  it("offers to view the program, on the program page, and to open each week of the timeline there", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard(PUBLISHED);

    // assert
    const card = programCard();
    expect(
      within(card).getByRole("link", { name: "View program" }),
    ).toHaveAttribute("href", programPagePath(CLIENT_ID));
    const weeks = within(
      within(card).getByRole("toolbar", { name: "Plan weeks" }),
    ).getAllByRole("link");
    expect(weeks).toHaveLength(11);
    expect(within(card).getAllByRole("link")).toHaveLength(12);
  });

  it("links each week of the timeline to the program page on that week", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard(PUBLISHED);

    // assert
    const week3 = within(programCard()).getByRole("link", {
      name: /^Open in the program: Week 3 of 11,/,
    });
    expect(week3).toHaveAccessibleName(
      "Open in the program: Week 3 of 11, 18 Dec to 24 Dec, Foundation block, week 3 of 4, check-in form Mon 21 Dec",
    );
    expect(week3).toHaveAttribute(
      "href",
      `${programPagePath(CLIENT_ID)}?week=3`,
    );
  });
});

describe("the Program card offering the next version", () => {
  const PUBLISHED_AT = "2026-12-04T12:00:00.000Z";
  const PUBLISHED: Extract<ProgramCardView, { state: "published" }> = {
    state: "published",
    gender: "female",
    plan: {
      versionNumber: 1,
      publishedAt: PUBLISHED_AT,
      dayOne: PUBLISHED_AT,
      blocks: [
        {
          id: "block-1",
          type: "foundation",
          weeks: 4,
          written: true,
          filled: true,
        },
        {
          id: "block-2",
          type: "hypertrophy",
          weeks: 6,
          written: false,
          filled: false,
        },
        {
          id: "block-3",
          type: "deload",
          weeks: 1,
          written: false,
          filled: false,
        },
      ],
      checkInWeekday: "mon",
      now: "2026-12-18T12:00:00.000Z",
    },
    nextVersion: "new-version",
    coachingEnded: false,
  };
  const WARNING = "Block 2 starts in 14 days, not filled";

  it("holds View program, then New version, in its footer", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard(PUBLISHED);

    // assert
    const actions = [...programCard().querySelectorAll("a[href], button")].map(
      (action) => action.textContent,
    );
    expect(actions.slice(-2)).toEqual(["View program", "New version"]);
  });

  it("holds View program, then Continue draft to the builder, while a draft exists", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard({ ...PUBLISHED, nextVersion: "continue-draft" });

    // assert
    const card = programCard();
    const links = within(card).getAllByRole("link");
    expect(links.slice(-2).map((link) => link.textContent)).toEqual([
      "View program",
      "Continue draft",
    ]);
    expect(
      within(card).getByRole("link", { name: "Continue draft" }),
    ).toHaveAttribute("href", programBuilderPath(CLIENT_ID));
    expect(
      within(card).queryByRole("button", { name: "New version" }),
    ).toBeNull();
  });

  it("offers no next version once her coaching has ended and no draft exists", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard({
      ...PUBLISHED,
      nextVersion: "none",
      coachingEnded: true,
    });

    // assert
    const card = programCard();
    expect(
      within(card).getByRole("link", { name: "View program" }),
    ).toBeInTheDocument();
    expect(
      within(card).queryByRole("button", { name: "New version" }),
    ).toBeNull();
    expect(
      within(card).queryByRole("link", { name: "Continue draft" }),
    ).toBeNull();
  });

  it("warns of a block starting unfilled within 14 days under the timeline", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard(PUBLISHED);

    // assert
    const warning = within(programCard()).getByText(WARNING);
    expect(
      timeline().compareDocumentPosition(warning) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("does not warn of a filled block", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard({
      ...PUBLISHED,
      plan: {
        ...PUBLISHED.plan,
        blocks: PUBLISHED.plan.blocks.map((block) =>
          block.id === "block-2"
            ? { ...block, written: true, filled: true }
            : block,
        ),
      },
    });

    // assert
    expect(within(programCard()).queryByText(/not filled/)).toBeNull();
  });

  it("does not warn once her coaching has ended", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");

    // act
    await renderCard({
      ...PUBLISHED,
      nextVersion: "none",
      coachingEnded: true,
    });

    // assert
    expect(within(programCard()).queryByText(/not filled/)).toBeNull();
  });

  it("says the version wasn't started on a line under the footer's buttons", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");
    server.use(
      http.post(
        `*${programVersionStartPath(CLIENT_ID)}`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    await renderCard(PUBLISHED);
    const button = within(programCard()).getByRole("button", {
      name: "New version",
    });

    // act
    await user.click(button);

    // assert
    const alert = await within(programCard()).findByRole("alert");
    expect(alert).toHaveTextContent(
      "The new version wasn’t started. Try again.",
    );
    expect(
      button.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(programCard()).getByRole("button", { name: "New version" }),
    ).toBeInTheDocument();
  });

  it("reloads the card and moves focus to its heading when her coaching has ended", async () => {
    // arrange
    viewerIsIn("Europe/Bucharest");
    server.use(
      http.post(`*${programVersionStartPath(CLIENT_ID)}`, () => {
        shownCard = { ...PUBLISHED, nextVersion: "none", coachingEnded: true };

        return HttpResponse.json({ error: "coaching-ended" }, { status: 409 });
      }),
    );
    const user = userEvent.setup();
    await renderCard(PUBLISHED);

    // act
    await user.click(
      within(programCard()).getByRole("button", { name: "New version" }),
    );

    // assert
    await vi.waitFor(() =>
      expect(
        within(programCard()).queryByRole("button", { name: "New version" }),
      ).toBeNull(),
    );
    expect(
      within(programCard()).getByRole("heading", { name: "Program" }),
    ).toHaveFocus();
  });
});

function timeline(): HTMLElement {
  return within(programCard()).getByRole("list", { name: "Plan blocks" });
}

function programCard(): HTMLElement {
  return screen.getByRole("region", { name: "Program" });
}

function blockLines(card: HTMLElement): (string | null)[] {
  return within(within(card).getByRole("list", { name: "Blocks" }))
    .getAllByRole("listitem")
    .map((block) => block.textContent);
}

function LoadedCard() {
  return (
    <ProgramCard card={useLoaderData<ProgramCardView>()} clientId={CLIENT_ID} />
  );
}

async function renderCard(card: ProgramCardView) {
  shownCard = card;
  const router = createMemoryRouter(
    [
      {
        Component: LoadedCard,
        loader: () => shownCard,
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
  await screen.findByRole("region", { name: "Program" });
}
