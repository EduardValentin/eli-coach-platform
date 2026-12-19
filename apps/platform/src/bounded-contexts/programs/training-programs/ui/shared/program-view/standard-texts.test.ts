import { describe, expect, it } from "vitest";

import {
  templateText,
  type TemplateKey,
} from "~/bounded-contexts/programs/training-programs/domain/program/program-templates";
import {
  PROGRAM_LANGUAGES,
  type ProgramLanguage,
} from "~/bounded-contexts/programs/training-programs/domain/program/vocabulary";

import { leadTerm, PROGRESSION_TITLE, withLeadIn } from "./lead-ins";
import { parseTemplate } from "./program-text";
import { rirTermRange } from "./reading-guide";

const TITLED: TemplateKey[] = [
  "block.foundation",
  "block.hypertrophy",
  "block.strength",
  "block.deload",
  "split.full-body",
  "split.upper-lower",
  "legend",
  "warmUp",
  "steps",
];
const LED: TemplateKey[] = [
  "coolDown",
  "progression",
  "calibration",
  "missedDay",
];
const BARE: TemplateKey[] = ["noWeight", "lowEnergy"];
const EVERY_KEY = [...TITLED, ...LED, ...BARE];

function inEveryLanguage(
  keys: readonly TemplateKey[],
): [ProgramLanguage, TemplateKey][] {
  return PROGRAM_LANGUAGES.flatMap((language) =>
    keys.map((key): [ProgramLanguage, TemplateKey] => [language, key]),
  );
}

describe("the standard texts keep the structure the program's pages read", () => {
  it.each(inEveryLanguage(TITLED))(
    "opens %s %s with a title line",
    (language, key) => {
      // act
      const parsed = parseTemplate(templateText(key, language));

      // assert
      expect(parsed.title).not.toBe("");
      expect(parsed.paragraphs.length).toBeGreaterThanOrEqual(1);
    },
  );

  it.each(inEveryLanguage(LED))(
    "opens %s %s with a bold lead-in and no title",
    (language, key) => {
      // act
      const parsed = parseTemplate(templateText(key, language));

      // assert
      expect(parsed.title).toBe("");
      expect(parsed.paragraphs[0].lead).toBeDefined();
    },
  );

  it.each(inEveryLanguage(BARE))(
    "writes %s %s with no bold",
    (language, key) => {
      // act
      const text = templateText(key, language);

      // assert
      expect(text).not.toContain("**");
      expect(parseTemplate(text).title).toBe("");
    },
  );

  it.each(PROGRAM_LANGUAGES)(
    "writes the no-weight text on one line (%s)",
    (language) => {
      // act
      const text = templateText("noWeight", language);

      // assert
      expect(text).not.toContain("\n");
    },
  );

  it.each(PROGRAM_LANGUAGES)(
    "opens the low-energy text with a clause the document lifts as its label (%s)",
    (language) => {
      // arrange
      const parsed = parseTemplate(templateText("lowEnergy", language));

      // act
      const [first] = withLeadIn(parsed.paragraphs);

      // assert
      expect(first.lead).toBeDefined();
    },
  );

  it.each(PROGRAM_LANGUAGES)(
    "gives the reading guide exactly one RIR row, and every row a term, a dash and a text (%s)",
    (language) => {
      // act
      const { paragraphs } = parseTemplate(templateText("legend", language));

      // assert
      for (const paragraph of paragraphs) {
        expect(paragraph.lead).toBeDefined();
        expect(paragraph.body.startsWith("— ")).toBe(true);
      }
      expect(
        paragraphs.filter(
          (paragraph) => rirTermRange(leadTerm(paragraph)) !== null,
        ),
      ).toHaveLength(1);
    },
  );

  it.each(inEveryLanguage(EVERY_KEY))(
    "keeps a colon out of the middle of every lead-in (%s %s)",
    (language, key) => {
      // act
      const leads = parseTemplate(
        templateText(key, language),
      ).paragraphs.flatMap((paragraph) =>
        paragraph.lead === undefined ? [] : [paragraph.lead],
      );

      // assert
      for (const lead of leads) {
        expect(lead.slice(0, -1)).not.toContain(":");
      }
    },
  );

  it.each(inEveryLanguage(EVERY_KEY))(
    "uses bold and nothing else (%s %s)",
    (language, key) => {
      // act
      const text = templateText(key, language);

      // assert
      expect(text.replaceAll("**", "")).not.toContain("*");
      for (const line of text.split("\n")) {
        expect(line).not.toMatch(/^(- |#|\d+\. )/);
      }
      expect(text).not.toContain("](");
    },
  );

  it("opens the English progression text with the detail's own heading", () => {
    // act
    const [first] = parseTemplate(templateText("progression", "en")).paragraphs;

    // assert
    expect(first.lead?.replace(/[\s:.,]+$/, "").toLowerCase()).toBe(
      PROGRESSION_TITLE.toLowerCase(),
    );
  });
});
