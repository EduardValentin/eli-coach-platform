import { ListItemNode, ListNode } from "@lexical/list";
import { HeadingNode } from "@lexical/rich-text";
import { $getRoot, createEditor, type LexicalEditor } from "lexical";
import { describe, expect, it } from "vitest";

import {
  ProgramSuggestions,
  type BlockSetup,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  templateText,
  type TemplateKey,
} from "~/bounded-contexts/programs/training-programs/domain/program/program-templates";
import {
  PROGRAM_LANGUAGES,
  type ProgramLanguage,
} from "~/bounded-contexts/programs/training-programs/domain/program/vocabulary";

import { PROGRAM_TEXT_FORMAT } from "./program-text-format";

const EVERY_TEMPLATE_KEY: Record<TemplateKey, true> = {
  legend: true,
  noWeight: true,
  warmUp: true,
  coolDown: true,
  progression: true,
  lowEnergy: true,
  calibration: true,
  steps: true,
  missedDay: true,
  "block.foundation": true,
  "block.hypertrophy": true,
  "block.strength": true,
  "block.deload": true,
  "split.full-body": true,
  "split.upper-lower": true,
};
const TEMPLATE_KEYS = Object.keys(EVERY_TEMPLATE_KEY) as TemplateKey[];
const EVERY_STANDARD_TEXT: [ProgramLanguage, TemplateKey][] =
  PROGRAM_LANGUAGES.flatMap((language) =>
    TEMPLATE_KEYS.map((key): [ProgramLanguage, TemplateKey] => [language, key]),
  );

const SETUP: BlockSetup = {
  splitShape: "full-body",
  trainingDays: 3,
  sessionMinutes: 60,
  dailySteps: 6000,
  language: "en",
};

function editorWith(text: string): LexicalEditor {
  const editor = createEditor({
    nodes: [HeadingNode, ListNode, ListItemNode],
    onError: (error) => {
      throw error;
    },
  });
  editor.update(() => PROGRAM_TEXT_FORMAT.read(text), { discrete: true });

  return editor;
}

function written(editor: LexicalEditor): string {
  return editor.getEditorState().read(PROGRAM_TEXT_FORMAT.write);
}

function roundTrip(text: string): string {
  return written(editorWith(text));
}

function lineKinds(editor: LexicalEditor): string[] {
  return editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((child) => child.getType()),
  );
}

function beginnerBlockTexts(): string[] {
  let next = 0;
  const suggestions = new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  });
  const content = suggestions.initialContent({
    ...SETUP,
    level: "beginner",
  });

  return content.plan.blocks.flatMap((block) => [
    block.introText,
    block.clientNote,
    block.split.text,
    block.missedDayNote,
  ]);
}

describe("PROGRAM_TEXT_FORMAT", () => {
  it.each(EVERY_STANDARD_TEXT)(
    "opens and saves the %s %s standard text unchanged",
    (language, key) => {
      // arrange
      const text = templateText(key, language);

      // act
      const saved = roundTrip(text);

      // assert
      expect(saved).toBe(text);
    },
  );

  it("opens and saves every block text a new beginner plan holds unchanged", () => {
    // arrange
    const texts = beginnerBlockTexts();

    // act
    const saved = texts.map(roundTrip);

    // assert
    expect(saved).toEqual(texts);
  });

  it("reads the bold first line as the heading and later bold lines as bold paragraphs", () => {
    // arrange
    const text = "**Your split**\n**Tip:** rest a day\n**Only bold**";

    // act
    const editor = editorWith(text);

    // assert
    expect(lineKinds(editor)).toEqual(["heading", "paragraph", "paragraph"]);
    expect(written(editor)).toBe(text);
  });

  it("keeps dash lists, italics and characters the renderer prints literally", () => {
    // arrange
    const text =
      "Before you start:\n— a *light* warm-up\n— ~30 min_easy\nThen `go`";

    // act
    const editor = editorWith(text);

    // assert
    expect(written(editor)).toBe(text);
    expect(lineKinds(editor)).toEqual(["paragraph", "list", "paragraph"]);
  });

  it.each([
    ["a plain line", "Own the squat pattern"],
    [
      "paragraphs with bold, italic and list lines",
      "Start **light** and *slow*.\n— one\n— two\nThen rest.",
    ],
    ["a title with text under it", "**Nutrition**\nProtein at every meal."],
    ["a title line alone", "**Nutrition**"],
    ["a row led by a bold term", "**Lead** text"],
  ])("reads and writes %s unchanged", (_kind, text) => {
    // arrange, act
    const saved = roundTrip(text);

    // assert
    expect(saved).toBe(text);
  });

  it("lines she numbers are kept as typed", () => {
    // arrange
    const text = "1. Warm up\n2. Lift";

    // act
    const editor = editorWith(text);

    // assert
    expect(written(editor)).toBe(text);
    expect(lineKinds(editor)).toEqual(["paragraph", "paragraph"]);
  });

  it.each([
    ["a list line", "— one", "list"],
    ["a title", "**Title**", "heading"],
  ])(
    "an emptied field writes nothing: %s with its text deleted",
    (_kind, text, kept) => {
      // arrange
      const editor = editorWith(text);

      // act
      editor.update(
        () =>
          $getRoot()
            .getAllTextNodes()
            .forEach((node) => node.remove()),
        { discrete: true },
      );

      // assert
      expect(lineKinds(editor)).toEqual([kept]);
      expect(written(editor)).toBe("");
    },
  );

  it.each([
    "snake_case and a_b_c",
    "`code`",
    "# not a title",
    "> quote",
    "[x](y)",
    "<b>bold</b>",
    "back\\slash",
    "5 * 3",
  ])("marks typed as characters stay characters: %s", (text) => {
    // arrange
    const editor = editorWith(text);

    // act
    const saved = written(editor);

    // assert
    expect(saved).toBe(text);
    expect(lineKinds(editor)).toEqual(["paragraph"]);
  });
});
