import { describe, expect, it, vi } from "vitest";

import { withFilledLunch } from "~test-support/placed-nutrition";

import type { ClientIdentity } from "./client-identity-port";
import type {
  ExerciseUsagePort,
  VersionExerciseUsage,
} from "./exercise-usage-port";
import type { LibraryExercise } from "./library-exercise";
import type {
  NutritionUsagePort,
  VersionNutritionUsage,
} from "./nutrition-usage-port";
import { Program } from "./program";
import type { ExerciseRow, ProgramContent } from "./program-content";
import { ProgramSuggestions } from "./program-suggestions";
import type { DraftSaveOutcome, DraftWrite } from "./program-store-port";
import type { ProgramVersionSnapshot } from "./program-version";
import { SaveProgramDraftUseCase } from "./save-program-draft-use-case";

const CREATED = new Date("2026-11-20T09:00:00.000Z");
const NOW = new Date("2026-11-21T10:30:00.000Z");
const CLIENT_ID = "client-1";
const COACH_ACCOUNT_ID = "coach-account-1";

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
};

const EMPTY_CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

const EDITED_CONTENT: ProgramContent = {
  ...EMPTY_CONTENT,
  header: { title: "Strong spring", focus: "", personalNote: "" },
};

const DRAFT_VERSION: ProgramVersionSnapshot = {
  number: 1,
  status: "draft",
  content: EMPTY_CONTENT,
  guideTexts: {},
  changeNote: "",
  createdAt: CREATED,
  updatedAt: CREATED,
  publishedAt: null,
};

function libraryExercise(
  id: string,
  overrides: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name: id,
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: "",
    videoPath: null,
    archived: false,
    ...overrides,
  };
}

const HER_LIBRARY: LibraryExercise[] = [
  libraryExercise("bike", { type: "cardio", unit: "time" }),
  libraryExercise("squat"),
  libraryExercise("lunge", { archived: true }),
  libraryExercise("hips", { type: "mobility", unit: "time" }),
  libraryExercise("pigeon", { type: "stretching", unit: "time" }),
];

function row(exerciseId: string, substitutions: string[]): ExerciseRow {
  return {
    id: `row-${exerciseId}`,
    exerciseId,
    slot: "C",
    startSets: [
      {
        id: `row-${exerciseId}-set-1`,
        kind: "working",
        start: { reps: { min: 8, max: 10 }, rir: 2 },
      },
    ],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions,
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function filledContent(): ProgramContent {
  let next = 0;
  const suggested = new ProgramSuggestions({
    libraryExercises: [HER_LIBRARY[0]],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    level: "beginner",
    trainingDays: 3,
    sessionMinutes: 60,
    language: "en",
    dailySteps: 6000,
    splitShape: "full-body",
  });
  const [first, ...others] = suggested.plan.blocks;
  const [session, ...sessions] = first.sessions;

  return {
    ...suggested,
    plan: {
      blocks: [
        {
          ...first,
          sessions: [
            {
              ...session,
              rows: [row("squat", ["lunge"])],
              warmUp: {
                items: [{ id: "w1", exerciseId: "hips", sets: 1, seconds: 45 }],
              },
              coolDown: {
                enabled: false,
                items: [{ id: "c1", exerciseId: "pigeon", seconds: 30 }],
              },
            },
            ...sessions,
          ],
        },
        ...others,
      ],
    },
  };
}

class InMemoryNutritionUsageAdapter implements NutritionUsagePort {
  readonly recorded: VersionNutritionUsage[] = [];

  async recordVersionUsage(usage: VersionNutritionUsage): Promise<void> {
    this.recorded.push(usage);
  }
}

class InMemoryExerciseUsageAdapter implements ExerciseUsagePort {
  readonly recorded: VersionExerciseUsage[] = [];

  async recordVersionUsage(usage: VersionExerciseUsage): Promise<void> {
    this.recorded.push(usage);
  }
}

function anasProgram(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED,
    updatedAt: CREATED,
    dayOne: null,
    versions,
  });
}

type Arrangement = {
  clients?: ClientIdentity[];
  programs?: Program[];
  storeOutcome?: DraftSaveOutcome;
  libraryExercises?: LibraryExercise[];
  ownedFoodIds?: string[];
  ownedRecipeIds?: string[];
};

