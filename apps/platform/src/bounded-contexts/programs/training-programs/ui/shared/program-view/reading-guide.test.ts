import { describe, expect, it } from "vitest";

import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";

import {
  guideRows,
  NO_WEIGHT_TERM,
  readingGuide,
  rirTermRange,
} from "./reading-guide";

const WARM_UP_SET_TERM = ENGLISH_DOCUMENT_WORDING.readingGuide.warmUpSetTerm;

const LEGEND = "**How to read this**\n**RIR 2:** Two reps left.";

describe("the reading guide", () => {
  it.each([
    ["RIR 2", { min: 2, max: 2 }],
    ["RIR 1–3", { min: 1, max: 3 }],
    ["RIR 0-1", { min: 0, max: 1 }],
    ["Warm-up set", null],
  ])("reads %s as an RIR range", (term, range) => {
    // arrange
    const legendTerm = term;

    // act
    const read = rirTermRange(legendTerm);

    // assert
    expect(read).toEqual(range);
  });

  it("closes the RIR row with the no-weight text, when the legend has one", () => {
    // arrange
    const guide = readingGuide({ legend: LEGEND, noWeight: "Pick a weight." });

    // act
    const rows = guideRows(guide);

    // assert
    expect(rows).toEqual([
      { lead: "RIR 2:", body: "Two reps left. Pick a weight." },
      { lead: WARM_UP_SET_TERM, body: expect.any(String) },
    ]);
  });

  it("gives the no-weight text its own row, when the legend has no RIR row", () => {
    // arrange
    const guide = readingGuide({
      legend: "**Legend**",
      noWeight: "Pick a weight.",
    });

    // act
    const rows = guideRows(guide);

    // assert
    expect(rows.map((row) => row.lead)).toEqual([
      NO_WEIGHT_TERM,
      WARM_UP_SET_TERM,
    ]);
  });
});
