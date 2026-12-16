import { describe, expect, it } from "vitest";

import type { ClientIdentity } from "./client-identity-port";
import type { LibraryExercise } from "./library-exercise";
import { Program } from "./program";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import { ProgramExerciseIds } from "./program-exercise-ids";
import type { ProgramVersionSnapshot } from "./program-version";
import {
  ReadOwnProgramDocumentUseCase,
  type RequestedVersion,
} from "./read-own-program-document-use-case";

const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
const FIRST_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const SECOND_PUBLISHED_AT = new Date("2026-12-09T12:00:00.000Z");
const NOW = new Date("2026-12-16T08:00:00.000Z");
const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";
const OTHER_CLIENT_ID = "client-2";

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Pop",
  gender: "female",
};

const MARIA: ClientIdentity = {
  clientId: OTHER_CLIENT_ID,
  firstName: "Maria",
  lastName: "Ionescu",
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
  rowOf("squat", ["lunge"]),
]);
const VERSION_TWO_CONTENT = contentOf("Version two", [rowOf("bench")]);
const DRAFT_CONTENT = contentOf("Draft", [rowOf("deadlift")]);
const OTHER_CLIENT_CONTENT = contentOf("Maria's", [rowOf("press")]);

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

function programOf(
  clientId: string,
  versions: ProgramVersionSnapshot[],
): Program {
  return Program.reconstitute({
    id: `program-${clientId}`,
    clientId,
    goal: "Build muscle",
    level: "intermediate",
    language: "ro",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: versions.some(({ status }) => status !== "draft")
      ? FIRST_PUBLISHED_AT
      : null,
    versions,
  });
}

const PROGRAM = programOf(CLIENT_ID, [
  snapshotOf(1, "superseded", VERSION_ONE_CONTENT),
  snapshotOf(2, "published", VERSION_TWO_CONTENT),
  snapshotOf(3, "draft", DRAFT_CONTENT),
]);

const DRAFT_ONLY_PROGRAM = programOf(CLIENT_ID, [
  snapshotOf(1, "draft", DRAFT_CONTENT),
]);

const OTHER_CLIENT_PROGRAM = programOf(OTHER_CLIENT_ID, [
  snapshotOf(1, "published", OTHER_CLIENT_CONTENT),
]);

type Arrangement = {
  clientId?: string | null;
  programs?: Program[];
};

function readOwnDocument(
  requested: RequestedVersion,
  { clientId = CLIENT_ID, programs = [PROGRAM] }: Arrangement = {},
) {
  const libraryAskedFor: (readonly string[])[] = [];
  const readOwnProgramDocumentUseCase = new ReadOwnProgramDocumentUseCase({
    ownClientPort: {
      clientIdOf: async (authSubjectId) =>
        authSubjectId === AUTH_SUBJECT_ID ? clientId : null,
    },
    clientIdentityPort: {
      find: async (id) =>
        [ANA, MARIA].find((client) => client.clientId === id) ?? null,
    },
    programStorePort: {
      findByClientId: async (id) =>
        programs.find((program) => program.clientId === id) ?? null,
    },
    checkInWeekdayPort: { preferredWeekdayOf: async () => "fri" },
    libraryExercisesPort: {
      listUsedByProgram: async (exerciseIds) => {
        libraryAskedFor.push(exerciseIds);

        return exerciseIds.map(
          (id) => ({ id, archived: true }) as LibraryExercise,
        );
      },
    },
    clockPort: { now: () => NOW },
  });

  return {
    libraryAskedFor,
    reading: readOwnProgramDocumentUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      requested,
    }),
  };
}

