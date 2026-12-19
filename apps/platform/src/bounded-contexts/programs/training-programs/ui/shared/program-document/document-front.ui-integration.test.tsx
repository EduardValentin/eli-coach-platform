// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
import type { Block } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { DocumentWordingProvider } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { exampleDocumentPlan } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";
import { SAMPLE_GUIDE_TEXTS } from "~test-support/sample-program-texts";
import { standardGuideLines } from "~test-support/standard-texts";

import { DocumentCover } from "./document-cover";
import { DocumentGlance } from "./document-glance";
import { DocumentReadingGuide } from "./document-reading-guide";
import { documentReadingOf, type DocumentReading } from "./document-reading";

const TIME_ZONE = "Europe/Bucharest";
const DAY_ONE = "2026-12-07T10:00:00.000Z";
const PUBLISHED_IN_WEEK_5 = "2027-01-04T10:00:00.000Z";

type ReadingChanges = {
  publishedAt?: string;
  versionNumber?: number;
  changeNote?: string;
  guideTexts?: DocumentReading["guideTexts"];
  header?: Partial<DocumentReading["content"]["header"]>;
  language?: DocumentReading["language"];
  example?: Parameters<typeof exampleDocumentPlan>[0];
};

function readingWith({
  publishedAt,
  versionNumber = 1,
  changeNote = "",
  guideTexts = SAMPLE_GUIDE_TEXTS,
  header,
  language = "en",
  example,
}: ReadingChanges = {}): DocumentReading {
  const { plan, reading } = exampleDocumentPlan(example);

  return documentReadingOf({
    plan: {
      ...plan,
      versionNumber,
      ...(publishedAt ? { dayOne: DAY_ONE, publishedAt } : {}),
    },
    reading: {
      ...reading,
      guideTexts,
      language,
      content: {
        ...reading.content,
        header: { ...reading.content.header, ...header },
      },
    },
    changeNote,
    clientName: "Ana Pop",
    clientFirstName: "Ana",
  });
}

function withoutCardio(): Partial<Block> {
  return { cardioSessions: [] };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the document's cover", () => {
  it("heads the cover with the title as the page's h1 and nothing above it, then From Coach Eli · Version 1 · published 4 December 2026", () => {
    // arrange
    viewerIsIn(TIME_ZONE);

    // act
    const { container } = render(<DocumentCover reading={readingWith()} />);

    // assert
    const cover = container.firstElementChild as HTMLElement;
    expect(cover.firstElementChild).toContainElement(
      within(cover).getByRole("heading", { level: 1 }),
    );
    expect(
      within(cover).getByText(/^From Coach Eli/).parentElement,
    ).toHaveTextContent(
      "From Coach Eli · Version 1 · published 4 December 2026",
    );
    expect(within(cover).queryByText(/^Training program · Version/)).toBeNull();
  });

  it("dates the publication in UTC, not on the viewer's calendar", () => {
    // arrange
    viewerIsIn(TIME_ZONE);
    const reading = readingWith({ publishedAt: "2026-12-04T22:30:00.000Z" });

    // act
    render(<DocumentCover reading={reading} />);

    // assert
    expect(screen.getByText(/^From Coach Eli/).parentElement).toHaveTextContent(
      "published 4 December 2026",
    );
  });

  it("titles the program Ana's training program without a stored title, and with the stored title when there is one", () => {
    // arrange
    const stored = readingWith({ header: { title: "Your first program" } });

    // act
    const { unmount } = render(<DocumentCover reading={readingWith()} />);

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Ana's training program" }),
    ).toBeInTheDocument();

    // act
    unmount();
    render(<DocumentCover reading={stored} />);

    // assert
    expect(
      screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent),
    ).toEqual(["Your first program"]);
  });

  it("shows the focus line and A note from Eli when stored, and neither, label included, when not", () => {
    // arrange
    const written = readingWith({
      header: {
        focus: "Build a base you can keep.",
        personalNote: "Start easy.",
      },
    });

    // act
    const { unmount } = render(<DocumentCover reading={written} />);

    // assert
    expect(screen.getByText("Build a base you can keep.")).toBeInTheDocument();
    expect(
      screen.getByText("A note from Eli").closest("figure"),
    ).toHaveTextContent("Start easy.");

    // act
    unmount();
    render(<DocumentCover reading={readingWith()} />);

    // assert
    expect(screen.queryByText(/A note from/)).toBeNull();
    expect(screen.queryByText("Build a base you can keep.")).toBeNull();
  });

  it("shows no what changed, for a version 2 either", () => {
    // arrange
    const reading = readingWith({
      versionNumber: 2,
      header: { personalNote: "Start easy." },
    });

    // act
    render(<DocumentCover reading={reading} />);

    // assert
    expect(screen.getByText(/^From Coach Eli/).parentElement).toHaveTextContent(
      "Version 2",
    );
    expect(screen.queryByText(/What changed/i)).toBeNull();
  });
});

