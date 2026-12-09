import { describe, expect, it } from "vitest";

import {
  cardioSession,
  roundsSegment,
  steadySegment,
} from "~test-support/cardio-sessions";

import { CardioEffort } from "./cardio-effort";
import type { CardioIntensity } from "./program-content";

describe("CardioEffort hasHardRounds", () => {
  it.each([
    [
      "rounds at hard intensity",
      cardioSession({
        segments: [
          steadySegment({ intensity: "easy" }),
          roundsSegment({ intensity: "hard" }),
        ],
      }),
      true,
    ],
    [
      "rounds at moderate intensity",
      cardioSession({ segments: [roundsSegment({ intensity: "moderate" })] }),
      false,
    ],
    [
      "rounds at easy intensity",
      cardioSession({ segments: [roundsSegment({ intensity: "easy" })] }),
      false,
    ],
    [
      "steady work at hard intensity",
      cardioSession({ segments: [steadySegment({ intensity: "hard" })] }),
      false,
    ],
    ["no segments", cardioSession(), false],
  ])("reads %s as %s", (_, session, expected) => {
    // act
    const found = CardioEffort.hasHardRounds(session);

    // assert
    expect(found).toBe(expected);
  });
});

describe("CardioEffort isEasy", () => {
  it.each([
    [
      "steady work at easy intensity",
      cardioSession({ segments: [steadySegment({ intensity: "easy" })] }),
      true,
    ],
    ["no segments", cardioSession(), true],
    [
      "steady easy work beside steady moderate work",
      cardioSession({
        segments: [
          steadySegment({ intensity: "easy" }),
          steadySegment({ intensity: "moderate" }),
        ],
      }),
      false,
    ],
    [
      "rounds at easy intensity",
      cardioSession({ segments: [roundsSegment({ intensity: "easy" })] }),
      false,
    ],
  ])("reads %s as %s", (_, session, expected) => {
    // act
    const found = CardioEffort.isEasy(session);

    // assert
    expect(found).toBe(expected);
  });
});
