import { describe, expect, it } from "vitest";

import {
  fillTemplate,
  templateText,
  type TemplateKey,
} from "./program-templates";
import { GUIDE_TEXT_KEYS } from "./program-texts";

const KEYS: TemplateKey[] = [
  "missedDay",
  "block.foundation",
  "block.hypertrophy",
  "block.strength",
  "block.deload",
  "split.full-body",
  "split.upper-lower",
];

describe("templateText", () => {
  it("returns the English text", () => {
    // arrange
    const key = "block.hypertrophy";

    // act
    const text = templateText(key, "en");

    // assert
    expect(text).toMatch(/^\*\*[^*\n]+\*\*\n/);
  });

  it("falls back to English for Romanian", () => {
    // arrange
    const key = "missedDay";

    // act
    const text = templateText(key, "ro");

    // assert
    expect(text).toBe(templateText("missedDay", "en"));
  });

  it.each(KEYS)("has a non-empty English text for %s", (key) => {
    // arrange
    const language = "en";

    // act
    const text = templateText(key, language);

    // assert
    expect(text.length).toBeGreaterThan(0);
  });

  it("keeps the bold first line of a block text", () => {
    // arrange
    const key = "block.foundation";

    // act
    const text = templateText(key, "en");

    // assert
    expect(text).toMatch(/^\*\*[^*\n]+\*\*\n/);
  });
});

describe("the standard guide texts", () => {
  it.each(GUIDE_TEXT_KEYS)(
    "reads %s in the same English wording for a Romanian program",
    (key) => {
      // arrange
      const language = "ro";

      // act
      const text = templateText(key, language);

      // assert
      expect(text).toBe(templateText(key, "en"));
    },
  );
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
