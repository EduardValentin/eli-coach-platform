import { describe, expect, it } from "vitest";

import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type { ClientCoaching } from "./client-coaching-port";
import type { ClientIdentity } from "./client-identity-port";
import { Program } from "./program";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";
import { ReadProgramCardUseCase } from "./read-program-card-use-case";

const NOW = new Date("2026-11-20T09:00:00.000Z");
const CLIENT_ID = "client-1";

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
};

const ANAS_COACHING: ClientCoaching = {
  answers: {
    status: "approved",
    coachingFacts: {
      goal: "Build muscle",
      level: "beginner",
      trainingDays: 3,
      sessionMinutes: 60,
      equipment: ["Dumbbells"],
      trainingPlace: "Gym",
      limitations: "",
    },
  },
  equipmentOptions: [{ value: "Dumbbells", exclusive: false }],
  goalOptions: ["Build muscle"],
};

const CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

const ANAS_PROGRAM = Program.reconstitute({
  id: "program-1",
  clientId: CLIENT_ID,
  goal: "Build muscle",
  level: "beginner",
  language: "en",
  createdAt: NOW,
  updatedAt: NOW,
  dayOne: null,
  versions: [
    {
      number: 1,
      status: "draft",
      content: CONTENT,
      guideTexts: {},
      changeNote: "",
      createdAt: NOW,
      updatedAt: NOW,
      publishedAt: null,
    },
  ],
});

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const READ_AT = new Date("2026-12-11T08:00:00.000Z");

const ANAS_PUBLISHED_PROGRAM = Program.reconstitute({
  ...ANAS_PROGRAM.toSnapshot(),
  dayOne: PUBLISHED_AT,
  versions: [
    {
      number: 1,
      status: "published",
      content: CONTENT,
      guideTexts: {},
      changeNote: "",
      createdAt: NOW,
      updatedAt: PUBLISHED_AT,
      publishedAt: PUBLISHED_AT,
    },
  ],
});

const SQUAT_ROW: ExerciseRow = {
  id: "row-1",
  exerciseId: "squat",
  slot: "A",
  startSets: [],
  restSeconds: 60,
  lastSetTechnique: "none",
  substitutions: [],
  progression: { kind: "double" },
  cues: "",
  touched: [],
};

function hypertrophyWith(rows: ExerciseRow[]): ProgramContent {
  const hypertrophy: Block = {
    id: "block-1",
    originId: "block-1",
    type: "hypertrophy",
    weeks: 6,
    trainingDays: 2,
    calibrationWeek: false,
    introText: "",
    clientNote: "",
    split: { shape: "full-body", name: "", text: "" },
    targetMinutes: 60,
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
        name: "Upper",
        warmUp: { items: [] },
        coolDown: { enabled: false, items: [] },
        rows,
      },
    ],
    cardioSessions: [],
    dailySteps: 8000,
    missedDayNote: "",
  };

  return { ...CONTENT, plan: { blocks: [hypertrophy] } };
}

function anasProgramWith(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    ...ANAS_PUBLISHED_PROGRAM.toSnapshot(),
    versions,
  });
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
    createdAt: NOW,
    updatedAt: NOW,
    publishedAt: status === "draft" ? null : PUBLISHED_AT,
  };
}

const clockPort = { now: () => READ_AT };

const checkInWeekdayPort: CheckInWeekdayPort = {
  preferredWeekdayOf: async () => "thu",
};

type Arrangement = {
  clients?: ClientIdentity[];
  coachingEnded?: boolean;
  clientCoaching?: ClientCoaching;
  programs?: Program[];
};

function readCard({
  clients = [ANA],
  coachingEnded = false,
  clientCoaching = ANAS_COACHING,
  programs = [],
}: Arrangement = {}) {
  return new ReadProgramCardUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    coachingEndedPort: { hasEnded: async () => coachingEnded },
    clientCoachingPort: { find: async () => clientCoaching },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
    },
    checkInWeekdayPort,
    clockPort,
  });
}

