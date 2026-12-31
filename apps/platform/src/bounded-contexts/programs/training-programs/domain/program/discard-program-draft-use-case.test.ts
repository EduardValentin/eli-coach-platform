import { describe, expect, it } from "vitest";

import { withFilledLunch } from "~test-support/placed-nutrition";

import type { ClientIdentity } from "./client-identity-port";
import { DiscardProgramDraftUseCase } from "./discard-program-draft-use-case";
import type {
  ExerciseUsagePort,
  VersionExerciseUsage,
} from "./exercise-usage-port";
import type {
  NutritionUsagePort,
  VersionNutritionUsage,
} from "./nutrition-usage-port";
import { Program } from "./program";
import type { ProgramContent } from "./program-content";
import type { DraftProgramRemoval } from "./program-store-port";
import type { ProgramVersionSnapshot } from "./program-version";

const CREATED = new Date("2026-11-20T09:00:00.000Z");
const CLIENT_ID = "client-1";
const COACH_ACCOUNT_ID = "coach-account-1";

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
};

const CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

function version(
  number: number,
  status: ProgramVersionSnapshot["status"],
): ProgramVersionSnapshot {
  return {
    number,
    status,
    content: CONTENT,
    guideTexts: {},
    changeNote: "",
    createdAt: CREATED,
    updatedAt: CREATED,
    publishedAt: status === "draft" ? null : CREATED,
  };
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

type Arrangement = {
  clients?: readonly ClientIdentity[];
  programs?: readonly Program[];
  removal?: DraftProgramRemoval;
};

function discard({
  clients = [ANA],
  programs = [anasProgram([version(1, "draft")])],
  removal = "removed",
}: Arrangement = {}) {
  const removed: Program[] = [];
  const inMemoryExerciseUsageAdapter = new InMemoryExerciseUsageAdapter();
  const inMemoryNutritionUsageAdapter = new InMemoryNutritionUsageAdapter();
  const discardProgramDraftUseCase = new DiscardProgramDraftUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
      removeDraft: async (program) => {
        removed.push(program);

        return removal;
      },
    },
    exerciseUsagePort: inMemoryExerciseUsageAdapter,
    nutritionUsagePort: inMemoryNutritionUsageAdapter,
  });

  return {
    discardProgramDraftUseCase,
    removed,
    inMemoryExerciseUsageAdapter,
    inMemoryNutritionUsageAdapter,
  };
}

const COMMAND = { clientId: CLIENT_ID, coachAccountId: COACH_ACCOUNT_ID };

describe("DiscardProgramDraftUseCase", () => {
  it("removes her program with its version 1 draft and releases the exercises the draft used", async () => {
    // arrange
    const {
      discardProgramDraftUseCase,
      removed,
      inMemoryExerciseUsageAdapter,
    } = discard();

    // act
    const result = await discardProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "discarded", left: "nothing" });
    expect(removed.map((program) => program.id)).toEqual(["program-1"]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 1,
        exerciseIds: [],
      },
    ]);
  });

  it("removes only the draft of a later version, releases the exercises that draft used and answers that her published program is left", async () => {
    // arrange
    const {
      discardProgramDraftUseCase,
      removed,
      inMemoryExerciseUsageAdapter,
    } = discard({
      programs: [
        anasProgram([
          version(1, "superseded"),
          version(2, "published"),
          version(3, "draft"),
        ]),
      ],
    });

    // act
    const result = await discardProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "discarded", left: "published-program" });
    expect(removed.map((program) => program.id)).toEqual(["program-1"]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 3,
        exerciseIds: [],
      },
    ]);
  });

  it("releases the foods and recipes the draft placed, under the draft's version", async () => {
    // arrange
    const { discardProgramDraftUseCase, inMemoryNutritionUsageAdapter } =
      discard({
        programs: [
          anasProgram([
            version(1, "published"),
            { ...version(2, "draft"), content: withFilledLunch(CONTENT) },
          ]),
        ],
      });

    // act
    await discardProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(inMemoryNutritionUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 2,
        foodIds: [],
        recipeIds: [],
      },
    ]);
  });

  it.each([
    ["an unknown client", { clients: [] }, "unknown-client"],
    ["a client with no program", { programs: [] }, "no-program"],
    [
      "a program whose version 1 is published",
      { programs: [anasProgram([version(1, "published")])] },
      "not-a-draft",
    ],
    [
      "a program whose later version is published with no draft beside it",
      {
        programs: [
          anasProgram([version(1, "superseded"), version(2, "published")]),
        ],
      },
      "not-a-draft",
    ],
  ] as const)(
    "answers %s, removing and releasing nothing",
    async (_case, arrangement, status) => {
      // arrange
      const {
        discardProgramDraftUseCase,
        removed,
        inMemoryExerciseUsageAdapter,
        inMemoryNutritionUsageAdapter,
      } = discard(arrangement);

      // act
      const result = await discardProgramDraftUseCase.execute(COMMAND);

      // assert
      expect(result).toEqual({ status });
      expect(removed).toEqual([]);
      expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
      expect(inMemoryNutritionUsageAdapter.recorded).toEqual([]);
    },
  );

  it("answers not-a-draft and releases nothing when the draft was published before the removal", async () => {
    // arrange
    const {
      discardProgramDraftUseCase,
      inMemoryExerciseUsageAdapter,
      inMemoryNutritionUsageAdapter,
    } = discard({ removal: "not-a-draft" });

    // act
    const result = await discardProgramDraftUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "not-a-draft" });
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
    expect(inMemoryNutritionUsageAdapter.recorded).toEqual([]);
  });
});
