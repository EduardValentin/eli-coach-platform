import { describe, expect, it } from "vitest";

import { CardioTiming } from "./cardio-timing";
import type {
  CardioSegment,
  CardioSession,
  RoundsSegment,
  SteadySegment,
} from "./program-content";

function steady(overrides: Partial<SteadySegment> = {}): SteadySegment {
  return {
    id: "s",
    kind: "steady",
    exerciseId: "rower",
    minutes: 10,
    intensity: "moderate",
    ...overrides,
  };
}

function rounds(overrides: Partial<RoundsSegment> = {}): RoundsSegment {
  return {
    id: "r",
    kind: "rounds",
    items: [{ id: "i", exerciseId: "burpee", workSeconds: 30 }],
    easySeconds: 0,
    restBetweenRoundsSeconds: 0,
    rounds: 1,
    intensity: "hard",
    ...overrides,
  };
}

function session(segments: CardioSegment[]): CardioSession {
  return { id: "c", originId: "c", name: "Cardio", segments };
}

describe("CardioTiming.sessionMinutes", () => {
  it("adds up the minutes of steady segments", () => {
    // arrange
    const cardio = session([
      steady({ minutes: 25, intensity: "easy" }),
      steady({ minutes: 5 }),
    ]);

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(30);
  });

  it("times a session with no segment at zero minutes", () => {
    // act
    const minutes = CardioTiming.sessionMinutes(session([]));

    // assert
    expect(minutes).toBe(0);
  });

  it("counts three seconds a rep, the easy time after every exercise and the rest between rounds", () => {
    // arrange
    const items = [
      { id: "i1", exerciseId: "burpee", reps: 10 },
      { id: "i2", exerciseId: "jacks", workSeconds: 40 },
    ];
    const cardio = session([
      rounds({
        items,
        easySeconds: 20,
        restBetweenRoundsSeconds: 60,
        rounds: 2,
      }),
    ]);

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(5);
  });

  it("counts the easy time after a single exercise in every round", () => {
    // arrange
    const segment = rounds({ easySeconds: 90, rounds: 8 });

    // act
    const [total, own] = [
      CardioTiming.sessionMinutes(session([segment])),
      CardioTiming.segmentMinutes(segment),
    ];

    // assert
    expect(total).toBe(16);
    expect(own).toBe(16);
  });

  it("times a warm-up, intervals and cool-down at 26 minutes", () => {
    // arrange
    const cardio = session([
      steady({ minutes: 5, intensity: "easy" }),
      rounds({ easySeconds: 90, rounds: 8 }),
      steady({ minutes: 5, intensity: "easy" }),
    ]);

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(26);
  });

  it("sums seconds before rounding", () => {
    // arrange
    const cardio = session([
      rounds({
        rounds: 1,
        items: [{ id: "i", exerciseId: "x", workSeconds: 40 }],
      }),
      rounds({
        rounds: 1,
        items: [{ id: "j", exerciseId: "x", workSeconds: 40 }],
      }),
    ]);

    // act
    const minutes = CardioTiming.sessionMinutes(cardio);

    // assert
    expect(minutes).toBe(1);
  });

  it("never counts a negative rest when there are no rounds", () => {
    // arrange
    const segment = rounds({ rounds: 0, restBetweenRoundsSeconds: 600 });

    // act
    const minutes = CardioTiming.segmentMinutes(segment);

    // assert
    expect(minutes).toBe(0);
  });
});

describe("CardioTiming.intensitiesOf", () => {
  it("lists the efforts a set of sessions uses, easy, moderate then hard, an interval's easy time included", () => {
    // arrange
    const intervals = rounds({
      items: [{ id: "i", exerciseId: "burpee", reps: 10 }],
      easySeconds: 30,
    });

    // act
    const intensities = CardioTiming.intensitiesOf([
      session([intervals]),
      session([steady()]),
    ]);

    // assert
    expect(intensities).toEqual(["easy", "moderate", "hard"]);
  });

  it("adds no Easy for rounds with a zero easy time or with no exercise", () => {
    // arrange
    const noEasy = rounds({ easySeconds: 0 });
    const noItem = rounds({ items: [], easySeconds: 30 });

    // act
    const intensities = CardioTiming.intensitiesOf([session([noEasy, noItem])]);

    // assert
    expect(intensities).toEqual(["hard"]);
  });

  it("lists each effort once", () => {
    // arrange
    const sessions = [session([steady(), steady()]), session([steady()])];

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
