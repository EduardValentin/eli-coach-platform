import { describe, expect, it } from "vitest";

import type { ClientIdentity } from "./client-identity-port";
import { Program } from "./program";
import type { Block, ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";
import { ReadProgramPageUseCase } from "./read-program-page-use-case";
import type { BlockType, Weekday } from "./vocabulary";

const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const NOW = new Date("2026-12-11T08:00:00.000Z");
const CLIENT_ID = "client-1";

const JANE: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Jane",
  lastName: "Doe",
  gender: "female",
};

const CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: {
    blocks: [
      blockOf("block-1", "foundation", 4),
      blockOf("block-2", "hypertrophy", 6),
      blockOf("block-3", "deload", 1),
    ],
  },
  nutritionNotes: "",
  lifestyleNotes: "",
};

function blockOf(id: string, type: BlockType, weeks: number): Block {
  return {
    id,
    originId: id,
    type,
    weeks,
    trainingDays: 3,
    calibrationWeek: false,
    introText: "",
    clientNote: "",
    split: { shape: "full-body", name: "", text: "" },
    targetMinutes: 60,
    calendar: {
      mon: { kind: "rest" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
    sessions: [],
    cardioSessions: [],
    dailySteps: 8000,
    missedDayNote: "",
  };
}

function programWith(
  versions: ProgramVersionSnapshot[],
  dayOne: Date | null,
): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne,
    versions,
  });
}

const DRAFT_PROGRAM = programWith(
  [
    {
      number: 1,
      status: "draft",
      content: CONTENT,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      publishedAt: null,
    },
  ],
  null,
);

const PUBLISHED_PROGRAM = programWith(
  [
    {
      number: 1,
      status: "published",
      content: CONTENT,
      createdAt: CREATED_AT,
      updatedAt: PUBLISHED_AT,
      publishedAt: PUBLISHED_AT,
    },
  ],
  PUBLISHED_AT,
);

type Arrangement = {
  clients?: ClientIdentity[];
  coachingEnded?: boolean;
  programs?: Program[];
  checkInWeekday?: Weekday | null;
};

function readPage({
  clients = [JANE],
  coachingEnded = false,
  programs = [],
  checkInWeekday = null,
}: Arrangement = {}) {
  const weekdaysAskedFor: string[] = [];
  const readProgramPageUseCase = new ReadProgramPageUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    coachingEndedPort: { hasEnded: async () => coachingEnded },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
    },
    checkInWeekdayPort: {
      preferredWeekdayOf: async (clientId) => {
        weekdaysAskedFor.push(clientId);

        return checkInWeekday;
      },
    },
    clockPort: { now: () => NOW },
  });

  return { readProgramPageUseCase, weekdaysAskedFor };
}

describe("ReadProgramPageUseCase", () => {
  it("answers an unknown client for a client id it does not know", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({ clients: [] });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
  });

  it("answers no program for a known client who has none", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage();

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({ status: "no-program" });
  });

  it("answers who she is and her draft's number before the first publication", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({ programs: [DRAFT_PROGRAM] });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "draft",
      client: JANE,
      coachingEnded: false,
      versionNumber: 1,
    });
  });

  it("says her coaching has ended beside her draft once it has", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      coachingEnded: true,
      programs: [DRAFT_PROGRAM],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toMatchObject({ status: "draft", coachingEnded: true });
  });

  it("answers the published version, day 1, the blocks in plan order, her check-in weekday and the clock's now once published", async () => {
    // arrange
    const { readProgramPageUseCase, weekdaysAskedFor } = readPage({
      programs: [PUBLISHED_PROGRAM],
      checkInWeekday: "fri",
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "published",
      client: JANE,
      plan: {
        versionNumber: 1,
        publishedAt: PUBLISHED_AT,
        dayOne: PUBLISHED_AT,
        blocks: [
          { id: "block-1", type: "foundation", weeks: 4 },
          { id: "block-2", type: "hypertrophy", weeks: 6 },
          { id: "block-3", type: "deload", weeks: 1 },
        ],
      },
      checkInWeekday: "fri",
      now: NOW,
    });
    expect(weekdaysAskedFor).toEqual([CLIENT_ID]);
  });

  it("answers no check-in weekday when she prefers none, leaving the default to the calendar", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      programs: [PUBLISHED_PROGRAM],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      checkInWeekday: null,
    });
  });
});
