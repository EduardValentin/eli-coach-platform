import { describe, expect, it } from "vitest";

import type { ClientIdentity } from "./client-identity-port";
import type { LibraryExercise } from "./library-exercise";
import { Program } from "./program";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import { ProgramExerciseIds } from "./program-exercise-ids";
import type { ProgramVersionSnapshot } from "./program-version";
import { ReadProgramDocumentUseCase } from "./read-program-document-use-case";
import type { VersionDocument } from "./version-document";

const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
const FIRST_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const SECOND_PUBLISHED_AT = new Date("2026-12-09T12:00:00.000Z");
const NOW = new Date("2026-12-16T08:00:00.000Z");
const CLIENT_ID = "client-1";
const COACH_ID = "coach-1";
const ARCHIVED_ID = "lunge";

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Pop",
  gender: "female",
};

function rowOf(exerciseId: string, substitutions: string[] = []): ExerciseRow {
  return {
    id: `row-${exerciseId}`,
    exerciseId,
    slot: "A",
    startSets: [],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions,
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function contentOf(title: string, rows: ExerciseRow[]): ProgramContent {
  const block = {
    id: "block-1",
    originId: "block-1",
    type: "foundation",
    weeks: 4,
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
        name: "Full body",
        warmUp: { items: [] },
        coolDown: { enabled: false, items: [] },
        rows,
      },
    ],
    cardioSessions: [],
  } as unknown as Block;

  return {
    header: { title, focus: "", personalNote: "" },
    plan: { blocks: [block] },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

const VERSION_ONE_CONTENT = contentOf("Version one", [
  rowOf("squat", [ARCHIVED_ID]),
]);
const VERSION_TWO_CONTENT = contentOf("Version two", [rowOf("bench")]);
const DRAFT_CONTENT = contentOf("Draft", [rowOf("deadlift")]);

const LIBRARY: LibraryExercise[] = [
  { id: "bench", archived: false },
  { id: "deadlift", archived: false },
  { id: ARCHIVED_ID, archived: true },
  { id: "row", archived: false },
  { id: "squat", archived: false },
] as LibraryExercise[];

function snapshotOf(
  number: number,
  status: ProgramVersionSnapshot["status"],
  content: ProgramContent,
): ProgramVersionSnapshot {
  const publishedAt: Record<number, Date> = {
    1: FIRST_PUBLISHED_AT,
    2: SECOND_PUBLISHED_AT,
  };

  return {
    number,
    status,
    content,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    publishedAt: status === "draft" ? null : publishedAt[number],
  };
}

const PROGRAM = Program.reconstitute({
  id: "program-1",
  clientId: CLIENT_ID,
  goal: "Build muscle",
  level: "intermediate",
  language: "ro",
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  dayOne: FIRST_PUBLISHED_AT,
  versions: [
    snapshotOf(1, "superseded", VERSION_ONE_CONTENT),
    snapshotOf(2, "published", VERSION_TWO_CONTENT),
    snapshotOf(3, "draft", DRAFT_CONTENT),
  ],
});

type Arrangement = {
  clients?: ClientIdentity[];
  coachingEnded?: boolean;
  programs?: Program[];
};

function readDocument(
  versionNumber: number | null,
  {
    clients = [ANA],
    coachingEnded = false,
    programs = [PROGRAM],
  }: Arrangement = {},
) {
  const readProgramDocumentUseCase = new ReadProgramDocumentUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    coachingEndedPort: { hasEnded: async () => coachingEnded },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
    },
    checkInWeekdayPort: { preferredWeekdayOf: async () => "fri" },
    libraryExercisesPort: {
      listFor: async (coachAccountId) =>
        coachAccountId === COACH_ID ? LIBRARY : [],
    },
    clockPort: { now: () => NOW },
  });

  return readProgramDocumentUseCase.execute({
    clientId: CLIENT_ID,
    coachAccountId: COACH_ID,
    versionNumber,
  });
}

async function documentOf(
  versionNumber: number,
  arrangement: Arrangement = {},
): Promise<VersionDocument> {
  const reading = await readDocument(versionNumber, arrangement);

  if (reading.status !== "document") {
    throw new Error(`expected a document, got ${reading.status}`);
  }

  return reading.document;
}

describe("ReadProgramDocumentUseCase", () => {
  it("answers unknown-client for a client that does not exist", async () => {
    // arrange
    const arrangement = { clients: [] };

    // act
    const reading = await readDocument(1, arrangement);

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
  });

  it.each([9, null])(
    "answers unavailable for the number %s",
    async (number) => {
      // arrange
      const versionNumber = number;

      // act
      const reading = await readDocument(versionNumber);

      // assert
      expect(reading).toEqual({ status: "unavailable", client: ANA });
    },
  );

  it("answers unavailable for a client with no program", async () => {
    // arrange
    const arrangement = { programs: [] };

    // act
    const reading = await readDocument(1, arrangement);

    // assert
    expect(reading).toEqual({ status: "unavailable", client: ANA });
  });

  it("answers draft for the draft's number, with nothing of its content", async () => {
    // arrange
    const versionNumber = 3;

    // act
    const reading = await readDocument(versionNumber);

    // assert
    expect(reading).toEqual({
      status: "draft",
      client: ANA,
      coachingEnded: false,
      versionNumber: 3,
    });
  });

  it("reads a superseded version with its own content and publication time", async () => {
    // arrange
    const versionNumber = 1;

    // act
    const reading = await readDocument(versionNumber);

    // assert
    expect(reading).toMatchObject({
      status: "document",
      client: ANA,
      document: {
        plan: {
          versionNumber: 1,
          publishedAt: FIRST_PUBLISHED_AT,
          dayOne: FIRST_PUBLISHED_AT,
        },
        content: VERSION_ONE_CONTENT,
        level: "intermediate",
        language: "ro",
        checkInWeekday: "fri",
        now: NOW,
      },
    });
  });

  it("reads a version of a client whose coaching has ended", async () => {
    // arrange
    const arrangement = { coachingEnded: true };

    // act
    const reading = await readDocument(2, arrangement);

    // assert
    expect(reading).toMatchObject({
      status: "document",
      document: { content: VERSION_TWO_CONTENT },
    });
  });

  it("gives only the exercises that version uses, with the library's archived mark", async () => {
    // arrange
    const versionNumber = 1;

    // act
    const document = await documentOf(versionNumber);

    // assert
    expect(document.libraryExercises.map(({ id }) => id).sort()).toEqual(
      [...ProgramExerciseIds.usedBy(document.content)].sort(),
    );
    expect(
      document.libraryExercises.find(({ id }) => id === ARCHIVED_ID)?.archived,
    ).toBe(true);
  });
});