describe("ReadOwnProgramDocumentUseCase", () => {
  it.each([
    { kind: "published" },
    { kind: "numbered", versionNumber: 1 },
    { kind: "malformed" },
  ] as const)(
    "answers awaiting for a client with no program, whatever she asked for",
    async (requested) => {
      // arrange
      const arrangement = { programs: [] };

      // act
      const { reading } = readOwnDocument(requested, arrangement);

      // assert
      expect(await reading).toEqual({ status: "awaiting" });
    },
  );

  it("answers awaiting for an account that is no client", async () => {
    // arrange
    const arrangement = { clientId: null };

    // act
    const { reading } = readOwnDocument({ kind: "published" }, arrangement);

    // assert
    expect(await reading).toEqual({ status: "awaiting" });
  });

  it("answers awaiting for a client the identities do not know", async () => {
    // arrange
    const arrangement = {
      clientId: "client-unnamed",
      programs: [
        programOf("client-unnamed", [
          snapshotOf(1, "published", VERSION_ONE_CONTENT),
        ]),
      ],
    };

    // act
    const { reading } = readOwnDocument({ kind: "published" }, arrangement);

    // assert
    expect(await reading).toEqual({ status: "awaiting" });
  });

  it("answers awaiting at the published version while only a draft exists", async () => {
    // arrange
    const arrangement = { programs: [DRAFT_ONLY_PROGRAM] };

    // act
    const { reading } = readOwnDocument({ kind: "published" }, arrangement);

    // assert
    expect(await reading).toEqual({ status: "awaiting" });
  });

  it.each([
    { kind: "numbered", versionNumber: 3 },
    { kind: "numbered", versionNumber: 9 },
    { kind: "malformed" },
  ] as const)(
    "answers unavailable for a draft's number, an unknown number and a malformed address",
    async (requested) => {
      // arrange
      const arrangement = { programs: [PROGRAM] };

      // act
      const { reading, libraryAskedFor } = readOwnDocument(
        requested,
        arrangement,
      );

      // assert
      expect(await reading).toEqual({ status: "unavailable" });
      expect(libraryAskedFor).toEqual([]);
    },
  );

  it("reads her published version when she asks for the published one", async () => {
    // arrange
    const requested = { kind: "published" } as const;

    // act
    const { reading } = readOwnDocument(requested);

    // assert
    expect(await reading).toMatchObject({
      status: "document",
      client: ANA,
      document: {
        plan: { versionNumber: 2, publishedAt: SECOND_PUBLISHED_AT },
        content: VERSION_TWO_CONTENT,
        level: "intermediate",
        language: "ro",
        checkInWeekday: "fri",
        now: NOW,
      },
    });
  });

  it("reads a superseded version by its number", async () => {
    // arrange
    const requested = { kind: "numbered", versionNumber: 1 } as const;

    // act
    const { reading } = readOwnDocument(requested);

    // assert
    expect(await reading).toMatchObject({
      status: "document",
      client: ANA,
      document: {
        plan: { versionNumber: 1, publishedAt: FIRST_PUBLISHED_AT },
        content: VERSION_ONE_CONTENT,
      },
    });
  });

  it("gives only that version's exercises, none marked archived", async () => {
    // arrange
    const requested = { kind: "numbered", versionNumber: 1 } as const;

    // act
    const { reading, libraryAskedFor } = readOwnDocument(requested);
    const result = await reading;

    // assert
    expect(libraryAskedFor).toEqual([
      ProgramExerciseIds.usedBy(VERSION_ONE_CONTENT),
    ]);
    expect(result).toMatchObject({
      status: "document",
      document: {
        libraryExercises: [
          { id: "squat", archived: false },
          { id: "lunge", archived: false },
        ],
      },
    });
  });

  it("reads her own program and never another client's", async () => {
    // arrange
    const arrangement = { programs: [OTHER_CLIENT_PROGRAM, PROGRAM] };

    // act
    const { reading } = readOwnDocument({ kind: "published" }, arrangement);

    // assert
    expect(await reading).toMatchObject({
      status: "document",
      client: ANA,
      document: { content: VERSION_TWO_CONTENT },
    });
  });
});
