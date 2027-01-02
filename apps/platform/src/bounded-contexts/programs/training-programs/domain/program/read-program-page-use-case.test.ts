import { describe, expect, it } from "vitest";

import type { ClientCoaching } from "./client-coaching-port";
import type { ClientIdentity } from "./client-identity-port";
import { NO_CALORIE_CHANGES } from "./cycle-phase-targets";
import type { LibraryExercise } from "./library-exercise";
import { Program } from "./program";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";
import { ReadProgramPageUseCase } from "./read-program-page-use-case";
import type { BlockType } from "./vocabulary";

const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const NOW = new Date("2026-12-11T08:00:00.000Z");
const CLIENT_ID = "client-1";
const COACH_ID = "coach-1";

const JANE: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Jane",
  lastName: "Doe",
  gender: "female",
};

const JANES_COACHING: ClientCoaching = {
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

const UNAPPROVED_COACHING: ClientCoaching = {
  ...JANES_COACHING,
  answers: { status: "not-approved" },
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

const FILLED_ROW: ExerciseRow = {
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

const FILLED_FIRST_BLOCK: Block = {
  ...blockOf("block-1", "foundation", 4),
  calibrationWeek: true,
  introText: "Start easy.",
  calendar: {
    ...blockOf("block-1", "foundation", 4).calendar,
    mon: { kind: "session", sessionId: "session-1" },
  },
  sessions: [
    {
      id: "session-1",
      originId: "session-1",
      name: "Full body",
      warmUp: { items: [] },
      coolDown: { enabled: false, items: [] },
      rows: [FILLED_ROW],
    },
  ],
};

const READABLE_CONTENT: ProgramContent = {
  ...CONTENT,
  plan: {
    blocks: [
      FILLED_FIRST_BLOCK,
      blockOf("block-2", "hypertrophy", 6),
      blockOf("block-3", "deload", 1),
    ],
  },
  nutritionNotes: "Eat protein.",
};

const LIBRARY_EXERCISE = { id: "squat" } as LibraryExercise;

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
      guideTexts: {},
      changeNote: "",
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
      content: READABLE_CONTENT,
      guideTexts: { warmUp: "Mine" },
      changeNote: "",
      createdAt: CREATED_AT,
      updatedAt: PUBLISHED_AT,
      publishedAt: PUBLISHED_AT,
    },
  ],
  PUBLISHED_AT,
);

const SECOND_PUBLISHED_AT = new Date("2026-12-09T12:00:00.000Z");

const PUBLISHED_AT_OF_VERSION: Record<number, Date> = {
  1: PUBLISHED_AT,
  2: SECOND_PUBLISHED_AT,
};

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
    publishedAt: status === "draft" ? null : PUBLISHED_AT_OF_VERSION[number],
  };
}

function hypertrophyWith(rows: ExerciseRow[]): ProgramContent {
  const hypertrophy = blockOf("block-2", "hypertrophy", 6);

  return {
    ...READABLE_CONTENT,
    plan: {
      blocks: [
        FILLED_FIRST_BLOCK,
        {
          ...hypertrophy,
          calendar: {
            ...hypertrophy.calendar,
            mon: { kind: "session", sessionId: "session-2" },
          },
          sessions: [
            {
              id: "session-2",
              originId: "session-2",
              name: "Upper",
              warmUp: { items: [] },
              coolDown: { enabled: false, items: [] },
              rows,
            },
          ],
        },
        blockOf("block-3", "deload", 1),
      ],
    },
  };
}

const UNFILLED_HYPERTROPHY = hypertrophyWith([]);
const FILLED_HYPERTROPHY = hypertrophyWith([FILLED_ROW]);

type Arrangement = {
  clients?: ClientIdentity[];
  coachingEnded?: boolean;
  clientCoaching?: ClientCoaching;
  programs?: Program[];
  library?: Record<string, LibraryExercise[]>;
};

function readPage({
  clients = [JANE],
  coachingEnded = false,
  clientCoaching = JANES_COACHING,
  programs = [],
  library = { [COACH_ID]: [LIBRARY_EXERCISE] },
}: Arrangement = {}) {
  const libraryAskedFor: string[] = [];
  const readProgramPageUseCase = new ReadProgramPageUseCase({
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
    libraryExercisesPort: {
      listFor: async (coachAccountId) => {
        libraryAskedFor.push(coachAccountId);

        return library[coachAccountId] ?? [];
      },
      listUsedByProgram: async () => [],
    },
    clockPort: { now: () => NOW },
  });

  return { readProgramPageUseCase, libraryAskedFor };
}

