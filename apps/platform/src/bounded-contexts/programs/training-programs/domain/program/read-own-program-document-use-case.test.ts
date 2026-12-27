import { describe, expect, it } from "vitest";

import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  SECOND_PUBLISHED_AT,
  contentOf,
  rowOf,
  snapshotOf,
} from "~test-support/version-documents";

import type { ClientIdentity } from "./client-identity-port";
import { DailyTargetsCalculation } from "./daily-targets";
import type { LibraryExercise } from "./library-exercise";
import { Program } from "./program";
import type { Nutrition } from "./program-content";
import { ProgramExerciseIds } from "./program-exercise-ids";
import {
  ReadOwnProgramDocumentUseCase,
  type RequestedVersion,
} from "./read-own-program-document-use-case";

const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";
const OTHER_CLIENT_ID = "client-2";

const DAILY_TARGETS = new DailyTargetsCalculation({
  weightKg: 70.6,
  heightCm: 180,
  ageYears: 34,
  gender: "female",
  activityLevel: "Active",
}).shown(undefined);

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

const VERSION_ONE_CONTENT = contentOf("Version one", [
  rowOf("squat", ["lunge"]),
]);
const VERSION_TWO_CONTENT = contentOf("Version two", [rowOf("bench")]);
const DRAFT_CONTENT = contentOf("Draft", [rowOf("deadlift")]);
const OTHER_CLIENT_CONTENT = contentOf("Maria's", [rowOf("press")]);

function programOf(
  clientId: string,
  versions: ReturnType<typeof snapshotOf>[],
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
    libraryExercisesPort: {
      listUsedByProgram: async (exerciseIds) => {
        libraryAskedFor.push(exerciseIds);

        return exerciseIds.map(
          (id) => ({ id, archived: true }) as LibraryExercise,
        );
      },
    },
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
      // act
      const { reading, libraryAskedFor } = readOwnDocument(requested);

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

  it.each([
    [{ kind: "published" }, VERSION_TWO_CONTENT],
    [{ kind: "numbered", versionNumber: 1 }, VERSION_ONE_CONTENT],
  ] as const)(
    "leaves the coach's daily targets out of the document, for the published version and an earlier one",
    async (requested, content) => {
      // arrange
      const nutrition: Nutrition = { dailyTargets: DAILY_TARGETS };
      const arrangement = {
        programs: [
          programOf(CLIENT_ID, [
            snapshotOf(1, "superseded", { ...VERSION_ONE_CONTENT, nutrition }),
            snapshotOf(2, "published", { ...VERSION_TWO_CONTENT, nutrition }),
          ]),
        ],
      };

      // act
      const { reading } = readOwnDocument(requested, arrangement);
      const result = await reading;

      // assert
      if (result.status !== "document") throw new Error("expected a document");
      expect(result.document.content).toStrictEqual(content);
      expect(result.document.content).not.toHaveProperty("nutrition");
    },
  );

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
