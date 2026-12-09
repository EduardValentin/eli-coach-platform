import { describe, expect, it } from "vitest";

import {
  cardioSession,
  roundsSegment,
  steadySegment,
} from "~test-support/cardio-sessions";

import type { LibraryExercise } from "./library-exercise";
import { LibraryPicks } from "./library-picks";
import type {
  Block,
  CardioSegment,
  CardioSession,
  Session,
} from "./program-content";
import { ProgramSuggestions } from "./program-suggestions";
import { SessionEditing } from "./session-editing";

function exercise(
  id: string,
  overrides: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name: id,
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: "isolation",
    role: null,
    primaryMuscles: ["Glutes"],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: `${id} cues`,
    videoPath: null,
    archived: false,
    ...overrides,
  };
}

const LIBRARY: LibraryExercise[] = [
  exercise("squat", { pattern: "squat" }),
  exercise("hinge", { pattern: "hinge" }),
  exercise("curl"),
  exercise("raise"),
  exercise("plank", { pattern: "core", primaryMuscles: ["Core"] }),
  exercise("hips", { type: "mobility", pattern: null }),
  exercise("hamstringStretch", {
    type: "stretching",
    unit: "time",
    pattern: null,
  }),
  exercise("burpee", {
    pattern: "conditioning",
    tags: ["Conditioning"],
  }),
];

function byId(id: string): LibraryExercise {
  return LIBRARY.find((item) => item.id === id) as LibraryExercise;
}

function idsFrom(prefix: string): () => string {
  let next = 0;

  return () => `${prefix}-${(next += 1)}`;
}

function foundationBlock(): Block {
  return new ProgramSuggestions({
    libraryExercises: [],
    newId: idsFrom("built"),
  }).newBlock("foundation", 4, {
    setup: {
      level: "beginner",
      trainingDays: 3,
      sessionMinutes: 60,
      language: "en",
      dailySteps: 6000,
      splitShape: "full-body",
    },
  });
}

function libraryPicks(): LibraryPicks {
  return new LibraryPicks({
    newId: idsFrom("picked"),
    libraryExercises: LIBRARY,
    libraryEquipment: [],
  });
}

function withSquatInA(session: Session): Session {
  return new SessionEditing({
    newId: idsFrom("edited"),
    blockType: "foundation",
    libraryExercises: LIBRARY,
    libraryEquipment: [],
  }).add(session, byId("squat"), { slot: "A" });
}

describe("LibraryPicks quickAddSlot", () => {
  const block = foundationBlock();

  it("picks the first open group whose plan matches the pattern", () => {
    // arrange
    const [session] = block.sessions;

    // act
    const slots = ["squat", "hinge", "plank"].map((id) =>
      LibraryPicks.quickAddSlot(block, session, byId(id)),
    );

    // assert
    expect(slots).toEqual(["A", "B", "D"]);
  });

  it("falls back to the accessories", () => {
    // arrange
    const session = withSquatInA(block.sessions[0]);

    // act
    const slot = LibraryPicks.quickAddSlot(block, session, byId("squat"));

    // assert
    expect(slot).toBe("C");
  });
});