function saveDraft({
  clients = [ANA],
  programs = [anasProgram([DRAFT_VERSION])],
  storeOutcome = "saved",
  libraryExercises = HER_LIBRARY,
  ownedFoodIds = ["banana", "oats"],
  ownedRecipeIds = ["porridge"],
}: Arrangement = {}) {
  const writes: DraftWrite[] = [];
  const libraryExercisesPort = {
    listFor: vi.fn(async () => libraryExercises),
    listUsedByProgram: vi.fn(async () => []),
  };
  const inMemoryExerciseUsageAdapter = new InMemoryExerciseUsageAdapter();
  const inMemoryNutritionUsageAdapter = new InMemoryNutritionUsageAdapter();
  const saveProgramDraftUseCase = new SaveProgramDraftUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
      saveDraft: async (write) => {
        writes.push(write);

        return storeOutcome;
      },
    },
    libraryExercisesPort,
    placeableNutritionPort: {
      ownsAll: async ({ coachAccountId, foodIds, recipeIds }) =>
        coachAccountId === COACH_ACCOUNT_ID &&
        foodIds.every((id) => ownedFoodIds.includes(id)) &&
        recipeIds.every((id) => ownedRecipeIds.includes(id)),
    },
    exerciseUsagePort: inMemoryExerciseUsageAdapter,
    nutritionUsagePort: inMemoryNutritionUsageAdapter,
    clockPort: { now: () => NOW },
  });

  return {
    saveProgramDraftUseCase,
    writes,
    libraryExercisesPort,
    inMemoryExerciseUsageAdapter,
    inMemoryNutritionUsageAdapter,
  };
}

const COMMAND = {
  coachAccountId: COACH_ACCOUNT_ID,
  clientId: CLIENT_ID,
  content: EDITED_CONTENT,
  guideTexts: {},
  changeNote: "",
  level: "intermediate",
  language: "ro",
  expectedUpdatedAt: CREATED,
} as const;

