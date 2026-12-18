// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { configureAxe } from "vitest-axe";

import type {
  Block,
  GuideTextKey,
  GuideTexts,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { exampleDocumentPlan } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";
import { SAMPLE_GUIDE_TEXTS } from "~test-support/sample-program-texts";
import { standardGuideLines } from "~test-support/standard-texts";

import { documentReadingOf, type DocumentReading } from "./document-reading";
import type { ExerciseHrefOf } from "./exercise-links";
import { ProgramDocument } from "./program-document";

const TIME_ZONE = "Europe/Bucharest";
const DAY_ONE = "2026-12-07T10:00:00.000Z";
const PUBLISHED_BEFORE_DAY_ONE = "2026-12-04T10:00:00.000Z";
const PUBLISHED_IN_WEEK_5 = "2027-01-04T10:00:00.000Z";
const PUBLISHED_AFTER_LAST_DAY = "2027-04-05T10:00:00.000Z";

const STRENGTH_TABLE = /: sets and your log$/;

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });

const exerciseHref: ExerciseHrefOf = (exercise) =>
  `https://app.example/client/exercises/${exercise.id}`;

type ReadingChanges = {
  publishedAt?: string;
  nutritionNotes?: string;
  lifestyleNotes?: string;
  guideTexts?: GuideTexts;
  foundation?: Partial<Block>;
  withCoolDown?: boolean;
};

/** The document sets a text's bold lead apart, so a standard text is found by its closing sentence. */
function standardClosingSentence(key: GuideTextKey): string {
  const [lastLine] = standardGuideLines(key, "en").slice(-1);
  const [closing] = lastLine.split(". ").slice(-1);

  return closing;
}

function withCoolDownIn(block: Block): Block {
  return {
    ...block,
    sessions: block.sessions.map((session) => ({
      ...session,
      coolDown: { enabled: true, items: [] },
    })),
  };
}

function readingWith({
  publishedAt = PUBLISHED_BEFORE_DAY_ONE,
  nutritionNotes = "",
  lifestyleNotes = "",
  guideTexts = SAMPLE_GUIDE_TEXTS,
  foundation = {},
  withCoolDown = false,
}: ReadingChanges = {}): DocumentReading {
  const { plan, reading } = exampleDocumentPlan({ foundation });
  const [first, ...later] = reading.content.plan.blocks;

  return documentReadingOf({
    plan: { ...plan, dayOne: DAY_ONE, publishedAt },
    reading: {
      ...reading,
      guideTexts,
      content: {
        ...reading.content,
        nutritionNotes,
        lifestyleNotes,
        plan: {
          blocks: [withCoolDown ? withCoolDownIn(first) : first, ...later],
        },
      },
    },
    changeNote: "",
    clientName: "Ana Pop",
    clientFirstName: "Ana",
  });
}

function renderDocument(reading: DocumentReading) {
  viewerIsIn(TIME_ZONE);

  return render(
    <ProgramDocument exerciseHrefOf={exerciseHref} reading={reading} />,
  );
}

function theDocument(): HTMLElement {
  return screen.getByRole("article", { name: "Ana Pop program" });
}

function weekOverviewIds(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("article[id]"))
    .map((page) => page.id)
    .filter((id) => /^week-\d+$/.test(id));
}

function pageOf(container: HTMLElement, id: string): HTMLElement {
  const page = container.querySelector<HTMLElement>(`#${id}`);
  if (!page) throw new Error(`${id} missing`);

  return page;
}

