import type {
  Block,
  CardioSession,
  ExerciseRow,
  GuideTexts,
  LibraryExercise,
  ProgramLanguage,
  Session,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  documentReadingOf,
  type DocumentReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";

import { exampleDocumentPlan } from "./published-program-page";

/** Opens every string the coach wrote, so a test tells her words from the document's own. */
export const COACH_MARK = "◆";

const [BASE] = exampleDocumentPlan().reading.libraryExercises;

function exercise(
  id: string,
  name: string,
  changes: Partial<LibraryExercise> = {},
): LibraryExercise {
  return { ...BASE, id, name: `${COACH_MARK} ${name}`, ...changes };
}

const CARDIO = { type: "cardio", unit: "time" } as const;

const LIBRARY: LibraryExercise[] = [
  exercise("squat", "Back squat"),
  exercise("goblet", "Goblet squat"),
  exercise("bench", "Bench press"),
  exercise("row", "Cable row"),
  exercise("split-squat", "Split squat", { perSide: true }),
  exercise("plank", "Plank", { unit: "time" }),
  exercise("curl", "Curl"),
  exercise("press", "Shoulder press"),
  exercise("cat-cow", "Cat-cow"),
  exercise("stretch", "Hamstring stretch"),
  exercise("walk", "Treadmill walk", CARDIO),
  exercise("bike", "Air bike", CARDIO),
];

function workingSets(id: string, count: number): ExerciseRow["startSets"] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${id}-set-${index + 1}`,
    kind: "working",
    start: { reps: { min: 8, max: 10 }, rir: 2 },
  }));
}

function row(
  id: string,
  exerciseId: string,
  changes: Partial<ExerciseRow> = {},
): ExerciseRow {
  return {
    id,
    exerciseId,
    slot: "A",
    startSets: workingSets(id, 2),
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    ...changes,
  };
}

function fullBodyA(blockId: string): Session {
  return {
    id: `${blockId}-a`,
    originId: `${blockId}-a`,
    name: `${COACH_MARK} Full Body A`,
    warmUp: {
      items: [
        {
          id: `${blockId}-warm-up`,
          exerciseId: "cat-cow",
          sets: 1,
          reps: { min: 10, max: 10 },
        },
      ],
    },
    coolDown: {
      enabled: true,
      items: [
        { id: `${blockId}-cool-down`, exerciseId: "stretch", seconds: 30 },
      ],
    },
    rows: [
      row(`${blockId}-squat`, "squat", {
        startSets: [
          {
            id: `${blockId}-squat-warm-up`,
            kind: "warm-up",
            start: { reps: { min: 10, max: 10 }, rir: 4 },
          },
          {
            id: `${blockId}-squat-working`,
            kind: "working",
            start: { reps: { min: 8, max: 10 }, rir: 2, weightKg: 42.5 },
          },
        ],
        tempo: "3-1-1-0",
        substitutions: ["goblet"],
        cues: `${COACH_MARK} Brace before each rep.`,
        touched: ["cues"],
      }),
      row(`${blockId}-bench`, "bench", {
        slot: "B",
        supersetGroup: "b",
        lastSetTechnique: "drop-set",
      }),
      row(`${blockId}-row`, "row", {
        slot: "B",
        supersetGroup: "b",
        lastSetTechnique: "rest-pause",
      }),
      row(`${blockId}-split-squat`, "split-squat", {
        slot: "C",
        progression: {
          kind: "custom",
          text: `${COACH_MARK} Add a rep each week.`,
        },
      }),
      row(`${blockId}-plank`, "plank", {
        slot: "D",
        startSets: [
          {
            id: `${blockId}-plank-set`,
            kind: "working",
            start: { reps: { min: 30, max: 45 }, rir: 2 },
          },
        ],
      }),
    ],
  };
}

function fullBodyB(blockId: string): Session {
  return {
    id: `${blockId}-b`,
    originId: `${blockId}-b`,
    name: `${COACH_MARK} Full Body B`,
    warmUp: { items: [] },
    coolDown: { enabled: false, items: [] },
    rows: [
      row(`${blockId}-curl`, "curl"),
      row(`${blockId}-press`, "press", { slot: "B" }),
    ],
  };
}

function intervals(blockId: string): CardioSession {
  return {
    id: `${blockId}-walk`,
    originId: `${blockId}-walk`,
    name: `${COACH_MARK} Walk and intervals`,
    segments: [
      {
        id: `${blockId}-steady`,
        kind: "steady",
        exerciseId: "walk",
        minutes: 10,
        intensity: "easy",
      },
      {
        id: `${blockId}-rounds`,
        kind: "rounds",
        items: [
          { id: `${blockId}-sprint`, exerciseId: "bike", workSeconds: 30 },
          { id: `${blockId}-climb`, exerciseId: "walk", workSeconds: 60 },
        ],
        easySeconds: 60,
        restBetweenRoundsSeconds: 120,
        rounds: 4,
        intensity: "hard",
      },
      {
        id: `${blockId}-cool`,
        kind: "steady",
        exerciseId: "walk",
        minutes: 5,
        intensity: "moderate",
      },
    ],
  };
}

function writtenTexts(name: string): Partial<Block> {
  return {
    introText: `**${COACH_MARK} ${name}**\n${COACH_MARK} What this block is for.`,
    clientNote: `${COACH_MARK} A note for this block.`,
    missedDayNote: `${COACH_MARK} Carry on after a missed day.`,
  };
}

function textsOf(block: Block, name: string): Partial<Block> {
  return {
    ...writtenTexts(name),
    split: {
      ...block.split,
      text: `**${COACH_MARK} Full body**\n${COACH_MARK} Why this split.`,
    },
  };
}

const GUIDE_TEXTS: GuideTexts = {
  legend: `**RIR 2–3** — ${COACH_MARK} descriere`,
  noWeight: `${COACH_MARK} No weight listed? Pick one.`,
  warmUp: `**${COACH_MARK} Warm-up**\n${COACH_MARK} Light cardio first.`,
  progression: `${COACH_MARK} Follow each week's targets.`,
  coolDown: `${COACH_MARK} Walk and stretch.`,
  lowEnergy: `**${COACH_MARK} Low energy**\n${COACH_MARK} Move a little.`,
  calibration: `${COACH_MARK} Find your weights this week.`,
  steps: `**${COACH_MARK} Steps**\n${COACH_MARK} Walk after meals.`,
};

