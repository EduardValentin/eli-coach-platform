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

import { PostgresWhatChangedDismissalsRepository } from "./postgres-what-changed-dismissals-repository.server";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const programs = new TrainingProgramsJourney(rig, onboarding);

const VERSION_ONE_AT = new Date("2026-12-04T12:00:00.000Z");
const DECEMBER_16 = new Date("2026-12-16T12:00:00.000Z");
const DECEMBER_17 = new Date("2026-12-17T12:00:00.000Z");

type DismissalRow = { versionNumber: number; dismissedAt: Date };

function dismissalRows(): Promise<DismissalRow[]> {
  return rig.suite.postgres.queryRows<DismissalRow>({
    sql: `select version_number as "versionNumber", dismissed_at as "dismissedAt"
      from app.program_what_changed_dismissals`,
    values: [],
  });
}

async function publishedProgramId(): Promise<string> {
  const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
  const [program] = await programs.programRowsOf(clientId);

  if (!program) {
    throw new Error("The published program has no row.");
  }

  return program.id;
}

describe("PostgresWhatChangedDismissalsRepository", () => {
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

  it("says a version is not dismissed until a dismissal is recorded for it", async () => {
    // arrange
    const programId = await publishedProgramId();
    const repository = new PostgresWhatChangedDismissalsRepository(
      suite.postgres.applicationDatabase(),
    );
    const before = await repository.isDismissed({
      programId,
      versionNumber: 1,
    });

    // act
    await repository.record({
      programId,
      versionNumber: 1,
      dismissedAt: DECEMBER_16,
    });

    // assert
    expect(before).toBe(false);
    expect(await repository.isDismissed({ programId, versionNumber: 1 })).toBe(
      true,
    );
    expect(await repository.isDismissed({ programId, versionNumber: 2 })).toBe(
      false,
    );
  });

  it("keeps one row and the first moment when the same version is recorded twice", async () => {
    // arrange
    const programId = await publishedProgramId();
    const repository = new PostgresWhatChangedDismissalsRepository(
      suite.postgres.applicationDatabase(),
    );

    // act
    await repository.record({
      programId,
      versionNumber: 1,
      dismissedAt: DECEMBER_16,
    });
    await repository.record({
      programId,
      versionNumber: 1,
      dismissedAt: DECEMBER_17,
    });

    // assert
    expect(await dismissalRows()).toEqual([
      { versionNumber: 1, dismissedAt: DECEMBER_16 },
    ]);
  });

  it("refuses a dismissal of a version the program does not have", async () => {
    // arrange
    const programId = await publishedProgramId();
    const repository = new PostgresWhatChangedDismissalsRepository(
      suite.postgres.applicationDatabase(),
    );

    // act
    const recording = repository.record({
      programId,
      versionNumber: 9,
      dismissedAt: DECEMBER_16,
    });

    // assert
    await expect(recording).rejects.toThrow();
  });
});
