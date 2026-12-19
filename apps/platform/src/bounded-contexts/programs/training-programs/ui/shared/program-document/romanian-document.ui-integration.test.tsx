// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { templateText } from "~/bounded-contexts/programs/training-programs/domain/program/program-templates";
import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
import type { ProgramLanguage } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { parseTemplate } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import {
  COACH_MARK,
  referenceDocumentReading,
} from "~test-support/reference-program";
import { stringLeavesOf } from "~test-support/wording-leaves";

import type { DocumentReading } from "./document-reading";
import { ProgramDocument } from "./program-document";

const KEY_TERMS = [
  "RIR",
  "Superset",
  "Drop set",
  "Rest-pause",
  "Tempo",
  "Deload",
];
const MARKS = /^[\d\s.,:×·–—~()+/-]*(kg|min|s)?$/;
const POSITION = /^[A-D]\d?$/;

afterEach(() => {
  cleanup();
});

function renderReading(reading: DocumentReading): HTMLElement {
  const { container } = render(
    <ProgramDocument exerciseHrefOf={() => null} reading={reading} />,
  );

  return container;
}

function renderDocument(language: ProgramLanguage): HTMLElement {
  return renderReading(referenceDocumentReading(language));
}

/** Every text the page shows, in document order. */
function textsOf(container: HTMLElement): string[] {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const texts: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? "";
    if (text !== "") texts.push(text);
  }

  return texts;
}

/** Every text the page shows, then every name it gives a screen reader, in document order. */
function wordsOf(container: HTMLElement): string[] {
  const labels = [...container.querySelectorAll("[aria-label]")].map(
    (element) => element.getAttribute("aria-label") ?? "",
  );

  return [...textsOf(container), ...labels];
}

/** The entries both sheets spell alike, such as "Set". */
function spelledTheSame(): Set<string> {
  const romanian = stringLeavesOf(documentWordingOf("ro"));

  return new Set(
    [...stringLeavesOf(documentWordingOf("en"))]
      .filter(([path, text]) => romanian.get(path) === text)
      .map(([, text]) => text),
  );
}

function stringsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value instanceof Map) return [...value.values()].flatMap(stringsIn);
  if (typeof value !== "object" || value === null) return [];

  return Object.values(value).flatMap(stringsIn);
}

/** Each run of the coach's words in the reference program, longest first, such as "◆ Full Body A". */
function coachRuns(): string[] {
  const runs = stringsIn(referenceDocumentReading("en"))
    .flatMap((text) => text.split(/\*\*|\n/))
    .filter((piece) => piece.includes(COACH_MARK))
    .map((piece) => piece.slice(piece.indexOf(COACH_MARK)).trim());

  return [...new Set(runs)].sort((one, other) => other.length - one.length);
}

/** What the document itself says around the coach's words, piece by piece. */
function fixedPiecesOf(words: string[], runs: string[]): string[] {
  return words.flatMap((text) =>
    runs
      .reduce((rest, run) => rest.replaceAll(run, COACH_MARK), text)
      .split(COACH_MARK)
      .map((piece) => piece.trim())
      .filter((piece) => piece !== ""),
  );
}

/** The document sets a text's lead-in apart from the rest, so only the spacing between them moves. */
function withoutSpaces(text: string): string {
  return text.replace(/\s+/g, "");
}

function staysTheSame(text: string, alike: Set<string>): boolean {
  return (
    MARKS.test(text) ||
    POSITION.test(text) ||
    KEY_TERMS.includes(text) ||
    alike.has(text)
  );
}

it("changes every fixed word between the English and the Romanian document", () => {
  // arrange
  const runs = coachRuns();
  const english = fixedPiecesOf(wordsOf(renderDocument("en")), runs);
  const romanian = fixedPiecesOf(wordsOf(renderDocument("ro")), runs);
  const alike = spelledTheSame();

  // act
  const unchanged = english.filter(
    (text, index) => text === romanian[index] && !staysTheSame(text, alike),
  );

  // assert
  expect(romanian).toHaveLength(english.length);
  expect(unchanged).toEqual([]);
});

it("marks the document as Romanian and an English one as English", () => {
  // arrange
  const romanian = renderDocument("ro");
  const english = renderDocument("en");

  // act
  const romanianDocument = romanian.querySelector("[data-program-document]");
  const englishDocument = english.querySelector("[data-program-document]");

  // assert
  expect(romanianDocument).toHaveAttribute("lang", "ro");
  expect(englishDocument).toHaveAttribute("lang", "en");
});

