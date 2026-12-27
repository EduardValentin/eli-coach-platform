import { describe, expect, it } from "vitest";

import type { GuideTexts } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { examplePublishedPage } from "~test-support/published-program-page";
import { SAMPLE_GUIDE_TEXTS } from "~test-support/sample-program-texts";
import { standardGuideLines } from "~test-support/standard-texts";

import { programReadingOf } from "./program-reading";
import { programTextPlacement } from "./program-text-placement";

const BLOCK_TEXTS = {
  introText: "**Building your base**\nLearn to move well.",
  clientNote: "Take the stairs.",
  split: {
    shape: "full-body" as const,
    name: "",
    text: "Every session trains your whole body.",
  },
  missedDayNote: "**If you miss a session:** Just continue with the next one.",
};

function placedTexts(
  foundation = {},
  content = {},
  guideTexts: GuideTexts = SAMPLE_GUIDE_TEXTS,
) {
  const page = examplePublishedPage({ foundation });
  const reading = programReadingOf(
    {
      ...page,
      reading: {
        ...page.reading,
        guideTexts,
        content: { ...page.reading.content, ...content },
      },
    },
    "Europe/Bucharest",
  );

  return programTextPlacement(reading, reading.content.plan.blocks[0]);
}

describe("where the program's texts are placed", () => {
  it("keeps the block's texts in order: intro, coach's note, split, missed session, daily steps", () => {
    // act
    const texts = placedTexts(BLOCK_TEXTS);

    // assert
    expect(texts.blockAndSplit).toEqual([
      {
        heading: "Building your base",
        paragraphs: [{ body: "Learn to move well." }],
      },
      {
        heading: "A note from your coach",
        paragraphs: [{ body: "Take the stairs." }],
      },
      {
        heading: "Your split",
        paragraphs: [{ body: "Every session trains your whole body." }],
      },
      {
        heading: null,
        paragraphs: [
          {
            lead: "If you miss a session:",
            body: "Just continue with the next one.",
          },
        ],
      },
      {
        heading: "Daily steps",
        paragraphs: [
          {
            body: "Walking is one of the most underrated tools for health and fat loss. Spread your steps through the day: a short walk after meals counts.",
          },
        ],
      },
    ]);
  });

  it("leaves out a text that is not written, with its heading", () => {
    // act
    const texts = placedTexts({ ...BLOCK_TEXTS, clientNote: "  \n" });

    // assert
    expect(texts.blockAndSplit.map((part) => part.heading)).toEqual([
      "Building your base",
      "Your split",
      null,
      "Daily steps",
    ]);
  });

  it("reads the standard wording of how to read a session, with the no-weight note on the RIR row", () => {
    // act
    const texts = placedTexts();

    // assert
    expect(texts.legend).toEqual([
      {
        heading: "How to read your session",
        paragraphs: [
          {
            lead: "Reps 8–10",
            body: "— Pick a weight that lets you reach this range with good form.",
          },
          {
            lead: "RIR 2",
            body: "— Reps in reserve: stop each set when you could do about 2 more. RIR 0 means to failure, with good form. No weight listed? Pick one that lets you finish the set at the RIR shown.",
          },
          {
            lead: "Warm-up set",
            body: "Lighter, to build up to your working weight.",
          },
        ],
      },
    ]);
  });

  it("reads the standard low-energy session, warm-up and cool-down", () => {
    // act
    const texts = placedTexts();

    // assert
    expect(texts.lowEnergy).toEqual([
      {
        heading: null,
        paragraphs: [
          {
            body: "Low-energy session (20–30 min): mobility, an easy walk or light exercises. It still counts.",
          },
        ],
      },
    ]);
    expect(texts.warmUp).toEqual([
      {
        heading: "Warm-up",
        paragraphs: [
          {
            body: "3–5 min of light cardio until you feel warm, then the warm-up on your session page.",
          },
        ],
      },
    ]);
    expect(texts.coolDown).toEqual([
      {
        lead: "Cool-down (optional, 5 min):",
        body: "Easy walking and a few stretches for the muscles you trained. Hold each stretch 20–30 seconds and breathe slowly.",
      },
    ]);
  });

  it("reads the version's own guide texts, an empty one leaving its part out", () => {
    // act
    const texts = placedTexts(
      {},
      {},
      {
        legend: "**Reading it**\n**Sets** how many",
        noWeight: "",
        warmUp: "",
        lowEnergy: "Take a walk.",
        coolDown: "Stretch.",
        steps: "**Steps**\nAim for 8000.",
      },
    );

    // assert
    expect(texts.legend).toEqual([
      {
        heading: "Reading it",
        paragraphs: [
          { lead: "Sets", body: "how many" },
          {
            lead: "Warm-up set",
            body: "Lighter, to build up to your working weight.",
          },
        ],
      },
    ]);
    expect(texts.warmUp).toEqual([]);
    expect(texts.lowEnergy).toEqual([
      { heading: null, paragraphs: [{ body: "Take a walk." }] },
    ]);
    expect(texts.coolDown).toEqual([{ body: "Stretch." }]);
    expect(texts.blockAndSplit.at(-1)).toEqual({
      heading: "Steps",
      paragraphs: [{ body: "Aim for 8000." }],
    });
  });

  it("reads the standard wording for every guide text a version holds none of", () => {
    // act
    const texts = placedTexts({}, {}, {});

    // assert
    expect(texts.warmUp[0]?.heading).toBe(
      standardGuideLines("warmUp", "en")[0],
    );
    expect(texts.legend[0]?.heading).toBe(
      standardGuideLines("legend", "en")[0],
    );
    expect(texts.blockAndSplit.at(-1)?.heading).toBe(
      standardGuideLines("steps", "en")[0],
    );
  });

  it("places the focus, the personal note and lifestyle when they are written", () => {
    // act
    const texts = placedTexts(
      {},
      {
        header: {
          title: "",
          focus: "Get stronger on the big lifts.",
          personalNote: "",
        },
        nutritionNotes: "**Protein:** a palm at every meal.",
        lifestyleNotes: "**Sleep:** eight hours a night.",
      },
    );

    // assert
    expect(texts.plan).toEqual({
      focus: [{ body: "Get stronger on the big lifts." }],
      note: [],
    });
    expect(texts.lifestyle).toEqual([
      {
        heading: null,
        paragraphs: [{ lead: "Sleep:", body: "eight hours a night." }],
      },
    ]);
    expect(texts).not.toHaveProperty("nutrition");
  });

  it("places no lifestyle when only nutrition is written", () => {
    // act
    const texts = placedTexts(
      {},
      { nutritionNotes: "**Protein:** a palm at every meal." },
    );

    // assert
    expect(texts.lifestyle).toEqual([]);
  });
});
