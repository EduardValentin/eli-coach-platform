import { describe, expect, it } from "vitest";

import {
  fillTemplate,
  templateText,
  type TemplateKey,
} from "./program-templates";
import { PROGRAM_LANGUAGES, type ProgramLanguage } from "./vocabulary";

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
const KEYS = Object.keys(EVERY_TEMPLATE_KEY) as TemplateKey[];
const EVERY_TEXT: [ProgramLanguage, TemplateKey][] = PROGRAM_LANGUAGES.flatMap(
  (language) =>
    KEYS.map((key): [ProgramLanguage, TemplateKey] => [language, key]),
);

describe("templateText", () => {
  it.each(EVERY_TEXT)("holds a written %s text for %s", (language, key) => {
    // act
    const text = templateText(key, language);

    // assert
    expect(text.trim()).not.toBe("");
  });

  it.each(KEYS)("words %s differently in Romanian and in English", (key) => {
    // act
    const romanian = templateText(key, "ro");
    const english = templateText(key, "en");

    // assert
    expect(romanian).not.toBe(english);
  });

  it.each(PROGRAM_LANGUAGES)(
    "holds the weekly-sessions placeholder once, in the Full Body split text only (%s)",
    (language) => {
      // act
      const bracketed = KEYS.filter((key) =>
        /[[\]]/.test(templateText(key, language)),
      );
      const parts = templateText("split.full-body", language).split("[2–3]");

      // assert
      expect(bracketed).toEqual(["split.full-body"]);
      expect(parts).toHaveLength(2);
      expect(parts.join("")).not.toMatch(/[[\]]/);
    },
  );

  it.each(PROGRAM_LANGUAGES)(
    "names the block's training days and leaves no bracket (%s)",
    (language) => {
      // arrange
      const template = templateText("split.full-body", language);

      // act
      const filled = [2, 3, 5].map((days) => ({
        days,
        text: fillTemplate(template, { days }),
      }));

      // assert
      for (const { days, text } of filled) {
        expect(text).toContain(String(days));
        expect(text).not.toMatch(/[[\]]/);
      }
    },
  );

  it("keeps the bold first line of a block text", () => {
    // arrange
    const key = "block.foundation";

    // act
    const text = templateText(key, "en");

    // assert
    expect(text).toMatch(/^\*\*[^*\n]+\*\*\n/);
  });
});

describe("fillTemplate", () => {
  it("replaces the frequency placeholder with a number", () => {
    // arrange
    const template = "Full Body, [2–3]x per week";
    const values = { days: 3 };

    // act
    const text = fillTemplate(template, values);

    // assert
    expect(text).toBe("Full Body, 3x per week");
  });

  it("keeps a placeholder with no value", () => {
    // arrange
    const template = "Full Body, [2–3]x per week";
    const values = {};

    // act
    const text = fillTemplate(template, values);

    // assert
    expect(text).toBe("Full Body, [2–3]x per week");
  });
});
