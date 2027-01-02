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
import { createMemoryRouter, data, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { OwnCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { CLIENT_PORTAL_PATH } from "~/bounded-contexts/access/public/paths";
import {
  CLIENT_PROGRAM_PATH,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ExerciseRow } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramStatus } from "~/bounded-contexts/sales/subscriptions/public/program-status";
import { examplePublishedPage } from "~test-support/published-program-page";
import { SAMPLE_GUIDE_TEXTS } from "~test-support/sample-program-texts";
import {
  spokenText,
  viewerIsIn,
  weekHeading,
} from "~test-support/program-reader";
import {
  everyDayLunchNutrition,
  SWAPPABLE_PILAF,
  TURKEY_WRAP,
} from "~test-support/version-nutrition";
import { stubMatchMedia } from "~test-support/viewport";

import ClientProgramRoute, { shouldRevalidate, type loader } from "./program";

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
  const page = examplePublishedPage({
    now: "2026-12-16T10:00:00.000Z",
    guideTexts: SAMPLE_GUIDE_TEXTS,
  });

  return {
    state: "published" as const,
    plan: page.plan,
    reading: page.reading,
    versions: [
      { number: 1, publishedAt: page.plan.publishedAt, changeNote: "" },
    ],
    whatChanged: null,
    nutrition: [],
  };
})();

const OPEN_FORM: OwnCheckInFormView = {
  state: "form",
  now: "2026-12-16T10:00:00.000Z",
  dayOne: "2026-12-04T12:00:00.000Z",
  nextWeeklyCall: null,
  sentForms: [],
};

const SENT_FORM: OwnCheckInFormView = {
  ...OPEN_FORM,
  sentForms: [
    { weeklyCallId: null, planWeek: 2, sentAt: "2026-12-16T09:00:00.000Z" },
  ],
};

const PUBLISHED_WITH_NOTE = publishedVersion(2, "Squats moved to Friday.");

type SwapAnswer = { body: unknown; status: number };

const SWAP_SAVED: SwapAnswer = { body: { outcome: "swapped" }, status: 200 };

let dismissals: number;
let swapAnswer: SwapAnswer;

beforeEach(() => {
  dismissals = 0;
  swapAnswer = SWAP_SAVED;
  viewerIsIn("Europe/Bucharest");
  Element.prototype.scrollIntoView = () => {};
  stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
});

type ProgramPageLoadOf = ProgramPageLoad extends infer Load
  ? Load extends ProgramPageLoad
    ? Omit<Load, "checkInForm"> & { checkInForm?: OwnCheckInFormView }
    : never
  : never;

function renderProgramPage(
  loadedProgram: ProgramPageLoadOf | (() => ProgramPageLoadOf),
  search = "",
) {
  const withForm = (load: ProgramPageLoadOf) => ({
    checkInForm: { state: "no-form" },
    ...load,
  });
  const loaded =
    typeof loadedProgram === "function"
      ? () => withForm(loadedProgram())
      : withForm(loadedProgram);

  const router = createMemoryRouter(
    [
      {
        Component: ClientProgramRoute,
        loader: typeof loaded === "function" ? loaded : () => loaded,
        path: CLIENT_PROGRAM_PATH,
        shouldRevalidate,
      },
      {
        action: () => {
          dismissals += 1;
          return { status: "dismissed" };
        },
        path: TRAINING_PROGRAMS_API_PATHS.ownWhatChangedDismissal,
      },
      {
        // Single fetch hands the router a swap's answer with its HTTP status.
        action: () => data(swapAnswer.body, { status: swapAnswer.status }),
        path: TRAINING_PROGRAMS_API_PATHS.ownRecipeSwap,
      },
    ],
    { initialEntries: [`${CLIENT_PROGRAM_PATH}${search}`] },
  );

  return render(<RouterProvider router={router} />);
}