describe("LibraryPicks blockWithLibraryPick", () => {
  it("adds an exercise without a target by its type: mobility to the warm-up, stretching to the cool-down, resistance to the slot its pattern fits", () => {
    // arrange
    const block = foundationBlock();
    const openSessionId = block.sessions[0].id;
    const picks = libraryPicks();
    const pick = (id: string) => ({
      exercise: byId(id),
      target: null,
      openSessionId,
    });

    // act
    const picked = ["hips", "hamstringStretch", "hinge", "curl"].reduce(
      (current, id) => picks.blockWithLibraryPick(current, pick(id)),
      block,
    );

    // assert
    const [session] = picked.sessions;
    expect(session.warmUp.items.map((item) => item.exerciseId)).toEqual([
      "hips",
    ]);
    expect(session.coolDown.items.map((item) => item.exerciseId)).toEqual([
      "hamstringStretch",
    ]);
    expect(session.rows.map((row) => [row.slot, row.exerciseId])).toEqual([
      ["B", "hinge"],
      ["C", "curl"],
    ]);
    expect(picked.sessions.slice(1)).toEqual(block.sessions.slice(1));
  });

  it("adds to the target the panel was opened for, in the target's session", () => {
    // arrange
    const block = foundationBlock();
    const [first, second] = block.sessions;
    const picks = libraryPicks();

    // act
    const inSlot = picks.blockWithLibraryPick(block, {
      exercise: byId("plank"),
      target: { kind: "slot", sessionId: second.id, slot: "C" },
      openSessionId: first.id,
    });
    const inWarmUp = picks.blockWithLibraryPick(inSlot, {
      exercise: byId("burpee"),
      target: { kind: "warm-up", sessionId: second.id },
      openSessionId: first.id,
    });
    const inCoolDown = picks.blockWithLibraryPick(inWarmUp, {
      exercise: byId("hamstringStretch"),
      target: { kind: "cool-down", sessionId: second.id },
      openSessionId: first.id,
    });

    // assert
    const session = inCoolDown.sessions[1];
    expect(session.rows.map((row) => [row.slot, row.exerciseId])).toEqual([
      ["C", "plank"],
    ]);
    expect(session.warmUp.items.map((item) => item.exerciseId)).toEqual([
      "burpee",
    ]);
    expect(session.coolDown.items.map((item) => item.exerciseId)).toEqual([
      "hamstringStretch",
    ]);
    expect(inCoolDown.sessions[0]).toEqual(first);
  });

  it("adds a substitution to the row it was picked for", () => {
    // arrange
    const block = foundationBlock();
    const filled = withSquatInA(block.sessions[0]);
    const start = { ...block, sessions: [filled, ...block.sessions.slice(1)] };
    const rowId = filled.rows[0].id;

    // act
    const picked = libraryPicks().blockWithLibraryPick(start, {
      exercise: byId("hinge"),
      target: { kind: "substitution", sessionId: filled.id, rowId },
      openSessionId: filled.id,
    });

    // assert
    expect(picked.sessions[0].rows[0].substitutions).toEqual(["hinge"]);
  });
});

