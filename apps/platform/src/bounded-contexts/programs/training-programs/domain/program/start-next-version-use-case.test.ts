import { describe, expect, it } from "vitest";

import { withFilledLunch } from "~test-support/placed-nutrition";

import type { ClientIdentity } from "./client-identity-port";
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
import type { ProgramVersionSnapshot } from "./program-version";
import { StartNextVersionUseCase } from "./start-next-version-use-case";

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const NOW = new Date("2026-12-16T12:00:00.000Z");
const CLIENT_ID = "client-1";
const COACH_ACCOUNT_ID = "coach-account-1";

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
};

const CONTENT: ProgramContent = {
  header: { title: "Strong start", focus: "", personalNote: "" },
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
    createdAt: PUBLISHED_AT,
    updatedAt: PUBLISHED_AT,
    publishedAt: status === "draft" ? null : PUBLISHED_AT,
  };
}

function anasProgram(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: PUBLISHED_AT,
    updatedAt: PUBLISHED_AT,
    dayOne: PUBLISHED_AT,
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
  coachingEnded?: boolean;
  addition?: "added" | "draft-exists";
};

function startNextVersion({
  clients = [ANA],
  programs = [anasProgram([version(1, "published")])],
  coachingEnded = false,
  addition = "added",
}: Arrangement = {}) {
  const added: Program[] = [];
  const inMemoryExerciseUsageAdapter = new InMemoryExerciseUsageAdapter();
  const inMemoryNutritionUsageAdapter = new InMemoryNutritionUsageAdapter();
  const startNextVersionUseCase = new StartNextVersionUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    coachingEndedPort: { hasEnded: async () => coachingEnded },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
      addDraft: async (program) => {
        added.push(program);

        return addition;
      },
    },
    exerciseUsagePort: inMemoryExerciseUsageAdapter,
    nutritionUsagePort: inMemoryNutritionUsageAdapter,
    clockPort: { now: () => NOW },
  });

  return {
    startNextVersionUseCase,
    added,
    inMemoryExerciseUsageAdapter,
    inMemoryNutritionUsageAdapter,
  };
}

const COMMAND = { clientId: CLIENT_ID, coachAccountId: COACH_ACCOUNT_ID };

describe("StartNextVersionUseCase", () => {
  it("adds a draft of the next number holding the published content and records the exercises it uses once", async () => {
    // arrange
    const { startNextVersionUseCase, added, inMemoryExerciseUsageAdapter } =
      startNextVersion();

    // act
    const result = await startNextVersionUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "started" });
    expect(added.map((program) => program.draft())).toEqual([
      {
        versionNumber: 2,
        content: CONTENT,
        guideTexts: {},
        changeNote: "",
        updatedAt: NOW,
      },
    ]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 2,
        exerciseIds: [],
      },
    ]);
  });

  it("carries the published version's filled meals into the draft and records what they place under its number", async () => {
    // arrange
    const content = withFilledLunch(CONTENT);
    const { startNextVersionUseCase, added, inMemoryNutritionUsageAdapter } =
      startNextVersion({
        programs: [anasProgram([{ ...version(1, "published"), content }])],
      });

    // act
    await startNextVersionUseCase.execute(COMMAND);

    // assert
    expect(added.map((program) => program.draft()?.content)).toEqual([content]);
    expect(inMemoryNutritionUsageAdapter.recorded).toEqual([
      {
        coachAccountId: COACH_ACCOUNT_ID,
        programId: "program-1",
        versionNumber: 2,
        foodIds: ["banana", "oats"],
        recipeIds: ["porridge"],
      },
    ]);
  });

  it.each([
    [
      "a later draft while her coaching runs",
      [version(1, "published"), version(2, "draft")],
      false,
    ],
    [
      "a later draft after her coaching has ended",
      [version(1, "published"), version(2, "draft")],
      true,
    ],
    ["a version 1 draft while her coaching runs", [version(1, "draft")], false],
    [
      "a version 1 draft after her coaching has ended",
      [version(1, "draft")],
      true,
    ],
  ] as const)(
    "continues %s, adding and recording nothing",
    async (_case, versions, coachingEnded) => {
      // arrange
      const { startNextVersionUseCase, added, inMemoryExerciseUsageAdapter } =
        startNextVersion({
          programs: [anasProgram([...versions])],
          coachingEnded,
        });

      // act
      const result = await startNextVersionUseCase.execute(COMMAND);

      // assert
      expect(result).toEqual({ status: "continued" });
      expect(added).toEqual([]);
      expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
    },
  );

  it("answers coaching-ended when no draft exists and her coaching has ended, writing nothing", async () => {
    // arrange
    const { startNextVersionUseCase, added, inMemoryExerciseUsageAdapter } =
      startNextVersion({ coachingEnded: true });

    // act
    const result = await startNextVersionUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "coaching-ended" });
    expect(added).toEqual([]);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
  });

  it("continues the draft another request added first and records no usage", async () => {
    // arrange
    const {
      startNextVersionUseCase,
      added,
      inMemoryExerciseUsageAdapter,
      inMemoryNutritionUsageAdapter,
    } = startNextVersion({ addition: "draft-exists" });

    // act
    const result = await startNextVersionUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "continued" });
    expect(added).toHaveLength(1);
    expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
    expect(inMemoryNutritionUsageAdapter.recorded).toEqual([]);
  });

  it.each([
    ["an unknown client", { clients: [] }, "unknown-client"],
    ["a client with no program", { programs: [] }, "no-program"],
  ] as const)(
    "answers %s, adding and recording nothing",
    async (_case, arrangement, status) => {
      // arrange
      const { startNextVersionUseCase, added, inMemoryExerciseUsageAdapter } =
        startNextVersion(arrangement);

      // act
      const result = await startNextVersionUseCase.execute(COMMAND);

      // assert
      expect(result).toEqual({ status });
      expect(added).toEqual([]);
      expect(inMemoryExerciseUsageAdapter.recorded).toEqual([]);
    },
  );
});
