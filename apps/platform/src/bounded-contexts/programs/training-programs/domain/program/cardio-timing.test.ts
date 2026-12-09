import { describe, expect, it } from "vitest";

import {
  cardioSession,
  roundsSegment,
  steadySegment,
} from "~test-support/cardio-sessions";

import { CardioTiming } from "./cardio-timing";

describe("CardioTiming.sessionMinutes", () => {
  it("adds up the minutes of steady segments", () => {
    // arrange
    const cardio = cardioSession({
      segments: [
        steadySegment({ minutes: 25, intensity: "easy" }),
        steadySegment({ minutes: 5 }),
      ],
    });

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(30);
  });

  it("times a session with no segment at zero minutes", () => {
    // act
    const minutes = CardioTiming.sessionMinutes(
      cardioSession({ segments: [] }),
    );

    // assert
    expect(minutes).toBe(0);
  });

  it("counts three seconds a rep, the easy time after every exercise and the rest between rounds", () => {
    // arrange
    const items = [
      { id: "i1", exerciseId: "burpee", reps: 10 },
      { id: "i2", exerciseId: "jacks", workSeconds: 40 },
    ];
    const cardio = cardioSession({
      segments: [
        roundsSegment({
          items,
          easySeconds: 20,
          restBetweenRoundsSeconds: 60,
          rounds: 2,
        }),
      ],
    });

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(5);
  });

  it("counts the easy time after a single exercise in every round", () => {
    // arrange
    const segment = roundsSegment({ easySeconds: 90, rounds: 8 });

    // act
    const [total, own] = [
      CardioTiming.sessionMinutes(cardioSession({ segments: [segment] })),
      CardioTiming.segmentMinutes(segment),
    ];

    // assert
    expect(total).toBe(16);
    expect(own).toBe(16);
  });

  it("times a warm-up, intervals and cool-down at 26 minutes", () => {
    // arrange
    const cardio = cardioSession({
      segments: [
        steadySegment({ minutes: 5, intensity: "easy" }),
        roundsSegment({ easySeconds: 90, rounds: 8 }),
        steadySegment({ minutes: 5, intensity: "easy" }),
      ],
    });

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(26);
  });

  it("sums seconds before rounding", () => {
    // arrange
    const cardio = cardioSession({
      segments: [
        roundsSegment({
          rounds: 1,
          items: [{ id: "i", exerciseId: "x", workSeconds: 40 }],
        }),
        roundsSegment({
          rounds: 1,
          items: [{ id: "j", exerciseId: "x", workSeconds: 40 }],
        }),
      ],
    });

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(1);
  });

  it("never counts a negative rest when there are no rounds", () => {
    // arrange
    const segment = roundsSegment({ rounds: 0, restBetweenRoundsSeconds: 600 });

    // act
    const minutes = CardioTiming.segmentMinutes(segment);

    // assert
    expect(minutes).toBe(0);
  });
});

describe("CardioTiming.intensitiesOf", () => {
  it("lists the efforts a set of sessions uses, easy, moderate then hard, an interval's easy time included", () => {
    // arrange
    const intervals = roundsSegment({
      items: [{ id: "i", exerciseId: "burpee", reps: 10 }],
      easySeconds: 30,
    });

    // act
    const intensities = CardioTiming.intensitiesOf([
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
    const intensities = CardioTiming.intensitiesOf([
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
    const intensities = CardioTiming.intensitiesOf(sessions);

    // assert
    expect(intensities).toEqual(["moderate"]);
  });

  it("lists none for no session", () => {
    // act
    const intensities = CardioTiming.intensitiesOf([]);

    // assert
    expect(intensities).toEqual([]);
  });
});