describe("SaveProgramDraftUseCase", () => {
  it("saves the draft with its level and language while the copy is the stored one, and answers when it was saved", async () => {
    // arrange
    const { saveProgramDraftUseCase, writes } = saveDraft();

    // act
    const result = await saveProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({
      status: "saved",
      updatedAt: NOW,
      versionNumber: 1,
    });
    expect(writes).toHaveLength(1);
    expect(writes[0].expectedUpdatedAt).toEqual(CREATED);
    expect(writes[0].program.toSnapshot()).toMatchObject({
      level: "intermediate",
      language: "ro",
      updatedAt: NOW,
      dayOne: null,
      versions: [{ number: 1, content: EDITED_CONTENT, updatedAt: NOW }],
    });
  });

  it("answers the draft's own version number when an earlier version is published", async () => {
    // arrange
    const { saveProgramDraftUseCase } = saveDraft({
      programs: [
        anasProgram([
          { ...DRAFT_VERSION, status: "published", publishedAt: CREATED },
          { ...DRAFT_VERSION, number: 2 },
        ]),
      ],
    });

    // act
    const result = await saveProgramDraftUseCase.execute({
      ...COMMAND,
      level: "beginner",
      language: "en",
    });

    // assert
    expect(result).toEqual({
      status: "saved",
      updatedAt: NOW,
      versionNumber: 2,
    });
  });

  it("answers that the draft changed elsewhere when the store holds a newer copy, recording nothing", async () => {
    // arrange
    const {
      saveProgramDraftUseCase,
      inMemoryExerciseUsageAdapter,
      inMemoryNutritionUsageAdapter,
    } = saveDraft({ storeOutcome: "changed-elsewhere" });

    // act
    const result = await saveProgramDraftUseCase.execute({
      ...COMMAND,
      content: filledContent(),
    });

    // assert
    expect(result).toEqual({ status: "changed-elsewhere" });
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
    expect(inMemoryNutritionUsageAdapter.recorded).toEqual([]);
  });

  it("records, for the coach, every exercise the saved draft uses under its version number, archived ones of hers included", async () => {
    // arrange
    const {
      saveProgramDraftUseCase,
      libraryExercisesPort,
      inMemoryExerciseUsageAdapter,
    } = saveDraft();

    // act
    const result = await saveProgramDraftUseCase.execute({
      ...COMMAND,
      content: filledContent(),
    });

    // assert
    expect(result).toEqual({
      status: "saved",
      updatedAt: NOW,
      versionNumber: 1,
    });
    expect(libraryExercisesPort.listFor).toHaveBeenCalledWith(COACH_ACCOUNT_ID);
    expect(inMemoryExerciseUsageAdapter.recorded).toHaveLength(1);
    expect(inMemoryExerciseUsageAdapter.recorded[0]).toMatchObject({
      coachAccountId: COACH_ACCOUNT_ID,
      programId: "program-1",
      versionNumber: 1,
    });
    expect(
      [...inMemoryExerciseUsageAdapter.recorded[0].exerciseIds].sort(),
    ).toEqual(["bike", "hips", "lunge", "pigeon", "squat"]);
  });

  it("records an empty set when the saved draft uses no exercise any more", async () => {
    // arrange
    const { saveProgramDraftUseCase, inMemoryExerciseUsageAdapter } =
      saveDraft();

    // act
    await saveProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 1,
        exerciseIds: [],
      },
    ]);
  });

  it.each([
    [
      "a switched-off cool-down's exercise outside her library",
      HER_LIBRARY.slice(0, 4),
    ],
    [
      "a substitution outside her library",
      HER_LIBRARY.filter(({ id }) => id !== "lunge"),
    ],
  ])(
    "refuses content naming %s as not well formed, writing and recording nothing",
    async (_case, libraryExercises) => {
      // arrange
      const { saveProgramDraftUseCase, writes, inMemoryExerciseUsageAdapter } =
        saveDraft({
          libraryExercises,
        });

      // act
      const result = await saveProgramDraftUseCase.execute({
        ...COMMAND,
        content: filledContent(),
      });

      // assert
      expect(result).toEqual({ status: "not-well-formed" });
      expect(writes).toEqual([]);
      expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
    },
  );

  it("records, for the coach, the foods and recipes the saved draft places, a placed recipe's ingredients included", async () => {
    // arrange
    const { saveProgramDraftUseCase, writes, inMemoryNutritionUsageAdapter } =
      saveDraft();
    const content = withFilledLunch(EDITED_CONTENT);

    // act
    const result = await saveProgramDraftUseCase.execute({
      ...COMMAND,
      content,
    });

    // assert
    expect(result).toMatchObject({ status: "saved" });
    expect(writes.map(({ program }) => program.draft()?.content)).toEqual([
      content,
    ]);
    expect(inMemoryNutritionUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 1,
        foodIds: ["banana", "oats"],
        recipeIds: ["porridge"],
      },
    ]);
  });

  it("records no food and no recipe when the saved draft has no filled meal", async () => {
    // arrange
    const { saveProgramDraftUseCase, inMemoryNutritionUsageAdapter } =
      saveDraft();

    // act
    await saveProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(inMemoryNutritionUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 1,
        foodIds: [],
        recipeIds: [],
      },
    ]);
  });

  it.each([
    ["a placed food", { ownedFoodIds: ["oats"] }],
    ["a placed recipe's ingredient", { ownedFoodIds: ["banana"] }],
    ["a placed recipe", { ownedRecipeIds: [] }],
  ])(
    "refuses content naming %s she does not own as not well formed, writing and recording nothing",
    async (_case, owned) => {
      // arrange
      const {
        saveProgramDraftUseCase,
        writes,
        inMemoryExerciseUsageAdapter,
        inMemoryNutritionUsageAdapter,
      } = saveDraft(owned);

      // act
      const result = await saveProgramDraftUseCase.execute({
        ...COMMAND,
        content: withFilledLunch(EDITED_CONTENT),
      });

      // assert
      expect(result).toEqual({ status: "not-well-formed" });
      expect(writes).toEqual([]);
      expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
      expect(inMemoryNutritionUsageAdapter.recorded).toEqual([]);
    },
  );

  it("fails whole when the library cannot record what the saved draft uses, so the unit of work rolls the save back", async () => {
    // arrange
    const failure = new Error("usage refused");
    const { saveProgramDraftUseCase, inMemoryExerciseUsageAdapter } =
      saveDraft();
    vi.spyOn(
      inMemoryExerciseUsageAdapter,
      "recordVersionUsage",
    ).mockRejectedValue(failure);

    // act
    const saved = saveProgramDraftUseCase.execute({
      ...COMMAND,
      content: filledContent(),
    });

    // assert
    await expect(saved).rejects.toBe(failure);
  });

  it("refuses a program that holds no draft and writes nothing", async () => {
    // arrange
    const { saveProgramDraftUseCase, writes, inMemoryExerciseUsageAdapter } =
      saveDraft({
        programs: [anasProgram([{ ...DRAFT_VERSION, status: "published" }])],
      });

    // act
    const result = await saveProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "not-a-draft" });
    expect(writes).toEqual([]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
  });

  it("refuses content that is not well formed and writes nothing", async () => {
    // arrange
    const { saveProgramDraftUseCase, writes, inMemoryExerciseUsageAdapter } =
      saveDraft();
    const twoWeekDeload: ProgramContent = {
      ...EDITED_CONTENT,
      plan: {
        blocks: [
          {
            id: "block-1",
            originId: "block-1",
            type: "deload",
            weeks: 2,
            trainingDays: 2,
            calibrationWeek: false,
            introText: "",
            clientNote: "",
            split: { shape: "full-body", name: "", text: "" },
            targetMinutes: 45,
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
            dailySteps: 6000,
            missedDayNote: "",
          },
        ],
      },
    };

    // act
    const result = await saveProgramDraftUseCase.execute({
      ...COMMAND,
      content: twoWeekDeload,
    });

    // assert
    expect(result).toEqual({ status: "not-well-formed" });
    expect(writes).toEqual([]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
  });

  it("says she has no program yet", async () => {
    // arrange
    const { saveProgramDraftUseCase, writes, inMemoryExerciseUsageAdapter } =
      saveDraft({
        programs: [],
      });

    // act
    const result = await saveProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "no-program" });
    expect(writes).toEqual([]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
  });

  it("does not know a client no one paid for", async () => {
    // arrange
    const { saveProgramDraftUseCase, writes, inMemoryExerciseUsageAdapter } =
      saveDraft({
        clients: [],
      });

    // act
    const result = await saveProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "unknown-client" });
    expect(writes).toEqual([]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
  });
});