describe("the document's change note", () => {
  it("prints what changed inside the note block, under the coach's note, on a version 2", () => {
    // arrange
    const reading = readingWith({
      versionNumber: 2,
      header: { personalNote: "Start easy." },
      changeNote: "Squats moved to Friday.",
    });

    // act
    render(<DocumentCover reading={reading} />);

    // assert
    const block = screen.getByText("A note from Eli").closest("figure");
    const note = within(block as HTMLElement);
    expect(note.getByText("What changed:")).toBeInTheDocument();
    expect(block).toHaveTextContent("Start easy.");
    expect(block).toHaveTextContent("Squats moved to Friday.");
    expect(
      note
        .getByText("Start easy.")
        .compareDocumentPosition(note.getByText("Squats moved to Friday.")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("holds the change note alone in the note block when the coach's note is not written", () => {
    // arrange
    const reading = readingWith({
      versionNumber: 2,
      changeNote: "Squats moved to Friday.",
    });

    // act
    render(<DocumentCover reading={reading} />);

    // assert
    const block = screen.getByText("What changed:").closest("figure");
    expect(block).toHaveTextContent("Squats moved to Friday.");
    expect(block?.querySelectorAll("p")).toHaveLength(1);
  });

  it("prints nothing in its place for a version 2 whose change note is not written, and no note block when the coach's note is not written either", () => {
    // arrange
    const reading = readingWith({ versionNumber: 2, changeNote: "  \n" });

    // act
    const { container } = render(<DocumentCover reading={reading} />);

    // assert
    expect(screen.queryByText(/What changed/)).toBeNull();
    expect(container.querySelector("figure")).toBeNull();
  });

  it("prints no change note on a version 1, whatever is stored", () => {
    // arrange
    const reading = readingWith({
      versionNumber: 1,
      header: { personalNote: "Start easy." },
      changeNote: "Squats moved to Friday.",
    });

    // act
    render(<DocumentCover reading={reading} />);

    // assert
    expect(screen.queryByText(/What changed/)).toBeNull();
    expect(screen.queryByText(/Squats moved/)).toBeNull();
    expect(screen.getByText("Start easy.")).toBeInTheDocument();
  });
});

describe("the document's texts are text", () => {
  it("prints a title and a guide text as written, never as markup", () => {
    // arrange
    const reading = readingWith({
      header: { title: "<script>alert(1)</script>" },
      guideTexts: { warmUp: "<img src=x onerror=alert(1)>" },
    });

    // act
    const { container } = render(
      <>
        <DocumentCover reading={reading} />
        <DocumentReadingGuide reading={reading} />
      </>,
    );

    // assert
    expect(screen.getByText("<script>alert(1)</script>")).toBeInTheDocument();
    expect(
      screen.getByText("<img src=x onerror=alert(1)>", { exact: false }),
    ).toBeInTheDocument();
    expect(container.querySelector("script, img")).toBeNull();
  });
});

describe("the document's plan at a glance", () => {
  it("draws the whole plan with every week dated by its start and the key Check-in form day, every two weeks, on Mondays", () => {
    // arrange
    viewerIsIn(TIME_ZONE);

    // act
    render(<DocumentGlance reading={readingWith()} />);

    // assert
    const glance = screen.getByRole("region", {
      name: "Your program at a glance",
    });
    expect(glance).toHaveAttribute("id", "program-at-a-glance");
    const foundation = within(
      within(glance).getByRole("list", { name: "Foundation weeks" }),
    ).getAllByRole("listitem");
    expect(foundation).toHaveLength(4);
    expect(foundation[0]).toHaveTextContent(/1\s*4 Dec/);
    expect(foundation[1]).toHaveTextContent(/2\s*11 Dec/);
    expect(
      within(glance).getByText(
        "Check-in form day, every two weeks, on Mondays",
      ),
    ).toBeInTheDocument();
    expect(within(glance).queryByText("Now")).toBeNull();
    expect(within(glance).queryByRole("toolbar")).toBeNull();
  });

  it("links every week from the publication week to its overview and leaves earlier weeks plain", () => {
    // arrange
    viewerIsIn(TIME_ZONE);
    const reading = readingWith({ publishedAt: PUBLISHED_IN_WEEK_5 });

    // act
    render(<DocumentGlance reading={reading} />);

    // assert
    const glance = screen.getByRole("region", {
      name: "Your program at a glance",
    });
    expect(
      within(glance)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "#week-5",
      "#week-6",
      "#week-7",
      "#week-8",
      "#week-9",
      "#week-10",
      "#week-11",
    ]);
  });

  it("links no week of a version published after the plan's last day", () => {
    // arrange
    viewerIsIn(TIME_ZONE);
    const reading = readingWith({ publishedAt: "2027-04-05T10:00:00.000Z" });

    // act
    render(<DocumentGlance reading={reading} />);

    // assert
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});

describe("the document's guide to reading a session", () => {
  it("explains reps, RIR with what to lift when no weight is listed, the warm-up set, and the effort levels only when the plan has a cardio day", () => {
    // arrange
    const reading = readingWith();

    // act
    const { unmount } = render(<DocumentReadingGuide reading={reading} />);

    // assert
    const guide = screen.getByRole("region", {
      name: "How to read your sessions",
    });
    const terms = within(guide).getAllByRole("term");
    expect(terms.slice(0, 4).map((term) => term.textContent)).toEqual([
      "Reps 8–10",
      expect.stringMatching(/^RIR/),
      expect.stringMatching(/^Warm-up set/),
      "Effort",
    ]);
    expect(terms[1].nextElementSibling).toHaveTextContent(
      "stop each set when you could do about 2 more. RIR 0 means to failure, with good form. No weight listed? Pick one that lets you finish the set at the RIR shown.",
    );
    expect(within(guide).getByText("Easy")).toBeInTheDocument();
    expect(guide).not.toHaveTextContent(/Working set|Your log|A, B, C/);

    // act
    unmount();
    render(
      <DocumentReadingGuide
        reading={readingWith({
          example: {
            foundation: withoutCardio(),
            hypertrophy: withoutCardio(),
          },
        })}
      />,
    );

    // assert
    expect(screen.queryByRole("term", { name: "Effort" })).toBeNull();
  });

  it("gives the warm-up, how to progress and the low-energy session under Every session, and the cool-down only when a session has one", () => {
    // arrange
    const withCoolDown = readingWith();
    const [block] = withCoolDown.content.plan.blocks;
    block.sessions[0].coolDown = {
      enabled: true,
      items: [{ id: "cd-1", exerciseId: "squat", seconds: 30 }],
    } as Block["sessions"][number]["coolDown"];

    // act
    const { unmount } = render(
      <DocumentReadingGuide reading={readingWith()} />,
    );

    // assert
    expect(screen.getByText("Every session")).toBeInTheDocument();
    expect(screen.getByText("Warm-up")).toBeInTheDocument();
    expect(screen.getByText("How to progress")).toBeInTheDocument();
    expect(
      screen.getByText("Low-energy session (20–30 min)"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Cool-down/)).toBeNull();

    // act
    unmount();
    render(<DocumentReadingGuide reading={withCoolDown} />);

    // assert
    expect(screen.getByText(/^Cool-down/)).toBeInTheDocument();
  });

  it("reads an unstored guide text from the standards in the program's language", () => {
    // arrange
    const english = render(
      <DocumentReadingGuide reading={readingWith({ guideTexts: {} })} />,
    );
    const englishText = english.container.textContent;
    english.unmount();

    // act
    const romanian = render(
      <DocumentReadingGuide
        reading={readingWith({ guideTexts: {}, language: "ro" })}
      />,
    );

    // assert
    const romanianWarmUp = standardGuideLines("warmUp", "ro").at(-1);
    const englishWarmUp = standardGuideLines("warmUp", "en").at(-1);
    expect(englishText).toContain(englishWarmUp);
    expect(romanian.container.textContent).toContain(romanianWarmUp);
    expect(romanian.container.textContent).not.toContain(englishWarmUp);
  });

  it("reads the guide's own wording in Romanian for a Romanian program, inside the document", () => {
    // arrange
    const reading = readingWith({ language: "ro" });
    const romanian = documentWordingOf("ro").readingGuide;

    // act
    render(
      <DocumentWordingProvider language="ro">
        <DocumentReadingGuide reading={reading} />
      </DocumentWordingProvider>,
    );

    // assert
    expect(
      screen.getByRole("heading", { name: romanian.heading }),
    ).toBeInTheDocument();
    expect(screen.queryByText("How to read your sessions")).toBeNull();
    expect(screen.getByText("RIR")).toBeInTheDocument();
  });
});
