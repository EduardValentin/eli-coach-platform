import { randomUUID } from "node:crypto";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import { SubscriptionsJourney } from "~integration-test-config/subscriptions-journey";
import { TrainingProgramsJourney } from "~integration-test-config/training-programs-journey";

import type { StoredRecipeSwap } from "~/bounded-contexts/programs/training-programs/domain/program";

import { PostgresRecipeSwapsRepository } from "./postgres-recipe-swaps-repository.server";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const programs = new TrainingProgramsJourney(rig, onboarding);

const VERSION_ONE_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_16 = new Date("2026-12-16T12:00:00.000Z");
const DECEMBER_17 = new Date("2026-12-17T12:00:00.000Z");

async function publishedProgramId(): Promise<string> {
  const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
  const [program] = await programs.programRowsOf(clientId);

  if (!program) {
    throw new Error("The published program has no row.");
  }

  return program.id;
}

function swapIn(
  programId: string,
  changes: Partial<StoredRecipeSwap> = {},
): StoredRecipeSwap {
  return {
    programId,
    versionNumber: 1,
    day: "2026-12-16",
    placedRecipeId: "placed-porridge",
    alternativeId: "alternative-omelette",
    swappedAt: DECEMBER_16,
    ...changes,
  };
}

function swapsRepository(): PostgresRecipeSwapsRepository {
  return new PostgresRecipeSwapsRepository(
    suite.postgres.applicationDatabase(),
  );
}

describe("PostgresRecipeSwapsRepository", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  it("lists a recorded swap", async () => {
    // arrange
    const programId = await publishedProgramId();
    const repository = swapsRepository();
    const swap = swapIn(programId);

    // act
    await repository.record(swap);

    // assert
    expect(await repository.listOf(programId)).toEqual([swap]);
  });

  it("replaces the alternative when the same recipe is swapped again on the same day", async () => {
    // arrange
    const programId = await publishedProgramId();
    const repository = swapsRepository();
    const swappedAgain = swapIn(programId, {
      alternativeId: "alternative-yoghurt",
      swappedAt: DECEMBER_17,
    });
    await repository.record(swapIn(programId));

    // act
    await repository.record(swappedAgain);

    // assert
    expect(await repository.listOf(programId)).toEqual([swappedAgain]);
  });

  it("removes only the swap of the given recipe and day, and says one was there", async () => {
    // arrange
    const programId = await publishedProgramId();
    const repository = swapsRepository();
    const removed = swapIn(programId);
    const onAnotherDay = swapIn(programId, { day: "2026-12-17" });
    const ofAnotherRecipe = swapIn(programId, {
      placedRecipeId: "placed-salad",
    });
    await repository.record(removed);
    await repository.record(onAnotherDay);
    await repository.record(ofAnotherRecipe);

    // act
    const wasThere = await repository.remove(removed);

    // assert
    expect(wasThere).toBe(true);
    const kept = await repository.listOf(programId);
    expect(kept).toHaveLength(2);
    expect(kept).toEqual(
      expect.arrayContaining([onAnotherDay, ofAnotherRecipe]),
    );
  });

  it.each<[string, Partial<StoredRecipeSwap>]>([
    ["on another day", { day: "2026-12-17" }],
    ["in another version", { versionNumber: 2 }],
    ["in another program", { programId: randomUUID() }],
  ])(
    "changes nothing and says so when the swap to remove is %s",
    async (_case, changes) => {
      // arrange
      const programId = await publishedProgramId();
      const repository = swapsRepository();
      const swap = swapIn(programId);
      await repository.record(swap);

      // act
      const wasThere = await repository.remove(swapIn(programId, changes));

      // assert
      expect(wasThere).toBe(false);
      expect(await repository.listOf(programId)).toEqual([swap]);
    },
  );

  it("does not list the swaps of another program", async () => {
    // arrange
    const programId = await publishedProgramId();
    const repository = swapsRepository();
    await repository.record(swapIn(programId));

    // act
    const swaps = await repository.listOf(randomUUID());

    // assert
    expect(swaps).toEqual([]);
  });

  it("refuses a swap in a version the program does not have", async () => {
    // arrange
    const programId = await publishedProgramId();

    // act
    const recording = swapsRepository().record(
      swapIn(programId, { versionNumber: 9 }),
    );

    // assert
    await expect(recording).rejects.toThrow();
  });
});
