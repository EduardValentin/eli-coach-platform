import { describe, expect, it } from "vitest";

import {
  fillTemplate,
  templateText,
  type TemplateKey,
} from "./program-templates";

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
    expect(text).toMatch(/^\*\*Building muscle/);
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
    expect(text).toMatch(/^\*\*Building your base/);
  });
});

const GUIDE_TEXTS: [TemplateKey, string][] = [
  [
    "legend",
    `**How to read your session**
**Reps 8–10** — Pick a weight that lets you reach this range with good form.
**RIR 2** — Reps in reserve: stop each set when you could do about 2 more. RIR 0 means to failure, with good form.`,
  ],
  [
    "noWeight",
    "No weight listed? Pick one that lets you finish the set at the RIR shown.",
  ],
  [
    "warmUp",
    `**Warm-up**
3–5 min of light cardio until you feel warm, then the warm-up on your session page.`,
  ],
  [
    "coolDown",
    "**Cool-down (optional, 5 min):** Easy walking and a few stretches for the muscles you trained. Hold each stretch 20–30 seconds and breathe slowly.",
  ],
  [
    "progression",
    "**How to progress:** Each week has its own targets: follow the reps, RIR and weight for the week you're in. If a weight feels too easy or too heavy for the RIR shown, adjust it and write down what you used, so I can set your next weeks from it.",
  ],
  [
    "lowEnergy",
    "Low-energy session (20–30 min): mobility, an easy walk or light exercises. It still counts.",
  ],
  [
    "calibration",
    "**Week 1 — finding your weights.** This week is about getting to know the exercises and finding the right weight for each one. Stop every set when you feel you could do about 2-3 more reps. From week 2, we'll push a bit harder.",
  ],
  [
    "steps",
    `**Daily steps**
Walking is one of the most underrated tools for health and fat loss. Spread your steps through the day: a short walk after meals counts.`,
  ],
];

describe("the standard guide texts", () => {
  it.each(GUIDE_TEXTS)(
    "words %s in the standard guide wording",
    (key, wording) => {
      // arrange
      const language = "en";

      // act
      const text = templateText(key, language);

      // assert
      expect(text).toBe(wording);
    },
  );

  it.each(GUIDE_TEXTS)(
    "reads %s in the same English wording for a Romanian program",
    (key, wording) => {
      // arrange
      const language = "ro";

      // act
      const text = templateText(key, language);

      // assert
      expect(text).toBe(wording);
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