it("keeps the key terms in English", () => {
  // arrange
  const container = renderDocument("ro");

  // act
  const page = within(container);

  // assert
  expect(
    page.getAllByRole("columnheader", { name: "RIR" }).length,
  ).toBeGreaterThan(0);
  for (const term of ["Superset", "Tempo", "Deload"]) {
    expect(page.getAllByText(term, { exact: false }).length).toBeGreaterThan(0);
  }
  expect(page.getAllByText(/Drop set/).length).toBeGreaterThan(0);
  expect(page.getAllByText(/Rest-pause/).length).toBeGreaterThan(0);
});

it("still reads the coach's RIR row as the RIR row, with her own words beside it", () => {
  // arrange
  const container = renderDocument("ro");

  // act
  const page = within(container);

  // assert
  expect(page.getByText("◆ descriere", { exact: false })).toBeInTheDocument();
  expect(page.getAllByText("2–3").length).toBeGreaterThan(0);
});

it("prints the steps target and the weight the Romanian way", () => {
  // arrange
  const container = renderDocument("ro");

  // act
  const page = within(container);

  // assert
  expect(page.getAllByText("8.000").length).toBeGreaterThan(0);
  expect(page.getAllByText("42,5", { exact: false }).length).toBeGreaterThan(0);
});

it("prints what the coach wrote exactly as she wrote it", () => {
  // arrange
  const englishWords = textsOf(renderDocument("en"));
  const romanianWords = textsOf(renderDocument("ro"));

  // act
  const english = englishWords.filter((text) => text.startsWith(COACH_MARK));
  const romanian = romanianWords.filter((text) => text.startsWith(COACH_MARK));

  // assert
  expect(romanian).toEqual(english);
});

it("names its tables, lists and marks in Romanian for a screen reader", () => {
  // arrange
  const wording = documentWordingOf("ro");

  // act
  const page = within(renderDocument("ro"));

  // assert
  expect(
    page.getAllByRole("list", { name: wording.weeks.daysOfTheWeek }).length,
  ).toBeGreaterThan(0);
  expect(
    page.getAllByRole("list", { name: wording.glance.blocksLabel }),
  ).toHaveLength(1);
  expect(
    page.getAllByText(wording.sets.warmUpSetNumber(1)).length,
  ).toBeGreaterThan(0);
});

it("names each sets table and each cardio segment in Romanian around the coach's own names", () => {
  // arrange
  const wording = documentWordingOf("ro");
  const container = renderDocument("ro");

  // act
  const page = within(container);

  // assert
  expect(
    page.getAllByRole("table", {
      name: wording.strengthDay.tableLabel(`${COACH_MARK} Full Body A`),
    }).length,
  ).toBeGreaterThan(0);
  expect(
    page.getAllByRole("table", {
      name: wording.cardio.segmentCaption(1, `${COACH_MARK} Treadmill walk`),
    }).length,
  ).toBeGreaterThan(0);
});

it("prints a guide text still on the English standard in English", () => {
  // arrange
  const standard = templateText("noWeight", "en");
  const reference = referenceDocumentReading("ro");
  const reading = {
    ...reference,
    guideTexts: { ...reference.guideTexts, noWeight: standard },
  };

  // act
  const printed = renderReading(reading).textContent ?? "";

  // assert
  expect(withoutSpaces(printed)).toContain(withoutSpaces(standard));
});

it("marks a guide text still on the English standard as English, and a rewritten one stays Romanian", () => {
  // arrange
  const reference = referenceDocumentReading("ro");
  const englishProgression = templateText("progression", "en");
  const reading = {
    ...reference,
    guideTexts: { ...reference.guideTexts, progression: englishProgression },
  };
  const [englishBody] = parseTemplate(englishProgression).paragraphs;

  // act
  const page = within(renderReading(reading));

  // assert
  expect(page.getByText(englishBody.body).closest("[lang]")).toHaveAttribute(
    "lang",
    "en",
  );
  expect(
    page.getByText(`${COACH_MARK} Walk and stretch.`).closest("[lang]"),
  ).toHaveAttribute("lang", "ro");
});