function follows(earlier: Element, later: Element): boolean {
  return Boolean(
    earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the document's weeks", () => {
  it("holds weeks 1 to 11 and opens all three blocks for a version published before day 1", () => {
    // arrange
    const reading = readingWith();

    // act
    const { container } = renderDocument(reading);

    // assert
    expect(weekOverviewIds(container)).toEqual(
      Array.from({ length: 11 }, (_, index) => `week-${index + 1}`),
    );
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Your program at a glance",
      "How to read your sessions",
      "Foundation",
      "Hypertrophy",
      "Deload",
    ]);
  });

  it("holds weeks 5 to 11, with no Foundation opener, for a version published in week 5", () => {
    // arrange
    const reading = readingWith({ publishedAt: PUBLISHED_IN_WEEK_5 });

    // act
    const { container } = renderDocument(reading);

    // assert
    expect(weekOverviewIds(container)).toEqual([
      "week-5",
      "week-6",
      "week-7",
      "week-8",
      "week-9",
      "week-10",
      "week-11",
    ]);
    expect(
      screen.queryByRole("heading", { level: 2, name: "Foundation" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Hypertrophy" }),
    ).toBeInTheDocument();
  });

  it("still renders its cover, glance, guide and closing, with no week linked, for a version published after the plan's last day", () => {
    // arrange
    const reading = readingWith({
      publishedAt: PUBLISHED_AFTER_LAST_DAY,
      nutritionNotes: "Protein at every meal",
    });

    // act
    renderDocument(reading);

    // assert
    const article = theDocument();
    expect(article.querySelectorAll('a[href^="#week-"]')).toHaveLength(0);
    expect(article.querySelectorAll('[id^="week-"]')).toHaveLength(0);
    expect(
      within(article).getByRole("heading", { level: 1 }),
    ).toBeInTheDocument();
    expect(
      within(article).getByRole("heading", {
        level: 2,
        name: "Your program at a glance",
      }),
    ).toBeInTheDocument();
    expect(
      within(article).getByRole("heading", {
        level: 2,
        name: "How to read your sessions",
      }),
    ).toBeInTheDocument();
    expect(
      within(article).getByRole("heading", { level: 2, name: "Nutrition" }),
    ).toBeInTheDocument();
  });
});

describe("the document's day pages", () => {
  it("follows each week's overview with one page per training day, strength and cardio, in date order", () => {
    // arrange
    const reading = readingWith();

    // act
    const { container } = renderDocument(reading);

    // assert
    const pages = ["week-1", "week-1-mon", "week-1-wed", "week-1-fri"].map(
      (id) => pageOf(container, id),
    );
    pages
      .slice(1)
      .forEach((page, index) => expect(follows(pages[index], page)).toBe(true));
    expect(follows(pages[3], pageOf(container, "week-2"))).toBe(true);
  });

  it("gives every strength day of every written week its own dated page, a later week's included", () => {
    // arrange
    const reading = readingWith();

    // act
    const { container } = renderDocument(reading);

    // assert
    expect(screen.getAllByRole("table", { name: STRENGTH_TABLE })).toHaveLength(
      20,
    );
    expect(
      within(pageOf(container, "week-10-fri")).getByRole("table", {
        name: STRENGTH_TABLE,
      }),
    ).toBeInTheDocument();
    expect(container.querySelector("#week-11-mon")).toBeNull();
  });

  it("prints a repeated week's cardio in full, with no pointer back to the first week", () => {
    // arrange
    const reading = readingWith();

    // act
    const { container } = renderDocument(reading);

    // assert
    const cardioDay = pageOf(container, "week-2-wed");
    expect(
      within(cardioDay).getAllByRole("table", { name: /^Segment / }),
    ).toHaveLength(1);
    expect(within(cardioDay).queryByText(/^Same sets as/)).toBeNull();
  });
});

