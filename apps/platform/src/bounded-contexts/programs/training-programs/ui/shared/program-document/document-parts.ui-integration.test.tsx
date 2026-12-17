// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  blockTexts,
  programWideTexts,
  type Block,
  type GuideTexts,
  type ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { examplePublishedPage } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";

import {
  DocumentEditingProvider,
  type DocumentEditing,
  type HeadingLevel,
  type TextSlotProps,
} from "./document-editing";
import { documentReadingOf, type DocumentReading } from "./document-reading";
import type { ExerciseHrefOf } from "./exercise-links";
import { ProgramDocument, type DocumentPart } from "./program-document";

const TIME_ZONE = "Europe/Bucharest";
const DAY_ONE = "2026-12-04T12:00:00.000Z";
const TODAY = "2026-12-16T12:00:00.000Z";
const PUBLISHED_BEFORE_DAY_ONE = "2026-12-03T12:00:00.000Z";

const PROGRAM_WIDE: DocumentPart = { kind: "program-wide" };
const FOUNDATION: DocumentPart = { kind: "block", blockId: "block-1" };
const DELOAD: DocumentPart = { kind: "block", blockId: "block-3" };

const exerciseHref: ExerciseHrefOf = (exercise) =>
  `https://app.example/client/exercises/${exercise.id}`;

const ALL_GUIDE_TEXTS: Required<GuideTexts> = {
  legend: "**How to read**\n**RIR 1–2** — Reps left in the tank.",
  noWeight: "Pick a weight you can lift with good form.",
  warmUp: "**Warm-up**\nTen minutes on the bike.",
  progression: "Add reps first, then weight.",
  coolDown: "Stretch for five minutes.",
  lowEnergy: "**Low energy**\nA slow walk is enough today.",
  calibration: "**Week one.** Start light and write it all down.",
  steps: "**Steps**\nAim for ten thousand.",
};

const NO_GUIDE_TEXTS: Required<GuideTexts> = {
  legend: "",
  noWeight: "",
  warmUp: "",
  progression: "",
  coolDown: "",
  lowEnergy: "",
  calibration: "",
  steps: "",
};

const WRITTEN_FOUNDATION: Partial<Block> = {
  introText: "**Foundation**\nLearn the lifts.",
  clientNote: "Take it easy on the first Monday.",
  split: { shape: "full-body", name: "", text: "**Split:** Full body twice." },
  missedDayNote: "**If you miss a day:** Carry on.",
};

type ReadingChanges = {
  written: boolean;
  versionNumber?: number;
  publishedAt?: string;
  coolDown?: boolean;
  foundation?: Partial<Block>;
};

/** Every Foundation exercise keeps its first week's targets, so its later weeks print the same pages. */
function heldTargets(): Partial<Block> {
  const [foundation] = examplePublishedPage().reading.content.plan.blocks;

  return {
    sessions: foundation.sessions.map((session) => ({
      ...session,
      rows: session.rows.map((row) => ({
        ...row,
        progression: { kind: "custom", text: "Hold the weight." },
      })),
    })),
  };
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
  written,
  versionNumber = 2,
  publishedAt = TODAY,
  coolDown = true,
  foundation = {},
}: ReadingChanges): DocumentReading {
  const { plan, reading } = examplePublishedPage({
    foundation: { ...(written ? WRITTEN_FOUNDATION : {}), ...foundation },
  });
  const [first, ...later] = reading.content.plan.blocks;

  return documentReadingOf(
    {
      plan: {
        ...plan,
        versionNumber,
        dayOne: DAY_ONE,
        publishedAt,
        now: publishedAt,
      },
      reading: {
        ...reading,
        guideTexts: written ? ALL_GUIDE_TEXTS : NO_GUIDE_TEXTS,
        content: {
          ...reading.content,
          header: written
            ? {
                title: "Your first program",
                focus: "Learn the squat.",
                personalNote: "So glad to start this with you.",
              }
            : { title: "", focus: "", personalNote: "" },
          nutritionNotes: written ? "Protein at every meal" : "",
          lifestyleNotes: written ? "Lights out by 23:00" : "",
          plan: {
            blocks: [coolDown ? withCoolDownIn(first) : first, ...later],
          },
        },
      },
      changeNote: written ? "Moved the squat to Mondays." : "",
      clientName: "Ana Pop",
      clientFirstName: "Ana",
      appAddress: "https://evoa.example/eli-coach-platform",
    },
    TIME_ZONE,
  );
}

