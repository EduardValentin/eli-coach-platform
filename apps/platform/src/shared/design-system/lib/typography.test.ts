import { describe, expect, it } from "vitest";

import * as typography from "./typography";
import { SCREEN_CARD_TITLE_CLASS } from "./typography";

describe("typography classes", () => {
  it("sets a screen card title in the regular heading face", () => {
    // arrange
    // act
    const classes = SCREEN_CARD_TITLE_CLASS.split(" ");

    // assert
    expect(classes).toEqual([
      "font-heading",
      "text-lg",
      "font-normal",
      "text-text-primary",
    ]);
  });

  it.each([
    ["DOCUMENT_NOTE_CLASS", ["text-document-note", "text-text-secondary"]],
    [
      "DOCUMENT_EYEBROW_CLASS",
      [
        "text-document-note",
        "font-semibold",
        "uppercase",
        "tracking-label",
        "text-text-secondary",
      ],
    ],
    [
      "DOCUMENT_TITLE_CLASS",
      [
        "font-heading",
        "text-document-title",
        "font-semibold",
        "lining-nums",
        "text-text-primary",
      ],
    ],
    [
      "DOCUMENT_CHAPTER_TITLE_CLASS",
      [
        "font-heading",
        "text-document-chapter",
        "font-semibold",
        "lining-nums",
        "text-text-primary",
      ],
    ],
    [
      "DOCUMENT_SECTION_TITLE_CLASS",
      [
        "font-heading",
        "text-document-section",
        "font-semibold",
        "lining-nums",
        "text-balance",
        "text-text-primary",
      ],
    ],
    [
      "DOCUMENT_CARD_TITLE_CLASS",
      [
        "font-heading",
        "text-document-card",
        "font-semibold",
        "lining-nums",
        "text-text-primary",
      ],
    ],
    [
      "DOCUMENT_PROSE_CLASS",
      [
        "max-w-prose-measure",
        "space-y-document-paragraph",
        "text-document-body",
        "leading-document-prose",
      ],
    ],
    [
      "DOCUMENT_VALUE_CLASS",
      ["font-semibold", "tabular-nums", "text-text-primary"],
    ],
    [
      "DOCUMENT_HEAD_CLASS",
      ["text-document-note", "font-semibold", "text-text-primary"],
    ],
    [
      "DOCUMENT_TERM_CLASS",
      ["text-document-body", "font-semibold", "text-text-primary"],
    ],
    ["DOCUMENT_META_CLASS", ["text-document-table", "text-text-secondary"]],
    [
      "DOCUMENT_FIGURE_CLASS",
      [
        "text-document-figure",
        "font-semibold",
        "tabular-nums",
        "lining-nums",
        "text-text-primary",
      ],
    ],
    [
      "DOCUMENT_MARK_CLASS",
      ["h-[1.9em]", "min-w-[1.9em]", "text-document-note"],
    ],
    ["DOCUMENT_RULE_CLASS", ["border-b-2", "pb-document-tight"]],
  ] as const)("sets %s in the document's scale", (name, expected) => {
    // arrange
    // act
    const classes = typography[name].split(" ");

    // assert
    expect(classes).toEqual(expected);
  });
});