describe("ReadProgramPageUseCase", () => {
  it("answers an unknown client for a client id it does not know", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({ clients: [] });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
  });

  it("answers she has no program and waits for her answers to be approved", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      clientCoaching: UNAPPROVED_COACHING,
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "no-program",
      client: JANE,
      standing: "waiting",
    });
  });

  it("answers she has no program and one can be built once her answers are approved", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage();

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "no-program",
      client: JANE,
      standing: "ready-to-build",
    });
  });

  it("answers she has no program and her coaching has ended once it has", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({ coachingEnded: true });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "no-program",
      client: JANE,
      standing: "coaching-ended",
    });
  });

  it("answers her coaching has ended, not that she waits, when it ended before her answers were approved", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      coachingEnded: true,
      clientCoaching: UNAPPROVED_COACHING,
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "no-program",
      client: JANE,
      standing: "coaching-ended",
    });
  });

  it("answers who she is and her draft's number before the first publication", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({ programs: [DRAFT_PROGRAM] });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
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
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toMatchObject({ status: "draft", coachingEnded: true });
  });

  it("answers the published version, day 1, the blocks in plan order and the clock's now once published", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      programs: [PUBLISHED_PROGRAM],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toEqual({
      status: "published",
      client: JANE,
      coachingEnded: false,
      plan: {
        versionNumber: 1,
        publishedAt: PUBLISHED_AT,
        dayOne: PUBLISHED_AT,
        blocks: [
          {
            id: "block-1",
            type: "foundation",
            weeks: 4,
            written: true,
            filled: true,
          },
          {
            id: "block-2",
            type: "hypertrophy",
            weeks: 6,
            written: false,
            filled: true,
          },
          {
            id: "block-3",
            type: "deload",
            weeks: 1,
            written: false,
            filled: true,
          },
        ],
      },
      content: READABLE_CONTENT,
      guideTexts: { warmUp: "Mine" },
      level: "beginner",
      language: "en",
      libraryExercises: [LIBRARY_EXERCISE],
      now: NOW,
      versions: [
        {
          number: 1,
          status: "published",
          publishedAt: PUBLISHED_AT,
          changeNote: "",
        },
      ],
      draftVersionNumber: null,
      nutrition: [
        {
          versionNumber: 1,
          swaps: [],
          nutrition: {
            targets: null,
            phaseCalorieChanges: NO_CALORIE_CHANGES,
            cycle: null,
            mealWeek: {
              mon: [],
              tue: [],
              wed: [],
              thu: [],
              fri: [],
              sat: [],
              sun: [],
            },
            phaseExtras: {
              menstrual: [],
              follicular: [],
              ovulatory: [],
              luteal: [],
            },
            notes: "Eat protein.",
          },
        },
      ],
    });
  });

  it("carries the nutrition of her superseded and published versions, and never the draft's", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      programs: [
        programWith(
          [
            versionOf(1, "superseded", READABLE_CONTENT),
            versionOf(2, "published", {
              ...READABLE_CONTENT,
              nutritionNotes: "Eat more protein.",
            }),
            versionOf(3, "draft", {
              ...READABLE_CONTENT,
              nutritionNotes: "Drafted notes.",
            }),
          ],
          PUBLISHED_AT,
        ),
      ],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      nutrition: [
        { versionNumber: 1, nutrition: { notes: "Eat protein." }, swaps: [] },
        {
          versionNumber: 2,
          nutrition: { notes: "Eat more protein." },
          swaps: [],
        },
      ],
    });
  });

  it("asks the library for the reading coach's account only", async () => {
    // arrange
    const { readProgramPageUseCase, libraryAskedFor } = readPage({
      programs: [PUBLISHED_PROGRAM],
      library: {
        [COACH_ID]: [LIBRARY_EXERCISE],
        "coach-2": [{ id: "other" } as LibraryExercise],
      },
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(libraryAskedFor).toEqual([COACH_ID]);
    expect(reading).toMatchObject({ libraryExercises: [LIBRARY_EXERCISE] });
  });

  it("says her coaching has ended beside her published program once it has", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      coachingEnded: true,
      programs: [PUBLISHED_PROGRAM],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toMatchObject({ status: "published", coachingEnded: true });
  });

  it("does not ask the library for a draft or an unknown client", async () => {
    // arrange
    const draft = readPage({ programs: [DRAFT_PROGRAM] });
    const unknown = readPage({ clients: [] });
    const none = readPage();

    // act
    for (const { readProgramPageUseCase } of [draft, unknown, none]) {
      await readProgramPageUseCase.execute({
        clientId: CLIENT_ID,
        coachAccountId: COACH_ID,
      });
    }

    // assert
    expect(draft.libraryAskedFor).toEqual([]);
    expect(unknown.libraryAskedFor).toEqual([]);
    expect(none.libraryAskedFor).toEqual([]);
  });

  it("lists her versions in ascending order and names the draft's number", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      programs: [
        programWith(
          [
            {
              ...versionOf(3, "draft", READABLE_CONTENT),
              changeNote: "Deload moved a week earlier.",
            },
            versionOf(1, "superseded", READABLE_CONTENT),
            versionOf(2, "published", READABLE_CONTENT),
          ],
          PUBLISHED_AT,
        ),
      ],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      versions: [
        {
          number: 1,
          status: "superseded",
          publishedAt: PUBLISHED_AT,
          changeNote: "",
        },
        {
          number: 2,
          status: "published",
          publishedAt: SECOND_PUBLISHED_AT,
          changeNote: "",
        },
        {
          number: 3,
          status: "draft",
          publishedAt: null,
          changeNote: "Deload moved a week earlier.",
        },
      ],
      draftVersionNumber: 3,
    });
  });

  it("reads the published version's filling while a later draft fills a block it left empty", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      programs: [
        programWith(
          [
            versionOf(1, "published", UNFILLED_HYPERTROPHY),
            versionOf(2, "draft", FILLED_HYPERTROPHY),
          ],
          PUBLISHED_AT,
        ),
      ],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      plan: { blocks: [{ filled: true }, { filled: false }, { filled: true }] },
    });
  });

  it("reads the block as filled once the version that fills it is published", async () => {
    // arrange
    const { readProgramPageUseCase } = readPage({
      programs: [
        programWith(
          [
            versionOf(1, "superseded", UNFILLED_HYPERTROPHY),
            versionOf(2, "published", FILLED_HYPERTROPHY),
          ],
          PUBLISHED_AT,
        ),
      ],
    });

    // act
    const reading = await readProgramPageUseCase.execute({
      clientId: CLIENT_ID,
      coachAccountId: COACH_ID,
    });

    // assert
    expect(reading).toMatchObject({
      status: "published",
      plan: { blocks: [{ filled: true }, { filled: true }, { filled: true }] },
    });
  });
});
