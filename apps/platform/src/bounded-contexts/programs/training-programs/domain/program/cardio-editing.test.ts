import { describe, expect, it } from "vitest";

import {
  cardioSession,
  roundsSegment,
  steadySegment,
} from "~test-support/cardio-sessions";

import { CardioEditing } from "./cardio-editing";
import type { LibraryExercise } from "./library-exercise";
import type {
  CardioSegment,
  CardioSession,
  RoundsSegment,
} from "./program-content";

function exercise(
  id: string,
  overrides: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name: id,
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

const TREADMILL = exercise("treadmill", { name: "Treadmill walk" });
const ROWER = exercise("rower", { name: "Rowing machine" });
const LUNGES = exercise("lunges", {
  name: "Walking lunges",
  type: "resistance",
  unit: "reps",
});
const PLANK = exercise("plank", { name: "Plank", type: "resistance" });
const PUSH_UP = exercise("push-up", {
  name: "Push-up",
  type: "resistance",
  unit: "reps",
});
const LIBRARY = [TREADMILL, ROWER, LUNGES, PLANK, PUSH_UP];

let next = 0;
const newId = () => `id-${(next += 1)}`;

function editingOver(libraryExercises = LIBRARY): CardioEditing {
  return new CardioEditing({ newId, libraryExercises });
}

function withoutIds(segment: CardioSegment) {
  if (segment.kind === "steady") return { ...segment, id: undefined };
  return {
    ...segment,
    id: undefined,
    items: segment.items.map((item) => ({ ...item, id: undefined })),
  };
}

describe("CardioEditing", () => {
  describe("applyPreset", () => {
    it("takes the preset's name and segments while keeping the session identity", () => {
      // arrange
      const start: CardioSession = {
        id: "c",
        originId: "origin",
        name: "Cardio",
        segments: [],
      };

      // act
      const next = editingOver().applyPreset(start, "intervals");

      // assert
      expect(next.id).toBe("c");
      expect(next.originId).toBe("origin");
      expect(next.name).toBe("Intervals");
      expect(next.segments.map((segment) => segment.kind)).toEqual([
        "steady",
        "rounds",
        "steady",
      ]);
    });
  });

  describe("addSegment and addSteady", () => {
    it("adds a steady segment with its defaults on her default steady exercise", () => {
      // arrange
      const start = cardioSession({ id: "c", originId: "c", segments: [] });

      // act
      const next = editingOver().addSegment(start, "steady");

      // assert
      expect(next.segments.map(withoutIds)).toEqual([
        {
          kind: "steady",
          exerciseId: "treadmill",
          minutes: 10,
          intensity: "moderate",
        },
      ]);
    });

    it("adds a rounds segment with no item, easy 0, rest 60 seconds, three rounds, hard", () => {
      // act
      const next = editingOver().addSegment(
        cardioSession({ id: "c", originId: "c", segments: [] }),
        "rounds",
      );

      // assert
      expect(next.segments.map(withoutIds)).toEqual([
        {
          kind: "rounds",
          items: [],
          easySeconds: 0,
          restBetweenRoundsSeconds: 60,
          rounds: 3,
          intensity: "hard",
        },
      ]);
    });

    it("adds a dropped cardio exercise as a steady segment", () => {
      // act
      const next = editingOver().addSteady(
        cardioSession({ id: "c", originId: "c", segments: [] }),
        "rower",
      );

      // assert
      expect(next.segments.map(withoutIds)).toEqual([
        {
          kind: "steady",
          exerciseId: "rower",
          minutes: 10,
          intensity: "moderate",
        },
      ]);
    });
  });

  describe("steady segment edits", () => {
    it("replaces the exercise of a steady segment only", () => {
      // arrange
      const start = cardioSession({
        id: "c",
        originId: "c",
        segments: [
          steadySegment({ id: "s1", exerciseId: "treadmill", minutes: 20 }),
        ],
      });

      // act
      const replaced = editingOver().replaceExercise(start, "s1", "rower");
      const unchanged = editingOver().replaceExercise(
        cardioSession({
          id: "c",
          originId: "c",
          segments: [
            roundsSegment({
              items: [],
              restBetweenRoundsSeconds: 60,
              rounds: 3,
              id: "r",
            }),
          ],
        }),
        "r",
        "rower",
      );

      // assert
      expect(replaced.segments).toEqual([
        {
          ...steadySegment({ id: "s1", exerciseId: "treadmill", minutes: 20 }),
          exerciseId: "rower",
        },
      ]);
      expect(unchanged.segments[0]).toMatchObject({ kind: "rounds", id: "r" });
    });

    it("changes a segment to the one given", () => {
      // arrange
      const changed = {
        ...steadySegment({ id: "s1", exerciseId: "treadmill", minutes: 20 }),
        minutes: 25,
        intensity: "hard" as const,
      };

      // act
      const next = editingOver().changeSegment(
        cardioSession({
          id: "c",
          originId: "c",
          segments: [
            steadySegment({ id: "s1", exerciseId: "treadmill", minutes: 20 }),
          ],
        }),
        changed,
      );

      // assert
      expect(next.segments).toEqual([changed]);
    });
  });

  describe("reordering and removing segments", () => {
    const start = cardioSession({
      id: "c",
      originId: "c",
      segments: [
        steadySegment({ id: "s1", exerciseId: "treadmill", minutes: 20 }),
        steadySegment({ id: "s2", exerciseId: "treadmill", minutes: 20 }),
        steadySegment({ id: "s3", exerciseId: "treadmill", minutes: 20 }),
      ],
    });

    it("moves a segment up and down", () => {
      // act
      const up = editingOver().moveUp(start, "s2");
      const down = editingOver().moveDown(start, "s2");

      // assert
      expect(up.segments.map((segment) => segment.id)).toEqual([
        "s2",
        "s1",
        "s3",
      ]);
      expect(down.segments.map((segment) => segment.id)).toEqual([
        "s1",
        "s3",
        "s2",
      ]);
    });

    it("returns the same session when a move at either end changes nothing", () => {
      // act
      const first = editingOver().moveUp(start, "s1");
      const last = editingOver().moveDown(start, "s3");

      // assert
      expect(first).toBe(start);
      expect(last).toBe(start);
    });

    it("places a segment before its target", () => {
      // act
      const moved = editingOver().moveBefore(start, "s3", "s1");
      const sameId = editingOver().moveBefore(start, "s1", "s1");
      const missing = editingOver().moveBefore(start, "nope", "s1");

      // assert
      expect(moved.segments.map((segment) => segment.id)).toEqual([
        "s3",
        "s1",
        "s2",
      ]);
      expect(sameId).toBe(start);
      expect(missing).toBe(start);
    });

    it("removes a segment", () => {
      // act
      const next = editingOver().remove(start, "s2");

      // assert
      expect(next.segments.map((segment) => segment.id)).toEqual(["s1", "s3"]);
    });

    it("clears every segment and keeps the name", () => {
      // act
      const next = editingOver().clear(
        cardioSession({
          id: "c",
          originId: "c",
          segments: [
            steadySegment({ id: "s1", exerciseId: "treadmill", minutes: 20 }),
          ],
        }),
      );

      // assert
      expect(next).toEqual({
        id: "c",
        originId: "c",
        name: "Cardio",
        segments: [],
      });
    });
  });

  describe("round items", () => {
    it("adds a timed exercise as thirty work seconds and any other as twelve reps", () => {
      // arrange
      const start = cardioSession({
        id: "c",
        originId: "c",
        segments: [
          roundsSegment({
            id: "r",
            items: [],
            restBetweenRoundsSeconds: 60,
            rounds: 3,
          }),
        ],
      });

      // act
      const withPlank = editingOver().addRoundsItem(start, "r", "plank");
      const withPushUp = editingOver().addRoundsItem(withPlank, "r", "push-up");

      // assert
      const items = (withPushUp.segments[0] as RoundsSegment).items;
      expect(items).toEqual([
        { id: expect.any(String), exerciseId: "plank", workSeconds: 30 },
        { id: expect.any(String), exerciseId: "push-up", reps: 12 },
      ]);
    });

    it("changes and removes a round item", () => {
      // arrange
      const start = cardioSession({
        id: "c",
        originId: "c",
        segments: [
          roundsSegment({
            id: "r",
            restBetweenRoundsSeconds: 60,
            rounds: 3,
            items: [{ id: "i1", exerciseId: "plank", workSeconds: 30 }],
          }),
        ],
      });
      const item = { id: "i1", exerciseId: "plank", workSeconds: 45 };

      // act
      const changed = editingOver().changeRoundsItem(start, "r", item);
      const removed = editingOver().removeRoundsItem(changed, "r", "i1");

      // assert
      expect((changed.segments[0] as RoundsSegment).items).toEqual([item]);
      expect((removed.segments[0] as RoundsSegment).items).toEqual([]);
    });

    it("reorders round items and returns the same session at either end", () => {
      // arrange
      const items = [
        { id: "i1", exerciseId: "push-up", reps: 10 },
        { id: "i2", exerciseId: "plank", workSeconds: 30 },
        { id: "i3", exerciseId: "rower", workSeconds: 30 },
      ];
      const start = cardioSession({
        id: "c",
        originId: "c",
        segments: [
          roundsSegment({
            id: "r",
            restBetweenRoundsSeconds: 60,
            rounds: 3,
            items,
          }),
        ],
      });
      const order = (cardio: CardioSession) =>
        (cardio.segments[0] as RoundsSegment).items.map((item) => item.id);

      // act
      const up = editingOver().moveRoundsItemUp(start, "r", "i3");
      const down = editingOver().moveRoundsItemDown(start, "r", "i1");
      const pastTheEnd = editingOver().moveRoundsItemDown(start, "r", "i3");

      // assert
      expect(order(up)).toEqual(["i1", "i3", "i2"]);
      expect(order(down)).toEqual(["i2", "i1", "i3"]);
      expect(pastTheEnd).toBe(start);
    });

    it("does nothing to a steady segment", () => {
      // arrange
      const start = cardioSession({
        id: "c",
        originId: "c",
        segments: [
          steadySegment({ id: "s1", exerciseId: "treadmill", minutes: 20 }),
        ],
      });

      // act
      const added = editingOver().addRoundsItem(start, "s1", "plank");
      const changed = editingOver().changeRoundsItem(start, "s1", {
        id: "i",
        exerciseId: "plank",
        reps: 5,
      });
      const removed = editingOver().removeRoundsItem(start, "s1", "i");
      const moved = editingOver().moveRoundsItemUp(start, "s1", "i");

      // assert
      expect(added).toBe(start);
      expect(changed).toBe(start);
      expect(removed).toBe(start);
      expect(moved).toBe(start);
    });
  });
});
