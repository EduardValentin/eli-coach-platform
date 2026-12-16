import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { programDocumentLinks } from "./program-document-links";

const DOCUMENT_HOOKS = [
  "data-program-page",
  "data-program-sheet",
  "data-program-document",
  "data-print-hidden",
];

function readStylesheet(): string {
  const currentDirectory = dirname(fileURLToPath(import.meta.url));

  return readFileSync(
    resolve(currentDirectory, "program-document.css"),
    "utf8",
  );
}

function selectorsOf(css: string): string[] {
  return Array.from(css.matchAll(/([^{};]+)\{/g))
    .map(([, prelude]) => prelude.trim())
    .filter((prelude) => !prelude.startsWith("@"))
    .flatMap((prelude) => prelude.split(",").map((part) => part.trim()));
}

describe("the document's print stylesheet", () => {
  it("asks for A4 with the prototype's margins and prints nothing in the page margins", () => {
    // arrange
    const css = readStylesheet();

    // act
    const pageRules = css.match(/@page[^{]*\{[^}]*\}/g) ?? [];

    // assert
    expect(css).toMatch(/size:\s*A4/);
    expect(css).toMatch(/margin:\s*18mm 16mm/);
    expect(css).not.toMatch(/@top-left|@bottom-right|counter\(/);
    expect(pageRules).toHaveLength(2);
  });

  it("scopes every rule to the document page", () => {
    // arrange
    const css = readStylesheet();

    // act
    const selectors = selectorsOf(css);

    // assert
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      expect(
        DOCUMENT_HOOKS.some((hook) => selector.includes(hook)),
        selector,
      ).toBe(true);
    }
  });

  it("gives the document routes one stylesheet link, to the print rules", () => {
    // arrange
    const links = programDocumentLinks;

    // act
    const descriptors = links();

    // assert
    expect(descriptors).toEqual([
      {
        rel: "stylesheet",
        href: expect.any(String),
      },
    ]);
  });
});
