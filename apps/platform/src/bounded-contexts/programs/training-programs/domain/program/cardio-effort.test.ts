import { describe, expect, it } from "vitest";

import {
  cardioSession,
  roundsSegment,
  steadySegment,
} from "~test-support/cardio-sessions";

import { CardioEffort } from "./cardio-effort";
import type { CardioSession } from "./program-content";

describe("CardioEffort hasHardRounds", () => {
  it.each([
    [
      "rounds at hard intensity",
      [
        steadySegment({ intensity: "easy" }),
        roundsSegment({ intensity: "hard" }),
      ],
      true,
    ],
    [
      "rounds at moderate intensity",
      [roundsSegment({ intensity: "moderate" })],
      false,
    ],
    ["rounds at easy intensity", [roundsSegment({ intensity: "easy" })], false],
    [
      "steady work at hard intensity",
      [steadySegment({ intensity: "hard" })],
      false,
    ],
    ["no segments", [], false],
  ])("reads %s as %s", (_, segments, expected) => {
    // arrange
    const cardio = cardioSession({ segments });

    // act
    const found = CardioEffort.hasHardRounds(cardio);

    // assert
    expect(found).toBe(expected);
  });
});

describe("CardioEffort isEasy", () => {
  it.each([
    [
      "steady work at easy intensity",
      [steadySegment({ intensity: "easy" })],
      true,
    ],
    ["no segments", [], true],
    [
      "steady easy work beside steady moderate work",
      [
        steadySegment({ intensity: "easy" }),
        steadySegment({ intensity: "moderate" }),
      ],
      false,
    ],
    ["rounds at easy intensity", [roundsSegment({ intensity: "easy" })], false],
  ])("reads %s as %s", (_, segments, expected) => {
    // arrange
    const cardio = cardioSession({ segments });

    // act
    const found = CardioEffort.isEasy(cardio);

    // assert
    expect(found).toBe(expected);
  });
});

describe("CardioEffort intensitiesOf", () => {
  it("lists the efforts a set of sessions uses, easy, moderate then hard, an interval's easy time included", () => {
    // arrange
    const intervals = roundsSegment({
      items: [{ id: "i", exerciseId: "burpee", reps: 10 }],
      easySeconds: 30,
    });

    // act
    const intensities = CardioEffort.intensitiesOf([
      cardioSession({ segments: [intervals] }),
      cardioSession({ segments: [steadySegment()] }),
    ]);

    // assert
    expect(intensities).toEqual(["easy", "moderate", "hard"]);
  });

  it("adds no Easy for rounds with a zero easy time or with no exercise", () => {
    // arrange
    const noEasy = roundsSegment({ easySeconds: 0 });
    const noItem = roundsSegment({ items: [], easySeconds: 30 });

    // act
    const intensities = CardioEffort.intensitiesOf([
      cardioSession({ segments: [noEasy, noItem] }),
    ]);

    // assert
    expect(intensities).toEqual(["hard"]);
  });

  it("lists each effort once", () => {
    // arrange
    const sessions = [
      cardioSession({ segments: [steadySegment(), steadySegment()] }),
      cardioSession({ segments: [steadySegment()] }),
    ];

    // act
    const intensities = CardioEffort.intensitiesOf(sessions);

    // assert
    expect(intensities).toEqual(["moderate"]);
  });

  it("lists none for no session", () => {
    // arrange
    const sessions: CardioSession[] = [];

    // act
    const intensities = CardioEffort.intensitiesOf(sessions);

    // assert
    expect(intensities).toEqual([]);
  });
});