describe("LibraryPicks refusalFor", () => {
  const warmUpTarget = (sessionId: string) => ({
    kind: "warm-up" as const,
    sessionId,
  });

  function blockWith(change: (session: Session) => Session): Block {
    const block = foundationBlock();

    return {
      ...block,
      sessions: [change(block.sessions[0]), ...block.sessions.slice(1)],
    };
  }

  function warmUpItem(exerciseId: string): Session["warmUp"]["items"][number] {
    return {
      id: `warm-up-${exerciseId}`,
      exerciseId,
      sets: 1,
      reps: { min: 10, max: 10 },
    };
  }

  it("refuses a fifth warm-up exercise and one already in the warm-up, whether the warm-up or the exercise's type chose the place", () => {
    // arrange
    const four = blockWith((session) => ({
      ...session,
      warmUp: { items: ["a", "b", "c", "d"].map(warmUpItem) },
    }));
    const withHips = blockWith((session) => ({
      ...session,
      warmUp: { items: [warmUpItem("hips")] },
    }));
    const picks = libraryPicks();
    const openSessionId = four.sessions[0].id;

    // act
    const fifth = picks.refusalFor(four, {
      exercise: byId("burpee"),
      target: warmUpTarget(openSessionId),
      openSessionId,
    });
    const fifthByType = picks.refusalFor(four, {
      exercise: byId("hips"),
      target: null,
      openSessionId,
    });
    const repeated = picks.refusalFor(withHips, {
      exercise: byId("hips"),
      target: null,
      openSessionId,
    });
    const fourth = picks.refusalFor(withHips, {
      exercise: byId("burpee"),
      target: warmUpTarget(openSessionId),
      openSessionId,
    });

    // assert
    expect(fifth).toBe("warm-up-full");
    expect(fifthByType).toBe("warm-up-full");
    expect(repeated).toBe("already-in-warm-up");
    expect(fourth).toBeUndefined();
  });

  it("refuses a stretch already in the cool-down", () => {
    // arrange
    const block = blockWith((session) => ({
      ...session,
      coolDown: {
        enabled: true,
        items: [
          { id: "stretch-1", exerciseId: "hamstringStretch", seconds: 30 },
        ],
      },
    }));
    const openSessionId = block.sessions[0].id;

    // act
    const refusal = libraryPicks().refusalFor(block, {
      exercise: byId("hamstringStretch"),
      target: { kind: "cool-down", sessionId: openSessionId },
      openSessionId,
    });

    // assert
    expect(refusal).toBe("already-in-cool-down");
  });

  it("refuses a substitution that is the row's own exercise, one it already has, or a third", () => {
    // arrange
    const block = foundationBlock();
    const filled = withSquatInA(block.sessions[0]);
    const rowId = filled.rows[0].id;
    const withRow = (substitutions: string[]): Block => ({
      ...block,
      sessions: [
        { ...filled, rows: [{ ...filled.rows[0], substitutions }] },
        ...block.sessions.slice(1),
      ],
    });
    const pick = (id: string) => ({
      exercise: byId(id),
      target: { kind: "substitution" as const, sessionId: filled.id, rowId },
      openSessionId: filled.id,
    });
    const picks = libraryPicks();

    // act
    const own = picks.refusalFor(withRow(["hinge"]), pick("squat"));
    const repeated = picks.refusalFor(withRow(["hinge"]), pick("hinge"));
    const third = picks.refusalFor(withRow(["hinge", "curl"]), pick("raise"));
    const second = picks.refusalFor(withRow(["hinge"]), pick("raise"));

    // assert
    expect(own).toBe("own-substitution");
    expect(repeated).toBe("already-a-substitution");
    expect(third).toBe("substitutions-full");
    expect(second).toBeUndefined();
  });

  it("refuses nothing for a resistance exercise going into a group", () => {
    // arrange
    const block = foundationBlock();
    const openSessionId = block.sessions[0].id;

    // act
    const refusal = libraryPicks().refusalFor(block, {
      exercise: byId("plank"),
      target: { kind: "slot", sessionId: openSessionId, slot: "C" },
      openSessionId,
    });

    // assert
    expect(refusal).toBeUndefined();
  });
});

const ROWER = exercise("rower", {
  type: "cardio",
  unit: "time",
  pattern: null,
});
const CONDITIONING_PUSH_UP = exercise("push-up", {
  unit: "reps",
  pattern: "horizontal-push",
  tags: ["Conditioning"],
});

function cardioPicks(): LibraryPicks {
  return new LibraryPicks({
    newId: idsFrom("picked"),
    libraryExercises: [...LIBRARY, ROWER, CONDITIONING_PUSH_UP],
    libraryEquipment: [],
  });
}

function cardioBlock(segments: CardioSegment[]): Block {
  const cardio = cardioSession({
    id: "cardio-1",
    originId: "cardio-1",
    name: "Easy cardio",
    segments,
  });

  return { ...foundationBlock(), cardioSessions: [cardio] };
}

function cardioSegmentsOf(block: Block): CardioSegment[] {
  return block.cardioSessions[0].segments;
}

