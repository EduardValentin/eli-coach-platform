import { describe, expect, it } from "vitest";

import { ledBy, leadTerm, termRowOf, withLeadIn } from "./lead-ins";

describe("a bold lead-in", () => {
  it("reads as a term without its closing colon or comma", () => {
    // arrange
    const led = { lead: "RIR 2:", body: "Two reps left." };
    const plain = { body: "No lead." };

    // act
    const terms = [leadTerm(led), leadTerm(plain)];

    // assert
    expect(terms).toEqual(["RIR 2", ""]);
  });

  it("lifts a short opening clause of a paragraph, and leaves a paragraph that has a lead", () => {
    // arrange
    const plain = [{ body: "Missed a day? Carry on with the next one." }];
    const led = [{ lead: "Note:", body: "Missed a day? Carry on." }];

    // act
    const lifted = withLeadIn(plain);
    const kept = withLeadIn(led);

    // assert
    expect(lifted).toEqual([
      { lead: "Missed a day?", body: "Carry on with the next one." },
    ]);
    expect(kept).toEqual(led);
  });

  it("leads the first paragraph with a sentence, or opens a lead of its own over a paragraph that has one", () => {
    // arrange
    const plain = [{ body: "Take the stairs." }];
    const led = [{ lead: "Note:", body: "Rest." }];

    // act
    const merged = ledBy("How to progress", plain);
    const opened = ledBy("How to progress.", led);

    // assert
    expect(merged).toEqual([
      { lead: "How to progress.", body: "Take the stairs." },
    ]);
    expect(opened).toEqual([{ lead: "How to progress.", body: "" }, ...led]);
  });

  it("splits a lead with a phrase into a term over a body led by the phrase", () => {
    // arrange
    const withPhrase = ["Warm-up: five minutes", "easy cardio."] as const;
    const withoutPhrase = ["Cool-down.", "stretch."] as const;

    // act
    const split = termRowOf(...withPhrase);
    const plain = termRowOf(...withoutPhrase);

    // assert
    expect(split).toEqual({
      term: "Warm-up",
      paragraphs: [{ body: "**five minutes.** easy cardio." }],
    });
    expect(plain).toEqual({
      term: "Cool-down",
      paragraphs: [{ body: "Stretch." }],
    });
  });
});