describe("her Program page", () => {
  it("has one Program heading with nothing beside it", async () => {
    // arrange, act
    renderProgramPage({
      program: { state: "awaiting" },
      programStatus: null,
    });

    // assert
    const headings = await screen.findAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Program");
    expect(screen.queryByRole("link", { name: /PDF/ })).not.toBeInTheDocument();
  });

  it("shows PDF beside the title, named with the version, leading to /client/program/document", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
      checkInForm: OPEN_FORM,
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
    renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
      checkInForm: OPEN_FORM,
    });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    expect(
      screen.queryByRole("heading", { name: "Versions" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "PDF: download version 1" }),
    ).toBeInTheDocument();
  });

  it("puts the actions below the title on a phone and beside it from a tablet up once her program is published", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
      checkInForm: OPEN_FORM,
    });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    const header = container.querySelector("header");
    expect(header).toHaveClass("flex-col", "md:flex-row", "md:justify-between");
  });

  it("shows the check-in form control beside the PDF link in the header of a published program", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
      checkInForm: OPEN_FORM,
    });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    const header = container.querySelector("header") as HTMLElement;
    const control = within(header).getByRole("link", { name: "Check-in form" });
    const pdf = within(header).getByRole("link", { name: /^PDF/ });
    expect(control).toHaveAttribute("href", CLIENT_CHECK_IN_FORM_PATH);
    expect(
      control.compareDocumentPosition(pdf) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows Your forms between the check-in form control and the PDF link, leading to her sent forms", async () => {
    // arrange, act
    const { container } = renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
      checkInForm: OPEN_FORM,
    });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    const header = container.querySelector("header") as HTMLElement;
    const control = within(header).getByRole("link", { name: "Check-in form" });
    const forms = within(header).getByRole("link", {
      name: "Your forms: sent check-in forms",
    });
    const pdf = within(header).getByRole("link", { name: /^PDF/ });
    expect(forms).toHaveAttribute("href", "/client/program/check-in-forms");
    expect(
      control.compareDocumentPosition(forms) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      forms.compareDocumentPosition(pdf) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps Your forms while the check-in form control is switched off", async () => {
    // arrange, act
    renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
      checkInForm: SENT_FORM,
    });

    // assert
    expect(
      await screen.findByRole("link", {
        name: "Your forms: sent check-in forms",
      }),
    ).toBeInTheDocument();
  });

  it("offers no check-in form while her program is on its way", async () => {
    // arrange, act
    renderProgramPage({
      program: { state: "awaiting" },
      programStatus: NEEDS_DETAILS,
    });

    // assert
    expect(await screen.findByText(ON_ITS_WAY)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Check-in form" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Check-in form" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^Your forms/ }),
    ).not.toBeInTheDocument();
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
    renderProgramPage({
      program: PUBLISHED,
      programStatus: null,
      checkInForm: OPEN_FORM,
    });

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

describe("what changed in her version", () => {
  it("shows what changed first under the Program heading, above the week", async () => {
    // arrange, act
    renderProgramPage({ program: PUBLISHED_WITH_NOTE, programStatus: null });

    // assert
    const heading = await screen.findByRole("heading", {
      level: 1,
      name: "Program",
    });
    const notice = whatChangedNotice();
    expect(notice).toHaveTextContent("What changed: Squats moved to Friday.");
    expect(inDocumentOrder([heading, notice, weekHeading()])).toBe(true);
  });

  it("moves focus to the Program heading after she dismisses with the keyboard", async () => {
    // arrange
    const user = userEvent.setup();
    renderProgramPage({ program: PUBLISHED_WITH_NOTE, programStatus: null });
    await screen.findByRole("heading", { level: 1, name: "Program" });
    within(whatChangedNotice())
      .getByRole("button", { name: "Dismiss" })
      .focus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Program" }),
    ).toHaveFocus();
    expect(queryWhatChangedNotice()).toBeNull();
  });

  it("keeps one h1 with the notice shown", async () => {
    // arrange, act
    renderProgramPage({ program: PUBLISHED_WITH_NOTE, programStatus: null });

    // assert
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    expect(whatChangedNotice()).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("stays on the version it showed when she dismisses on an out-of-date page", async () => {
    // arrange
    const user = userEvent.setup();
    let loads = 0;
    renderProgramPage(() => {
      loads += 1;
      return {
        program:
          loads === 1
            ? PUBLISHED_WITH_NOTE
            : publishedVersion(3, "Deload moved a week earlier."),
        programStatus: null,
      };
    });
    await screen.findByRole("heading", { level: 2, name: "Plan" });

    // act
    await user.click(
      within(whatChangedNotice()).getByRole("button", { name: "Dismiss" }),
    );

    // assert
    await waitFor(() => expect(dismissals).toBe(1));
    expect(loads).toBe(1);
    expect(
      screen.getByRole("link", { name: "PDF: download version 2" }),
    ).toBeInTheDocument();
    expect(queryWhatChangedNotice()).toBeNull();
  });

  it("keeps the notice hidden while she moves to another week after dismissing", async () => {
    // arrange
    const user = userEvent.setup();
    renderProgramPage(() => ({
      program: PUBLISHED_WITH_NOTE,
      programStatus: null,
    }));
    await screen.findByRole("heading", { level: 2, name: "Plan" });
    await user.click(
      within(whatChangedNotice()).getByRole("button", { name: "Dismiss" }),
    );
    await waitFor(() => expect(dismissals).toBe(1));

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));

    // assert
    expect(weekHeading()).toBeInTheDocument();
    expect(queryWhatChangedNotice()).toBeNull();
  });
});