describe("LibraryPicks into a cardio session", () => {
  const steady = steadySegment({
    id: "s1",
    exerciseId: "treadmill",
    minutes: 20,
    intensity: "moderate",
  });
  const intervals = roundsSegment({
    id: "r1",
    items: [],
    easySeconds: 0,
    restBetweenRoundsSeconds: 60,
    rounds: 3,
    intensity: "hard",
  });

  it("puts a cardio exercise on the steady segment its target names", () => {
    // arrange
    const block = cardioBlock([steady]);
    const pick = {
      exercise: ROWER,
      target: {
        kind: "cardio-exercise",
        sessionId: "cardio-1",
        segmentId: "s1",
      },
      openSessionId: undefined,
    } as const;

    // act
    const next = cardioPicks().blockWithLibraryPick(block, pick);

    // assert
    expect(cardioSegmentsOf(next)).toEqual([
      { ...steady, exerciseId: "rower" },
    ]);
    expect(next.sessions).toEqual(block.sessions);
  });

  it("adds a timed exercise as a round item of the intervals segment its target names", () => {
    // arrange
    const block = cardioBlock([intervals]);
    const pick = {
      exercise: ROWER,
      target: { kind: "rounds-item", sessionId: "cardio-1", segmentId: "r1" },
      openSessionId: undefined,
    } as const;

    // act
    const next = cardioPicks().blockWithLibraryPick(block, pick);

    // assert
    expect(cardioSegmentsOf(next)).toMatchObject([
      { kind: "rounds", items: [{ exerciseId: "rower", workSeconds: 30 }] },
    ]);
  });

  it("adds a cardio exercise dropped on the session as a steady segment", () => {
    // arrange
    const block = cardioBlock([]);
    const pick = {
      exercise: ROWER,
      target: null,
      openSessionId: "cardio-1",
    } as const;

    // act
    const next = cardioPicks().blockWithLibraryPick(block, pick);

    // assert
    expect(cardioSegmentsOf(next)).toMatchObject([
      {
        kind: "steady",
        exerciseId: "rower",
        minutes: 10,
        intensity: "moderate",
      },
    ]);
  });

  it("refuses a non-cardio exercise dropped on the session, and takes a cardio one", () => {
    // arrange
    const block = cardioBlock([]);
    const picks = libraryPicks();

    // act
    const squat = picks.refusalFor(block, {
      exercise: byId("squat"),
      target: null,
      openSessionId: "cardio-1",
    });
    const rower = picks.refusalFor(block, {
      exercise: ROWER,
      target: null,
      openSessionId: "cardio-1",
    });

    // assert
    expect(squat).toBe("not-cardio");
    expect(rower).toBeUndefined();
  });

  it.each([
    [
      "a lifting exercise for a steady segment",
      byId("squat"),
      "cardio-exercise",
      "s1",
      "not-cardio",
    ],
    [
      "a lifting exercise for the intervals",
      byId("squat"),
      "rounds-item",
      "r1",
      "not-cardio",
    ],
    [
      "a Conditioning exercise for a steady segment",
      CONDITIONING_PUSH_UP,
      "cardio-exercise",
      "s1",
      "not-cardio",
    ],
    [
      "a cardio exercise for a steady segment",
      ROWER,
      "cardio-exercise",
      "s1",
      undefined,
    ],
    [
      "a cardio exercise for the intervals",
      ROWER,
      "rounds-item",
      "r1",
      undefined,
    ],
    [
      "a Conditioning exercise for the intervals",
      CONDITIONING_PUSH_UP,
      "rounds-item",
      "r1",
      undefined,
    ],
  ] as const)("answers %s", (_case, exercise, kind, segmentId, expected) => {
    // arrange
    const block = cardioBlock([steady, intervals]);
    const pick = {
      exercise,
      target: { kind, sessionId: "cardio-1", segmentId },
      openSessionId: undefined,
    } as const;

    // act
    const refusal = cardioPicks().refusalFor(block, pick);

    // assert
    expect(refusal).toBe(expected);
  });

  it.each([
    [
      "a lifting exercise for a steady segment",
      byId("squat"),
      "cardio-exercise",
      "s1",
    ],
    [
      "a lifting exercise for the intervals",
      byId("squat"),
      "rounds-item",
      "r1",
    ],
    [
      "a Conditioning exercise for a steady segment",
      CONDITIONING_PUSH_UP,
      "cardio-exercise",
      "s1",
    ],
  ] as const)(
    "adds nothing for %s, which it refuses",
    (_case, exercise, kind, segmentId) => {
      // arrange
      const block = cardioBlock([steady, intervals]);
      const pick = {
        exercise,
        target: { kind, sessionId: "cardio-1", segmentId },
        openSessionId: undefined,
      } as const;

      // act
      const picked = cardioPicks().blockWithLibraryPick(block, pick);

      // assert
      expect(cardioSegmentsOf(picked)).toEqual([steady, intervals]);
      expect(picked.cardioSessions[0]).toBe(block.cardioSessions[0]);
    },
  );
});