/**
 * The spec's reference program: the beginner plan for Ana Pop, version 2 with
 * a what-changed text, a calibration week, a superset, every set mark and
 * technique, a cardio day at all three effort levels and every text written.
 */
export function referenceDocumentReading(
  language: ProgramLanguage,
): DocumentReading {
  const { plan, reading } = exampleDocumentPlan();
  const [foundation, hypertrophy, deload] = reading.content.plan.blocks;

  return documentReadingOf({
    plan: { ...plan, versionNumber: 2 },
    reading: {
      ...reading,
      language,
      guideTexts: GUIDE_TEXTS,
      libraryExercises: LIBRARY,
      content: {
        header: {
          title: "",
          focus: `${COACH_MARK} Build a base.`,
          personalNote: `${COACH_MARK} Glad to start this with you.`,
        },
        plan: {
          blocks: [
            {
              ...foundation,
              ...textsOf(foundation, "Base"),
              calibrationWeek: true,
              sessions: [fullBodyA(foundation.id), fullBodyB(foundation.id)],
              cardioSessions: [intervals(foundation.id)],
            },
            {
              ...hypertrophy,
              ...textsOf(hypertrophy, "Muscle"),
              sessions: [fullBodyA(hypertrophy.id), fullBodyB(hypertrophy.id)],
              cardioSessions: [intervals(hypertrophy.id)],
            },
            { ...deload, ...textsOf(deload, "Recovery") },
          ],
        },
        nutritionNotes: `${COACH_MARK} Eat enough protein.`,
        lifestyleNotes: `${COACH_MARK} Sleep eight hours.`,
      },
    },
    changeNote: `${COACH_MARK} Squats moved to Monday.`,
    clientName: "Ana Pop",
    clientFirstName: "Ana",
  });
}