describe("the document's guide texts", () => {
  it("prints her own warm-up, low-energy, daily-steps and calibration texts where the standard ones printed", () => {
    // arrange
    const standard = renderDocument(
      readingWith({ foundation: { calibrationWeek: true }, guideTexts: {} }),
    ).container;
    const reading = readingWith({
      foundation: { calibrationWeek: true },
      guideTexts: {
        warmUp: "**Warm-up**\nTen minutes on the bike.",
        lowEnergy: "A slow walk is enough today.",
        steps: "**Steps**\nAim for ten thousand.",
        calibration: "**Week one.** Start light and write it all down.",
      },
    });

    // act
    const own = renderDocument(reading).container;

    // assert
    const guide = within(own).getByRole("region", {
      name: "How to read your sessions",
    });
    expect(guide).toHaveTextContent("Ten minutes on the bike.");
    expect(guide).toHaveTextContent("A slow walk is enough today.");
    expect(
      within(own).getByRole("region", { name: "Foundation" }),
    ).toHaveTextContent("Aim for ten thousand.");
    expect(pageOf(own, "week-1")).toHaveTextContent(
      "Start light and write it all down.",
    );
    for (const key of [
      "warmUp",
      "lowEnergy",
      "steps",
      "calibration",
    ] as const) {
      const closing = standardClosingSentence(key);
      expect(standard).toHaveTextContent(closing);
      expect(own).not.toHaveTextContent(closing);
    }
  });

  it("prints the standard guide texts for a version that holds none of its own", () => {
    // arrange
    const reading = readingWith({
      foundation: { calibrationWeek: true },
      guideTexts: {},
    });

    // act
    renderDocument(reading);

    // assert
    const guide = screen.getByRole("region", {
      name: "How to read your sessions",
    });
    expect(guide).toHaveTextContent(standardClosingSentence("warmUp"));
    expect(guide).toHaveTextContent(standardClosingSentence("lowEnergy"));
    expect(
      screen.getByRole("region", { name: "Foundation" }),
    ).toHaveTextContent(standardClosingSentence("steps"));
    expect(pageOf(theDocument(), "week-1")).toHaveTextContent(
      standardClosingSentence("calibration"),
    );
  });

  it("leaves a cleared warm-up out of the reading guide and a cleared steps text out of every opener", () => {
    // arrange
    const written = readingWith({ guideTexts: SAMPLE_GUIDE_TEXTS });
    const cleared = readingWith({
      guideTexts: { ...SAMPLE_GUIDE_TEXTS, warmUp: "", steps: "" },
    });
    const warmUpLine = SAMPLE_GUIDE_TEXTS.warmUp.split("\n").at(-1) ?? "";
    const stepsLine = SAMPLE_GUIDE_TEXTS.steps.split("\n").at(-1) ?? "";

    // act
    const { unmount } = renderDocument(written);
    const shownGuide = screen.getByRole("region", {
      name: "How to read your sessions",
    });
    const shownText = theDocument().textContent;
    unmount();
    renderDocument(cleared);

    // assert
    const guide = screen.getByRole("region", {
      name: "How to read your sessions",
    });
    expect(shownGuide).toHaveTextContent(warmUpLine);
    expect(shownText).toContain(stepsLine);
    expect(guide).not.toHaveTextContent(warmUpLine);
    expect(within(guide).queryByText("Warm-up.")).toBeNull();
    expect(theDocument()).not.toHaveTextContent(stepsLine);
  });

  it("prints the missed-day note in an opener only when the block has one", () => {
    // arrange
    const written = readingWith({
      foundation: { missedDayNote: "**If you miss a day:** Carry on." },
    });
    const cleared = readingWith({ foundation: { missedDayNote: "" } });

    // act
    const { unmount } = renderDocument(written);
    const shown = within(
      screen.getByRole("region", { name: "Foundation" }),
    ).queryByText(/Carry on\./);
    unmount();
    renderDocument(cleared);

    // assert
    expect(shown).not.toBeNull();
    expect(
      within(screen.getByRole("region", { name: "Foundation" })).queryByText(
        /If you miss a day/,
      ),
    ).toBeNull();
  });

  it("prints the cool-down row only when a session has a cool-down and the text is not cleared", () => {
    // arrange
    const written = readingWith({ withCoolDown: true });
    const cleared = readingWith({
      withCoolDown: true,
      guideTexts: { ...SAMPLE_GUIDE_TEXTS, coolDown: "" },
    });
    const without = readingWith();

    // act
    const first = renderDocument(written);
    const writtenShown = theDocument().textContent;
    first.unmount();
    const second = renderDocument(cleared);
    const clearedShown = theDocument().textContent;
    second.unmount();
    renderDocument(without);

    // assert
    expect(writtenShown).toContain("Cool-down (optional, 5 min)");
    expect(clearedShown).not.toContain("Cool-down (optional, 5 min)");
    expect(theDocument().textContent).not.toContain(
      "Cool-down (optional, 5 min)",
    );
  });
});

