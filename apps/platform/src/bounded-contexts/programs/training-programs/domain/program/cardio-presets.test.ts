import { describe, expect, it } from "vitest";

import { CardioPresets } from "./cardio-presets";
import type { LibraryExercise } from "./library-exercise";

function cardio(
  id: string,
  name: string,
  overrides: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name,
    type: "cardio",
    unit: "time",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: "",
    videoPath: null,
    archived: false,
    ...overrides,
  };
}

const ROWER = cardio("rower", "Rowing machine");
const TREADMILL = cardio("treadmill", "Treadmill walk");
const BIKE = cardio("bike", "Stationary bike");

function presetsOver(libraryExercises: LibraryExercise[]): CardioPresets {
  let next = 0;

  return new CardioPresets({
    libraryExercises,
    newId: () => `id-${(next += 1)}`,
  });
}

describe("CardioPresets", () => {
  it("builds easy cardio as thirty easy minutes on the first walk, bike or elliptical cardio exercise", () => {
    // arrange
    const presets = presetsOver([ROWER, TREADMILL]);

    // act
    const [easy] = presets.defaultsFor("deload");

    // assert
    expect(easy.name).toBe("Easy cardio");
    expect(easy.originId).toBe(easy.id);
    expect(easy.segments).toEqual([
      {
        id: expect.any(String),
        kind: "steady",
        exerciseId: "treadmill",
        minutes: 30,
        intensity: "easy",
      },
    ]);
  });

  it("falls back to the first cardio exercise when none matches", () => {
    // arrange
    const presets = presetsOver([ROWER]);

    // act
    const [easy] = presets.defaultsFor("deload");

    // assert
    expect(easy.segments[0]).toMatchObject({ exerciseId: "rower" });
  });

  it("picks only an active cardio exercise of her library", () => {
    // arrange
    const presets = presetsOver([
      cardio("walking-lunge", "Walking lunge", { type: "resistance" }),
      cardio("old-bike", "Old bike", { archived: true }),
      ROWER,
    ]);

    // act
    const [easy] = presets.defaultsFor("deload");

    // assert
    expect(easy.segments[0]).toMatchObject({ exerciseId: "rower" });
  });

  it("leaves the exercise unchosen when the coach has no cardio exercise", () => {
    // arrange
    const presets = presetsOver([]);

    // act
    const [easy] = presets.defaultsFor("deload");

    // assert
    expect(easy.segments[0]).toMatchObject({
      kind: "steady",
      exerciseId: "",
      minutes: 30,
    });
  });

  it("gives a deload one easy cardio session", () => {
    // arrange
    const presets = presetsOver([BIKE]);

    // act
    const sessions = presets.defaultsFor("deload");

    // assert
    expect(sessions.map((session) => session.name)).toEqual(["Easy cardio"]);
    expect(sessions[0].segments[0]).toMatchObject({
      kind: "steady",
      exerciseId: "bike",
    });
  });

  it("gives a foundation two easy cardio sessions", () => {
    // arrange
    const presets = presetsOver([BIKE]);

    // act
    const names = presets
      .defaultsFor("foundation")
      .map((session) => session.name);

    // assert
    expect(names).toEqual(["Easy cardio", "Easy cardio"]);
  });

  it.each(["hypertrophy", "strength"] as const)(
    "gives %s two easy and one twenty-five minute moderate session",
    (type) => {
      // arrange
      const presets = presetsOver([BIKE]);

      // act
      const sessions = presets.defaultsFor(type);

      // assert
      expect(
        sessions.map((session) => [
          session.name,
          session.segments.flatMap((segment) =>
            segment.kind === "steady"
              ? [
                  {
                    exerciseId: segment.exerciseId,
                    minutes: segment.minutes,
                    intensity: segment.intensity,
                  },
                ]
              : [],
          ),
        ]),
      ).toEqual([
        [
          "Easy cardio",
          [{ exerciseId: "bike", minutes: 30, intensity: "easy" }],
        ],
        [
          "Easy cardio",
          [{ exerciseId: "bike", minutes: 30, intensity: "easy" }],
        ],
        [
          "Moderate cardio",
          [{ exerciseId: "bike", minutes: 25, intensity: "moderate" }],
        ],
      ]);
    },
  );

  it("gives fresh ids each call", () => {
    // arrange
    const presets = presetsOver([BIKE]);

    // act
    const [first] = presets.defaultsFor("foundation");
    const [second] = presets.defaultsFor("foundation");

    // assert
    expect(first.id).not.toBe(second.id);
    expect(first.segments[0].id).not.toBe(second.segments[0].id);
  });

  describe("sessionFor", () => {
    it("builds intervals as a warm-up, eight hard rounds of thirty seconds and a cool-down", () => {
      // arrange
      const presets = presetsOver([
        ROWER,
        cardio("burpee", "Burpee", {
          type: "resistance",
          tags: ["Conditioning"],
        }),
      ]);

      // act
      const session = presets.sessionFor("intervals");

      // assert
      expect(session.name).toBe("Intervals");
      expect(session.segments).toEqual([
        {
          id: expect.any(String),
          kind: "steady",
          exerciseId: "rower",
          minutes: 5,
          intensity: "easy",
        },
        {
          id: expect.any(String),
          kind: "rounds",
          items: [
            { id: expect.any(String), exerciseId: "rower", workSeconds: 30 },
          ],
          easySeconds: 90,
          restBetweenRoundsSeconds: 0,
          rounds: 8,
          intensity: "hard",
        },
        {
          id: expect.any(String),
          kind: "steady",
          exerciseId: "rower",
          minutes: 5,
          intensity: "easy",
        },
      ]);
    });

    it("gives intervals no item when she has no cardio or Conditioning exercise", () => {
      // arrange
      const presets = presetsOver([
        cardio("squat", "Squat", { type: "resistance" }),
      ]);

      // act
      const session = presets.sessionFor("intervals");

      // assert
      expect(session.segments[1]).toMatchObject({ kind: "rounds", items: [] });
    });

    it("builds the finisher on her first three Conditioning exercises", () => {
      // arrange
      const tagged = (id: string) =>
        cardio(id, id, { type: "resistance", tags: ["Conditioning"] });
      const presets = presetsOver([
        tagged("a"),
        tagged("b"),
        tagged("c"),
        tagged("d"),
      ]);

      // act
      const session = presets.sessionFor("finisher");

      // assert
      expect(session.name).toBe("Finisher");
      expect(session.segments).toEqual([
        {
          id: expect.any(String),
          kind: "rounds",
          items: [
            { id: expect.any(String), exerciseId: "a", workSeconds: 30 },
            { id: expect.any(String), exerciseId: "b", workSeconds: 30 },
            { id: expect.any(String), exerciseId: "c", workSeconds: 30 },
          ],
          easySeconds: 0,
          restBetweenRoundsSeconds: 60,
          rounds: 3,
          intensity: "hard",
        },
      ]);
    });

    it("gives the finisher the Conditioning exercises she has, and none when she has none", () => {
      // arrange
      const one = cardio("a", "A", {
        type: "resistance",
        tags: ["Conditioning"],
      });
      const none = presetsOver([]);

      // act
      const single = presetsOver([one]).sessionFor("finisher");
      const empty = none.sessionFor("finisher");

      // assert
      expect(single.segments[0]).toMatchObject({
        items: [{ exerciseId: "a" }],
      });
      expect(empty.segments[0]).toMatchObject({ items: [] });
    });

    it("never names an archived exercise", () => {
      // arrange
      const presets = presetsOver([
        cardio("old", "Old walk", { archived: true }),
        BIKE,
      ]);

      // act
      const session = presets.sessionFor("easy");

      // assert
      expect(session.segments[0]).toMatchObject({ exerciseId: "bike" });
    });

    it("builds a new session with fresh ids for each call", () => {
      // arrange
      const presets = presetsOver([BIKE]);

      // act
      const first = presets.sessionFor("intervals");
      const second = presets.sessionFor("intervals");

      // assert
      expect(first.id).not.toBe(second.id);
      expect(first.segments[0].id).not.toBe(second.segments[0].id);
    });

    it("names each preset", () => {
      // arrange
      const presets = presetsOver([]);

      // act
      const names = CardioPresets.KINDS.map((kind) =>
        CardioPresets.nameOf(kind),
      );

      // assert
      expect(names).toEqual([
        "Easy cardio",
        "Moderate cardio",
        "Intervals",
        "Finisher",
      ]);
      expect(
        CardioPresets.KINDS.map((kind) => presets.sessionFor(kind).name),
      ).toEqual(names);
    });
  });

  describe("defaultSteadyExerciseId", () => {
    it("names the steady exercise a steady segment would take", () => {
      // arrange
      const presets = presetsOver([ROWER, TREADMILL]);

      // act
      const id = presets.defaultSteadyExerciseId();

      // assert
      expect(id).toBe("treadmill");
    });

    it("answers an empty id when she has no cardio exercise", () => {
      // arrange
      const presets = presetsOver([]);

      // act
      const id = presets.defaultSteadyExerciseId();

      // assert
      expect(id).toBe("");
    });
  });
});
