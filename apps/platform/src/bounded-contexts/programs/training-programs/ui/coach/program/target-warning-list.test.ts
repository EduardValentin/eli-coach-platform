import { describe, expect, it } from "vitest";

import type { CyclePhase } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { targetWarningText } from "./target-warning-list";

describe("targetWarningText", () => {
  it.each<[CyclePhase[], string]>([
    [["luteal"], "Calories in the luteal phase are below the resting rate."],
    [
      ["menstrual", "luteal"],
      "Calories in the menstrual and luteal phases are below the resting rate.",
    ],
    [
      ["menstrual", "follicular", "luteal"],
      "Calories in the menstrual, follicular and luteal phases are below the resting rate.",
    ],
  ])("names the phases below the resting rate: %j", (phases, expected) => {
    // act
    const text = targetWarningText(
      { code: "phases-below-resting-rate", phases },
      "Mara",
    );

    // assert
    expect(text).toBe(expected);
  });
});