describe("ReadProgramCardUseCase", () => {
  it("summarises her draft while she is in coaching", async () => {
    // arrange
    const readProgramCardUseCase = readCard({ programs: [ANAS_PROGRAM] });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "program",
      gender: "female",
      coachingEnded: false,
      draft: { versionNumber: 1, blocks: [], stillMissing: [] },
    });
  });

  it("answers the published version, day 1, the blocks, her check-in weekday and the clock's now once version 1 is published", async () => {
    // arrange
    const readProgramCardUseCase = readCard({
      programs: [ANAS_PUBLISHED_PROGRAM],
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "published",
      gender: "female",
      plan: {
        versionNumber: 1,
        publishedAt: PUBLISHED_AT,
        dayOne: PUBLISHED_AT,
        blocks: [],
      },
      checkInWeekday: "thu",
      now: READ_AT,
      coachingEnded: false,
      draftVersionNumber: null,
    });
  });

  it("summarises her draft once her coaching has ended, and says it has ended", async () => {
    // arrange
    const readProgramCardUseCase = readCard({
      coachingEnded: true,
      programs: [ANAS_PROGRAM],
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "program",
      gender: "female",
      coachingEnded: true,
      draft: { versionNumber: 1, blocks: [], stillMissing: [] },
    });
  });

  it("says her coaching has ended when she has no program, whether or not her answers were approved", async () => {
    // arrange
    const readProgramCardUseCase = readCard({
      clients: [{ ...ANA, gender: "male" }],
      coachingEnded: true,
      clientCoaching: { ...ANAS_COACHING, answers: { status: "not-approved" } },
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "coaching-ended", gender: "male" });
  });

  it("waits for her answers to be approved", async () => {
    // arrange
    const readProgramCardUseCase = readCard({
      clientCoaching: { ...ANAS_COACHING, answers: { status: "not-approved" } },
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "waiting", gender: "female" });
  });

  it("is ready to build for an approved client in coaching", async () => {
    // arrange
    const readProgramCardUseCase = readCard();

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "ready-to-build", gender: "female" });
  });

  it("knows no client it cannot find", async () => {
    // arrange
    const readProgramCardUseCase = readCard({ clients: [] });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
  });

  it("answers unknown-client without asking coaching or sales about someone clients does not know", async () => {
    // arrange
    const asked: string[] = [];
    const readProgramCardUseCase = new ReadProgramCardUseCase({
      clientIdentityPort: { find: async () => null },
      coachingEndedPort: {
        hasEnded: async () => {
          asked.push("sales");
          return false;
        },
      },
      clientCoachingPort: {
        find: async () => {
          asked.push("client profile");
          return ANAS_COACHING;
        },
      },
      programStorePort: { findByClientId: async () => null },
      checkInWeekdayPort,
      clockPort,
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
    expect(asked).toEqual([]);
  });

  it.each(["clients", "sales", "client profile", "programs"] as const)(
    "fails whole when %s cannot be read, rather than guess her state",
    async (owner) => {
      // arrange
      const failure = new Error(`${owner} unreachable`);
      const answerOf = <Answer>(
        asked: typeof owner,
        answer: Answer,
      ): Promise<Answer> =>
        asked === owner ? Promise.reject(failure) : Promise.resolve(answer);
      const readProgramCardUseCase = new ReadProgramCardUseCase({
        clientIdentityPort: { find: () => answerOf("clients", ANA) },
        coachingEndedPort: { hasEnded: () => answerOf("sales", false) },
        clientCoachingPort: {
          find: () => answerOf("client profile", ANAS_COACHING),
        },
        programStorePort: {
          findByClientId: () => answerOf("programs", null),
        },
        checkInWeekdayPort,
        clockPort,
      });

      // act
      const read = readProgramCardUseCase.execute({ clientId: CLIENT_ID });

      // assert
      await expect(read).rejects.toBe(failure);
    },
  );

  it("carries her coaching's end and the draft's number beside a published program", async () => {
    // arrange
    const readProgramCardUseCase = readCard({
      coachingEnded: true,
      programs: [
        anasProgramWith([
          versionOf(1, "published", CONTENT),
          versionOf(2, "draft", CONTENT),
        ]),
      ],
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      coachingEnded: true,
      draftVersionNumber: 2,
    });
  });

  it("reads the published version's filling while a later draft fills a block it left empty", async () => {
    // arrange
    const readProgramCardUseCase = readCard({
      programs: [
        anasProgramWith([
          versionOf(1, "published", hypertrophyWith([])),
          versionOf(2, "draft", hypertrophyWith([SQUAT_ROW])),
        ]),
      ],
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      plan: { blocks: [{ filled: false }] },
    });
  });

  it("reads the block as filled once the version that fills it is published", async () => {
    // arrange
    const readProgramCardUseCase = readCard({
      programs: [
        anasProgramWith([
          versionOf(1, "superseded", hypertrophyWith([])),
          versionOf(2, "published", hypertrophyWith([SQUAT_ROW])),
        ]),
      ],
    });

    // act
    const reading = await readProgramCardUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      plan: { blocks: [{ filled: true }] },
    });
  });
});