function slotName(target: ProgramTextTarget): string {
  return `${target.kind}:${target.key}`;
}

function Slot({ target }: TextSlotProps) {
  return <div data-slot={slotName(target)} />;
}

const SLOT_EDITING: DocumentEditing = { Slot };

type Context = { editing: DocumentEditing | null; topLevel: HeadingLevel };

function renderDocument(
  reading: DocumentReading,
  part?: DocumentPart,
  context?: Context,
) {
  viewerIsIn(TIME_ZONE);
  const document = (
    <ProgramDocument
      exerciseHrefOf={exerciseHref}
      part={part}
      reading={reading}
    />
  );
  const wrapped = (children: ReactNode) =>
    context ? (
      <DocumentEditingProvider
        editing={context.editing}
        topLevel={context.topLevel}
      >
        {children}
      </DocumentEditingProvider>
    ) : (
      children
    );

  return render(wrapped(document));
}

/** React's generated ids differ from one render to the next. */
function withoutGeneratedIds(html: string): string {
  return html.replace(/_r_\w+_|«\w+»|:r\w+:/g, "id");
}

function theDocument(): HTMLElement {
  return screen.getByRole("article", { name: "Ana Pop program" });
}

function weekOverviewIds(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("article[id]"))
    .map((page) => page.id)
    .filter((id) => /^week-\d+$/.test(id));
}

function pageIds(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("article[id]")).map(
    (page) => page.id,
  );
}

function outline(): string[] {
  return screen
    .getAllByRole("heading")
    .map((heading) => `${heading.tagName}:${heading.textContent}`);
}

function headingLevels(): number[] {
  return screen
    .getAllByRole("heading")
    .map((heading) => Number(heading.tagName.slice(1)));
}

function expectNoSkippedLevel(levels: readonly number[]) {
  levels
    .slice(1)
    .forEach((level, index) =>
      expect(level).toBeLessThanOrEqual(levels[index] + 1),
    );
}

function slotsIn(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("[data-slot]")).map(
    (slot) => slot.getAttribute("data-slot") ?? "",
  );
}

function foundationOf(reading: DocumentReading): Block {
  return reading.content.plan.blocks[0];
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the whole document", () => {
  it("the whole document prints as before", () => {
    // arrange
    const reading = readingWith({
      written: true,
      publishedAt: PUBLISHED_BEFORE_DAY_ONE,
    });

    // act
    const plain = renderDocument(reading);
    const plainHtml = withoutGeneratedIds(plain.container.innerHTML);
    const plainOutline = outline();
    const plainWeeks = weekOverviewIds(plain.container);
    plain.unmount();
    const whole = renderDocument(reading, { kind: "whole" });
    const wholeHtml = withoutGeneratedIds(whole.container.innerHTML);
    whole.unmount();
    const noContext = renderDocument(reading, undefined, {
      editing: null,
      topLevel: 1,
    });

    // assert
    expect(plainOutline.filter((heading) => heading.startsWith("H2:"))).toEqual(
      [
        "H2:Your program at a glance",
        "H2:How to read your sessions",
        "H2:Foundation",
        "H2:Hypertrophy",
        "H2:Deload",
        "H2:Nutrition",
        "H2:Lifestyle",
      ],
    );
    expect(plainOutline[0]).toBe("H1:Your first program");
    expect(plainWeeks).toEqual(
      Array.from({ length: 11 }, (_, index) => `week-${index + 1}`),
    );
    expect(theDocument()).not.toHaveTextContent(/print the same/);
    expect(wholeHtml).toBe(plainHtml);
    expect(withoutGeneratedIds(noContext.container.innerHTML)).toBe(plainHtml);
  });
});