describe("the document's closing", () => {
  it("closes with Nutrition and Lifestyle when written, and has no closing page when neither is", () => {
    // arrange
    const written = readingWith({
      nutritionNotes: "Protein at every meal",
      lifestyleNotes: "Lights out by 23:00",
    });
    const unwritten = readingWith();

    // act
    const { unmount } = renderDocument(written);
    const nutrition = screen.getByRole("region", { name: "Nutrition" });
    const lifestyle = screen.getByRole("region", { name: "Lifestyle" });
    const closing = nutrition.parentElement;
    const closingHeadings = [
      screen.getByRole("heading", { level: 2, name: "Nutrition" }),
      screen.getByRole("heading", { level: 2, name: "Lifestyle" }),
    ];
    unmount();
    renderDocument(unwritten);

    // assert
    expect(nutrition).toHaveTextContent("Protein at every meal");
    expect(lifestyle).toHaveTextContent("Lights out by 23:00");
    expect(closingHeadings[0].nextElementSibling).toHaveTextContent(
      "Protein at every meal",
    );
    expect(follows(nutrition, lifestyle)).toBe(true);
    expect(closing).toContainElement(lifestyle);
    expect(closing).toHaveClass("print:break-before-page");
    expect(screen.queryByRole("region", { name: "Nutrition" })).toBeNull();
    expect(
      screen.queryByRole("heading", { name: /^(Nutrition|Lifestyle)$/ }),
    ).toBeNull();
  });

  it("heads a closing text with the coach's own title when she wrote one", () => {
    // arrange
    const reading = readingWith({
      nutritionNotes: "**Eating for training**\nProtein at every meal",
    });

    // act
    renderDocument(reading);

    // assert
    const nutrition = screen.getByRole("region", { name: "Nutrition" });
    expect(
      within(nutrition).getByRole("heading", {
        level: 2,
        name: "Eating for training",
      }),
    ).toBeInTheDocument();
  });
});

describe("the document as a whole", () => {
  it("has one h1 and no heading level skipped", () => {
    // arrange
    const reading = readingWith({
      nutritionNotes: "Protein at every meal",
      lifestyleNotes: "Lights out by 23:00",
    });

    // act
    renderDocument(reading);

    // assert
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const levels = screen
      .getAllByRole("heading")
      .map((heading) => Number(heading.tagName.slice(1)));
    expect(levels[0]).toBe(1);
    levels
      .slice(1)
      .forEach((level, index) =>
        expect(level).toBeLessThanOrEqual(levels[index] + 1),
      );
  });

  it("names every sheet's region and passes the axe check", async () => {
    // arrange
    const reading = readingWith({
      nutritionNotes: "Protein at every meal",
      lifestyleNotes: "Lights out by 23:00",
    });

    // act
    const { container } = renderDocument(reading);

    // assert
    const sheets = Array.from(
      container.querySelectorAll<HTMLElement>(
        ':is(section, article):is([class~="print:break-before-page"], [class~="print:break-inside-avoid"])',
      ),
    );
    expect(sheets.length).toBeGreaterThan(0);
    sheets.forEach((sheet) => expect(sheet).toHaveAccessibleName());
    expect((await axe(container)).violations).toEqual([]);
  }, 30_000);

  it("renders no style element", () => {
    // arrange
    const reading = readingWith();

    // act
    const { container } = renderDocument(reading);

    // assert
    expect(container.querySelector("style")).toBeNull();
    expect(theDocument()).toHaveAttribute("data-program-document");
  });

  it("prints in black across the page box, keeping headings with their content, sets whole and column heads on every page", () => {
    // arrange
    const reading = readingWith();

    // act
    renderDocument(reading);

    // assert
    expect(theDocument()).toHaveClass(
      "print:max-w-none",
      "print:p-0!",
      "print:text-black",
      "print:[print-color-adjust:exact]",
      "print:[&_:is(h2,h3,h4)]:break-after-avoid",
      "print:[&_p]:[orphans:3]",
      "print:[&_p]:[widows:3]",
      "print:[&_tbody]:break-inside-avoid",
      "print:[&_thead]:table-header-group",
    );
  });
});
