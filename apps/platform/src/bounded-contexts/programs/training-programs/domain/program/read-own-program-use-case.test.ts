import { describe, expect, it } from "vitest";

import type { LibraryExercise } from "./library-exercise";
import { Program } from "./program";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";
import { ReadOwnProgramUseCase } from "./read-own-program-use-case";
import type { Weekday } from "./vocabulary";

const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const NOW = new Date("2026-12-11T08:00:00.000Z");
const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";

function rowOf(exerciseId: string): ExerciseRow {
  return {
    id: `row-${exerciseId}`,
    exerciseId,
    slot: "A",
    startSets: [],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function contentUsing(...exerciseIds: string[]): ProgramContent {
  const block = {
    id: "block-1",
    originId: "block-1",
    calendar: {
      mon: { kind: "rest" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
    type: "foundation",
    weeks: 4,
    sessions: [
      {
        id: "session-1",
        originId: "session-1",
        name: "Full body",
        warmUp: { items: [] },
        coolDown: { enabled: false, items: [] },
        rows: exerciseIds.map(rowOf),
      },
    ],
    cardioSessions: [],
  } as unknown as Block;

  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks: [block] },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

function versionOf(
  number: number,
  status: ProgramVersionSnapshot["status"],
  content: ProgramContent,
): ProgramVersionSnapshot {
  return {
    number,
    status,
    content,
    guideTexts: {},
    changeNote: "",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    publishedAt: status === "draft" ? null : PUBLISHED_AT,
  };
}

function programWith(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "ro",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: versions.some((version) => version.status !== "draft")
      ? PUBLISHED_AT
      : null,
    versions,
  });
}

function exerciseOf(id: string, archived = false): LibraryExercise {
  return { id, archived } as LibraryExercise;
}

type Arrangement = {
  clientId?: string | null;
  program?: Program | null;
  library?: LibraryExercise[];
  checkInWeekday?: Weekday | null;
};

function readOwnProgram({
  clientId = CLIENT_ID,
  program = null,
  library = [],
  checkInWeekday = null,
}: Arrangement = {}) {
  const libraryAskedFor: (readonly string[])[] = [];
  const readOwnProgramUseCase = new ReadOwnProgramUseCase({
    ownClientPort: { clientIdOf: async () => clientId },
    programStorePort: { findByClientId: async () => program },
    libraryExercisesPort: {
      listUsedByProgram: async (exerciseIds) => {
        libraryAskedFor.push(exerciseIds);

        return library;
      },
    },
    checkInWeekdayPort: { preferredWeekdayOf: async () => checkInWeekday },
    clockPort: { now: () => NOW },
  });

  return {
    libraryAskedFor,
    reading: readOwnProgramUseCase.execute({ authSubjectId: AUTH_SUBJECT_ID }),
  };
}

describe("ReadOwnProgramUseCase", () => {
  it.each<[string, Arrangement]>([
    ["has no client", { clientId: null }],
    ["has no program", { program: null }],
    [
      "has only a draft",
      { program: programWith([versionOf(1, "draft", contentUsing("squat"))]) },
    ],
  ])(
    "is awaiting, and never asks the library, when the subject %s",
    async (_case, arrangement) => {
      // arrange
      const { reading, libraryAskedFor } = readOwnProgram(arrangement);

      // act
      const result = await reading;

      // assert
      expect(result).toEqual({ status: "awaiting" });
      expect(libraryAskedFor).toEqual([]);
    },
  );

  it("asks the library for exactly the exercises the published version uses", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "superseded", contentUsing("old")),
      versionOf(2, "published", contentUsing("squat", "lunge")),
      versionOf(3, "draft", contentUsing("drafted")),
    ]);
    const { reading, libraryAskedFor } = readOwnProgram({ program });

    // act
    const result = await reading;

    // assert
    expect(result.status).toBe("published");
    expect(libraryAskedFor).toEqual([["squat", "lunge"]]);
  });

  it("returns every exercise as not archived, including one the library holds archived", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "published", contentUsing("squat", "lunge")),
    ]);
    const { reading } = readOwnProgram({
      program,
      library: [exerciseOf("squat"), exerciseOf("lunge", true)],
    });

    // act
    const result = await reading;

    // assert
    expect(result).toMatchObject({
      status: "published",
      libraryExercises: [
        { id: "squat", archived: false },
        { id: "lunge", archived: false },
      ],
    });
  });

  it("carries the published plan, the check-in weekday and the clock's now", async () => {
    // arrange
    const content = contentUsing("squat");
    const program = programWith([versionOf(1, "published", content)]);
    const { reading } = readOwnProgram({ program, checkInWeekday: "wed" });

    // act
    const result = await reading;

    // assert
    expect(result).toMatchObject({
      status: "published",
      plan: program.publishedPlan(),
      content,
      level: "beginner",
      language: "ro",
      checkInWeekday: "wed",
      now: NOW,
    });
  });

  it("lists the versions she was given in ascending order and never the draft", async () => {
    // arrange
    const program = programWith([
      {
        ...versionOf(3, "draft", contentUsing("drafted")),
        changeNote: "Deload moved a week earlier.",
      },
      {
        ...versionOf(2, "published", contentUsing("squat")),
        changeNote: "Squats moved to Friday.",
      },
      versionOf(1, "superseded", contentUsing("old")),
    ]);
    const { reading } = readOwnProgram({ program });

    // act
    const result = await reading;

    // assert
    expect(result).toMatchObject({
      status: "published",
      versions: [
        { number: 1, publishedAt: PUBLISHED_AT, changeNote: "" },
        {
          number: 2,
          publishedAt: PUBLISHED_AT,
          changeNote: "Squats moved to Friday.",
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain(
      "Deload moved a week earlier.",
    );
  });
});
