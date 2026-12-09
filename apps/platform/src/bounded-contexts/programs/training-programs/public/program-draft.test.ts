import { describe, expect, it } from "vitest";

import { programDraftSaveRequestSchema } from "./program-draft";

const BLOCK = {
  id: "block-1",
  originId: "block-1",
  type: "foundation",
  weeks: 4,
  trainingDays: 2,
  calibrationWeek: false,
  introText: "",
  clientNote: "",
  split: { shape: "full-body", name: "", text: "" },
  targetMinutes: 45,
  calendar: {
    mon: { kind: "session", sessionId: "session-1" },
    tue: { kind: "rest" },
    wed: { kind: "rest" },
    thu: { kind: "rest" },
    fri: { kind: "rest" },
    sat: { kind: "rest" },
    sun: { kind: "rest" },
  },
  sessions: [
    {
      id: "session-1",
      originId: "session-1",
      name: "Full Body A",
      warmUp: { items: [] },
      coolDown: { enabled: false, items: [] },
      rows: [],
    },
  ],
  cardioSessions: [],
  dailySteps: 6000,
  missedDayNote: "",
};

const STEADY = {
  id: "segment-1",
  kind: "steady",
  exerciseId: "rower",
  minutes: 5,
  intensity: "easy",
};

const ROUNDS = {
  id: "segment-2",
  kind: "rounds",
  items: [
    { id: "item-1", exerciseId: "jacks", workSeconds: 30 },
    { id: "item-2", exerciseId: "burpee", reps: 12 },
  ],
  easySeconds: 90,
  restBetweenRoundsSeconds: 0,
  rounds: 8,
  intensity: "hard",
};

function withCardio(segments: readonly Record<string, unknown>[]) {
  return {
    ...BLOCK,
    calendar: {
      ...BLOCK.calendar,
      tue: { kind: "cardio", cardioId: "cardio-1" },
    },
    cardioSessions: [
      { id: "cardio-1", originId: "cardio-1", name: "Intervals", segments },
    ],
  };
}

function saveRequest(block: Record<string, unknown> = BLOCK) {
  return {
    content: {
      header: { title: "", focus: "", personalNote: "" },
      plan: { blocks: [block] },
      nutritionNotes: "",
      lifestyleNotes: "",
    },
    level: "beginner",
    language: "en",
    updatedAt: "2026-11-21T10:30:00.000Z",
  };
}

describe("programDraftSaveRequestSchema", () => {
  it("reads the whole draft, its level and language and the copy it was made from", () => {
    // arrange
    const request = saveRequest();

    // act
    const parsed = programDraftSaveRequestSchema.safeParse(request);

    // assert
    expect(parsed.success).toBe(true);
  });

  it.each([
    ["no weeks", { ...BLOCK, weeks: 0 }],
    ["part of a week", { ...BLOCK, weeks: 1.5 }],
    ["a session length outside the choices", { ...BLOCK, targetMinutes: 50 }],
    ["daily steps outside the choices", { ...BLOCK, dailySteps: 6500 }],
    ["an unknown block type", { ...BLOCK, type: "peaking" }],
    ["a field the draft does not have", { ...BLOCK, colour: "red" }],
  ])("refuses a block with %s", (_problem, block) => {
    // arrange
    const request = saveRequest(block);

    // act
    const parsed = programDraftSaveRequestSchema.safeParse(request);

    // assert
    expect(parsed.success).toBe(false);
  });

  it.each([
    ["steady segments only", [STEADY]],
    ["a rounds segment with timed and rep items", [STEADY, ROUNDS]],
    ["a rounds segment with no item", [{ ...ROUNDS, items: [] }]],
  ])("reads a cardio day of %s", (_shape, segments) => {
    // arrange
    const request = saveRequest(withCardio(segments));

    // act
    const parsed = programDraftSaveRequestSchema.safeParse(request);

    // assert
    expect(parsed.success).toBe(true);
  });

  it.each([
    ["of an unknown kind", { ...STEADY, kind: "tabata" }],
    ["with an intensity outside the three", { ...STEADY, intensity: "max" }],
    ["of rounds lacking its rounds", { ...ROUNDS, rounds: undefined }],
    ["that is steady and carries items", { ...STEADY, items: [] }],
    [
      "whose item carries an unknown key",
      { ...ROUNDS, items: [{ id: "item-1", exerciseId: "jacks", pace: 3 }] },
    ],
  ])("refuses a cardio segment %s", (_problem, segment) => {
    // arrange
    const request = saveRequest(withCardio([segment]));

    // act
    const parsed = programDraftSaveRequestSchema.safeParse(request);

    // assert
    expect(parsed.success).toBe(false);
  });

  it("refuses a copy marker that is not an instant", () => {
    // arrange
    const request = { ...saveRequest(), updatedAt: "yesterday" };

    // act
    const parsed = programDraftSaveRequestSchema.safeParse(request);

    // assert
    expect(parsed.success).toBe(false);
  });
});
