// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
import type { ProgramLanguage } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  COACH_MARK,
  referenceDocumentReading,
} from "~test-support/reference-program";
import { stringLeavesOf } from "~test-support/wording-leaves";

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

function renderDocument(language: ProgramLanguage): HTMLElement {
  const { container } = render(
    <ProgramDocument
      exerciseHrefOf={() => null}
      reading={referenceDocumentReading(language)}
    />,
  );

  return container;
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

function staysTheSame(text: string, alike: Set<string>): boolean {
  return (
    text.includes(COACH_MARK) ||
    MARKS.test(text) ||
    POSITION.test(text) ||
    KEY_TERMS.includes(text) ||
    alike.has(text)
  );
}

it("changes every fixed word between the English and the Romanian document", () => {
  // arrange
  const english = wordsOf(renderDocument("en"));
  const romanian = wordsOf(renderDocument("ro"));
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