describe("the program-wide part", () => {
  it("the program-wide part", () => {
    // arrange
    const reading = readingWith({ written: true });

    // act
    const { container } = renderDocument(reading, PROGRAM_WIDE);

    // assert
    const article = theDocument();
    expect(
      within(article).getByRole("heading", { level: 1 }),
    ).toHaveTextContent("Your first program");
    expect(
      within(article).getByRole("region", { name: "Your program at a glance" }),
    ).toBeInTheDocument();
    expect(
      within(article).getByRole("region", {
        name: "How to read your sessions",
      }),
    ).toBeInTheDocument();
    expect(
      within(article).getByRole("region", { name: "Nutrition" }),
    ).toBeInTheDocument();
    expect(
      within(article).queryByRole("region", { name: "Foundation" }),
    ).toBeNull();
    expect(pageIds(container)).toEqual([]);
    expect(article.querySelectorAll('a[href^="#week-"]')).toHaveLength(0);
    expect(
      within(
        within(article).getByRole("region", {
          name: "Your program at a glance",
        }),
      ).queryAllByRole("link"),
    ).toHaveLength(0);
  });
});

describe("a block's part", () => {
  it("Foundation's part shows its first week whatever the date", () => {
    // arrange
    const reading = readingWith({ written: true, foundation: heldTargets() });

    // act
    const { container } = renderDocument(reading, FOUNDATION);

    // assert
    const article = theDocument();
    expect(
      within(article).getByRole("region", { name: "Foundation" }),
    ).toBeInTheDocument();
    expect(weekOverviewIds(container)).toEqual(["week-1"]);
    expect(
      within(article).getByRole("heading", { name: /^4–10\sDecember$/ }),
    ).toBeInTheDocument();
    expect(pageIds(container).sort()).toEqual([
      "week-1",
      "week-1-fri",
      "week-1-mon",
      "week-1-wed",
    ]);
    expect(article).not.toHaveTextContent(/From Coach/);
    expect(within(article).queryByRole("heading", { level: 1 })).toBeNull();
    expect(
      within(article).getByText(
        "Weeks 2–4 print the same pages with their own dates.",
      ),
    ).toBeInTheDocument();
  });

  it("names the later weeks that print the same sessions with their own targets", () => {
    // arrange
    const reading = readingWith({ written: true });

    // act
    renderDocument(reading, FOUNDATION);

    // assert
    expect(
      screen.getByText(
        "Weeks 2–4 print the same sessions with their own dates and targets.",
      ),
    ).toBeInTheDocument();
  });

  it("has no repeated-weeks line for a one-week block", () => {
    // arrange
    const reading = readingWith({ written: true });

    // act
    const { container } = renderDocument(reading, DELOAD);

    // assert
    expect(screen.getByRole("region", { name: "Deload" })).toBeInTheDocument();
    expect(weekOverviewIds(container)).toEqual(["week-11"]);
    expect(theDocument()).not.toHaveTextContent(/print the same/);
  });
});

describe("the document's headings", () => {
  it("headings nest under the builder's", () => {
    // arrange
    const reading = readingWith({ written: true });

    // act
    const programWide = renderDocument(reading, PROGRAM_WIDE, {
      editing: null,
      topLevel: 2,
    });
    const programWideLevels = headingLevels();
    const title = screen.getByRole("heading", { name: "Your first program" });
    const nutrition = screen.getByRole("heading", { name: "Nutrition" });
    const lifestyle = screen.getByRole("heading", { name: "Lifestyle" });
    const programWideTags = [title, nutrition, lifestyle].map(
      (heading) => heading.tagName,
    );
    programWide.unmount();
    renderDocument(reading, FOUNDATION, { editing: null, topLevel: 1 });
    const blockLevels = headingLevels();

    // assert
    expect(programWideTags).toEqual(["H2", "H3", "H3"]);
    expect(programWideLevels[0]).toBe(2);
    expect(programWideLevels).not.toContain(1);
    expectNoSkippedLevel(programWideLevels);
    expect(blockLevels[0]).toBe(2);
    expect(blockLevels).not.toContain(1);
    expectNoSkippedLevel(blockLevels);
    expect(
      within(screen.getByRole("region", { name: "Foundation" })).getByRole(
        "heading",
        { level: 3, name: "Foundation" },
      ),
    ).toBeInTheDocument();
  });
});

describe("a draft's cover", () => {
  it("a draft's cover says draft", () => {
    // arrange
    const reading: DocumentReading = {
      ...readingWith({ written: true }),
      issue: "draft",
    };

    // act
    renderDocument(reading, PROGRAM_WIDE);

    // assert
    expect(screen.getByText(/^From Coach Eli/).parentElement).toHaveTextContent(
      "From Coach Eli · Version 2 · draft",
    );
  });
});