describe("a recipe swap on her Program page", () => {
  const MONDAY_28_DECEMBER = "2026-12-28T10:00:00.000Z";

  function publishedWithLunch(
    swaps: { day: string; placedRecipeId: string; alternativeId: string }[],
    alternatives = SWAPPABLE_PILAF.alternatives,
  ) {
    const page = examplePublishedPage({ now: MONDAY_28_DECEMBER });

    return {
      ...PUBLISHED,
      plan: page.plan,
      nutrition: [
        {
          versionNumber: 1,
          nutrition: everyDayLunchNutrition([
            { ...SWAPPABLE_PILAF, alternatives },
          ]),
          swaps,
        },
      ],
    };
  }

  async function confirmSwap(user: ReturnType<typeof userEvent.setup>) {
    await user.click(
      await screen.findByRole("button", { name: "Swap Chicken pilaf" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Swap Chicken pilaf",
    });
    await user.click(
      within(dialog).getByRole("button", { name: "Use Tuna rice bowl" }),
    );

    return dialog;
  }

  it("reads her page again once the swap is saved, and shows it", async () => {
    // arrange
    const user = userEvent.setup();
    let loads = 0;
    renderProgramPage(() => {
      loads += 1;
      return {
        program: publishedWithLunch(
          loads === 1
            ? []
            : [
                {
                  day: "2026-12-28",
                  placedRecipeId: "pilaf",
                  alternativeId: "tuna-bowl",
                },
              ],
        ),
        programStatus: null,
      };
    }, "?view=nutrition");

    // act
    await confirmSwap(user);

    // assert
    expect(
      await screen.findByRole("button", {
        name: "Undo swap to Tuna rice bowl",
      }),
    ).toBeVisible();
    expect(loads).toBe(2);
  });

  it("reads her page again after a swap the server refused, so the chooser shows what is still offered", async () => {
    // arrange
    const user = userEvent.setup();
    swapAnswer = {
      body: { outcome: "refused", reason: "not-offered" },
      status: 409,
    };
    let loads = 0;
    renderProgramPage(() => {
      loads += 1;
      return {
        program: publishedWithLunch(
          [],
          loads === 1 ? SWAPPABLE_PILAF.alternatives : [TURKEY_WRAP],
        ),
        programStatus: null,
      };
    }, "?view=nutrition");

    // act
    const dialog = await confirmSwap(user);

    // assert
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "That recipe is no longer available. Choose another.",
    );
    expect(loads).toBe(2);
    expect(
      within(dialog).getByRole("button", { name: "Use Turkey wrap" }),
    ).toBeVisible();
  });

  it("does not read her page again when the swap could not be sent", async () => {
    // arrange
    const user = userEvent.setup();
    swapAnswer = { body: { status: "unreachable" }, status: 503 };
    let loads = 0;
    renderProgramPage(() => {
      loads += 1;
      return { program: publishedWithLunch([]), programStatus: null };
    }, "?view=nutrition");

    // act
    const dialog = await confirmSwap(user);

    // assert
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "We could not save your swap. Try again.",
    );
    expect(loads).toBe(1);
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

describe("her Program page for a Romanian program", () => {
  it("reads in English for a program whose language is Romanian", async () => {
    // arrange
    const user = userEvent.setup();
    const english = publishedIn("en");
    const romanian = publishedIn("ro");

    // act
    const englishPageText = await pageTextWithHowToRead(user, english);
    cleanup();
    const romanianPageText = await pageTextWithHowToRead(user, romanian);

    // assert
    expect(romanianPageText).toContain("How to read this");
    expect(romanianPageText).toBe(englishPageText);
  });
});

function publishedIn(language: "en" | "ro") {
  const page = examplePublishedPage({
    now: "2026-12-16T10:00:00.000Z",
    guideTexts: SAMPLE_GUIDE_TEXTS,
  });

  return {
    state: "published" as const,
    plan: page.plan,
    reading: { ...page.reading, language },
    versions: [
      { number: 1, publishedAt: page.plan.publishedAt, changeNote: "" },
    ],
    whatChanged: null,
    nutrition: [],
  };
}

async function pageTextWithHowToRead(
  user: ReturnType<typeof userEvent.setup>,
  program: ReturnType<typeof publishedIn>,
): Promise<string> {
  const { container } = renderProgramPage(
    { program, programStatus: null },
    "?week=3&day=mon",
  );
  await user.click(
    await screen.findByRole("button", { name: "How to read this" }),
  );
  await screen.findByRole("region", { name: "How to read this" });

  return container.textContent ?? "";
}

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
    versions: [
      { number: 1, publishedAt: page.plan.publishedAt, changeNote: "" },
    ],
    whatChanged: null,
    nutrition: [],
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

function publishedVersion(versionNumber: number, changeNote: string) {
  const earlier = Array.from({ length: versionNumber - 1 }, (_, index) => ({
    number: versionNumber - 1 - index,
    publishedAt: PUBLISHED.plan.publishedAt,
    changeNote: "",
  }));

  return {
    ...PUBLISHED,
    plan: { ...PUBLISHED.plan, versionNumber },
    versions: [
      {
        number: versionNumber,
        publishedAt: PUBLISHED.plan.publishedAt,
        changeNote,
      },
      ...earlier,
    ],
    whatChanged: { versionNumber, changeNote },
  };
}

function queryWhatChangedNotice(): HTMLElement | null {
  return (
    screen
      .queryAllByRole("status")
      .find((status) => status.textContent?.startsWith("What changed:")) ?? null
  );
}

function whatChangedNotice(): HTMLElement {
  const notice = queryWhatChangedNotice();
  if (notice === null) throw new Error("No what-changed notice is shown.");

  return notice;
}

function inDocumentOrder(elements: HTMLElement[]): boolean {
  return elements.every(
    (element, index) =>
      index === 0 ||
      Boolean(
        elements[index - 1].compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ),
  );
}