describe.each([
  { written: true, state: "written" },
  { written: false, state: "unwritten" },
])("with an editing context, on the $state reading", ({ written }) => {
  it("every text has one slot, where it prints", () => {
    // arrange
    const versionTwo = readingWith({ written });
    const versionOne = readingWith({ written, versionNumber: 1 });
    const withoutCoolDown = readingWith({ written, coolDown: false });
    const calibrated = readingWith({
      written,
      foundation: { calibrationWeek: true },
    });
    const context = { editing: SLOT_EDITING, topLevel: 2 } as const;

    // act
    const twoSlots = slotsIn(
      renderDocument(versionTwo, PROGRAM_WIDE, context).container,
    );
    cleanup();
    const oneSlots = slotsIn(
      renderDocument(versionOne, PROGRAM_WIDE, context).container,
    );
    cleanup();
    const noCoolDownSlots = slotsIn(
      renderDocument(withoutCoolDown, PROGRAM_WIDE, context).container,
    );
    cleanup();
    const foundationSlots = slotsIn(
      renderDocument(versionTwo, FOUNDATION, { ...context, topLevel: 1 })
        .container,
    );
    cleanup();
    const calibrated1 = renderDocument(calibrated, FOUNDATION, {
      ...context,
      topLevel: 1,
    });
    const calibratedSlots = slotsIn(calibrated1.container);
    const weekOne = calibrated1.container.querySelector("#week-1");

    // assert
    expect(twoSlots).toEqual(programWideTexts(versionTwo, 2).map(slotName));
    expect(twoSlots).toHaveLength(12);
    expect(oneSlots).not.toContain("version:changeNote");
    expect(oneSlots).toEqual(programWideTexts(versionOne, 1).map(slotName));
    expect(noCoolDownSlots).not.toContain("guide:coolDown");
    expect(noCoolDownSlots).toEqual(
      programWideTexts(withoutCoolDown, 2).map(slotName),
    );
    expect([...foundationSlots].sort()).toEqual(
      blockTexts(foundationOf(versionTwo)).map(slotName).sort(),
    );
    expect(foundationSlots).not.toContain("guide:calibration");
    expect([...calibratedSlots].sort()).toEqual(
      blockTexts(foundationOf(calibrated)).map(slotName).sort(),
    );
    expect(
      weekOne?.querySelector('[data-slot="guide:calibration"]'),
    ).not.toBeNull();
  });
});

describe("without an editing context", () => {
  it("without an editing context an unwritten text leaves nothing", () => {
    // arrange
    const reading = readingWith({ written: false });

    // act
    const programWide = renderDocument(reading, PROGRAM_WIDE);
    const article = theDocument();
    const guide = within(article).getByRole("region", {
      name: "How to read your sessions",
    });
    const terms = within(guide)
      .queryAllByRole("term")
      .map((term) => term.textContent);
    const everySession = within(guide).queryByText("Every session");
    const hasClosing =
      within(article).queryByRole("region", {
        name: /^(Nutrition|Lifestyle)$/,
      }) !== null;
    const hasNote = article.querySelector("figure") !== null;
    const coverText = article.querySelector("header")?.textContent;
    programWide.unmount();
    const block = renderDocument(reading, FOUNDATION);
    const opener = screen.getByRole("region", { name: "Foundation" });
    const weekOne = block.container.querySelector("#week-1");

    // assert
    expect(hasClosing).toBe(false);
    expect(hasNote).toBe(false);
    expect(coverText).not.toMatch(/note from/i);
    expect(terms[0]).toMatch(/^Warm-up set/);
    expect(
      terms.filter((term) => /No weight listed|RIR/.test(term ?? "")),
    ).toEqual([]);
    expect(everySession).toBeNull();
    expect(opener.querySelector("figure")).toBeNull();
    expect(opener).not.toHaveTextContent(/Foundation block/);
    expect(opener.querySelector('[class~="border-t-2"]')).toBeNull();
    expect(opener.children).toHaveLength(1);
    expect(weekOne).not.toHaveTextContent(/Week one/);
  });
});
