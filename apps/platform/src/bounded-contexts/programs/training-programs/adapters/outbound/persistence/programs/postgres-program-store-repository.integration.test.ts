import { inspect } from "node:util";

import { createUnitOfWork } from "~/shared/database/index.server";
import {
  CalendarDay,
  NO_CALORIE_CHANGES,
  Program,
  type ClientCycle,
} from "~/bounded-contexts/programs/training-programs/domain/program";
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
import {
  MARIA,
  MARIA_OWN,
} from "~integration-test-config/check-in-forms-journey";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  SECOND_PURCHASE,
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import {
  PREFILLED_BEGINNER_SETUP,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";

import { PostgresProgramStoreRepository } from "./postgres-program-store-repository.server";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const programs = new TrainingProgramsJourney(rig, onboarding);

const VERSION_ONE_AT = new Date("2026-12-04T12:00:00.000Z");

const DECEMBER_16 = new Date("2026-12-16T12:00:00.000Z");

const PUBLISH_DAY = {
  today: CalendarDay.of(2026, 12, 16),
  dayOne: CalendarDay.of(2026, 12, 4),
} as const;

const NO_CYCLE: ClientCycle = {
  gender: "female",
  cycleMode: null,
  lastPeriodStart: null,
  cycleLengthDays: null,
};

const CORRECTED_PERIOD_START = "2026-11-20";

const POSTGRES_REFUSES_IN_JSONB = "\u0000";

describe("PostgresProgramStoreRepository", () => {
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

  it("answers draft-exists to a second add of the same draft from a stale program, and the unit of work goes on", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
    const database = suite.postgres.applicationDatabase();
    const repository = new PostgresProgramStoreRepository(database);
    const withDraft = startedVersionOf(
      await storedProgram(repository, clientId),
    );

    // act
    const outcome = await createUnitOfWork(database)(async () => ({
      first: await repository.addDraft(withDraft),
      second: await repository.addDraft(withDraft),
      versions: (await repository.findByClientId(clientId))?.versionListing(),
    }));

    // assert
    expect(outcome).toEqual({
      first: "added",
      second: "draft-exists",
      versions: [
        {
          number: 1,
          status: "published",
          publishedAt: VERSION_ONE_AT,
          changeNote: "",
        },
        { number: 2, status: "draft", publishedAt: null, changeNote: "" },
      ],
    });
    expect(
      (await programs.versionRowsOf(clientId)).map(({ number, status }) => ({
        number,
        status,
      })),
    ).toEqual([
      { number: 1, status: "published" },
      { number: 2, status: "draft" },
    ]);
  });

  it("answers draft-exists to a draft of version 3 added beside her stored draft of version 2, and the unit of work goes on", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
    const database = suite.postgres.applicationDatabase();
    const repository = new PostgresProgramStoreRepository(database);
    const withDraft = startedVersionOf(
      await storedProgram(repository, clientId),
    );
    await repository.addDraft(withDraft);
    const withThirdDraft = withDraftNumbered(withDraft, 3);

    // act
    const outcome = await createUnitOfWork(database)(async () => ({
      added: await repository.addDraft(withThirdDraft),
      versions: (await repository.findByClientId(clientId))?.versionListing(),
    }));

    // assert
    expect(outcome).toEqual({
      added: "draft-exists",
      versions: [
        {
          number: 1,
          status: "published",
          publishedAt: VERSION_ONE_AT,
          changeNote: "",
        },
        { number: 2, status: "draft", publishedAt: null, changeNote: "" },
      ],
    });
  });

  it("supersedes the published version and publishes the draft in one write, keeping day 1", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
    const database = suite.postgres.applicationDatabase();
    const repository = new PostgresProgramStoreRepository(database);
    const withDraft = startedVersionOf(
      await storedProgram(repository, clientId),
    );
    await repository.addDraft(withDraft);
    const publishing = withDraft.publish(DECEMBER_16, PUBLISH_DAY, NO_CYCLE);

    if (publishing.status !== "published") {
      throw new Error(`Publishing version 2 was ${publishing.status}.`);
    }

    // act
    const outcome = await repository.publishDraft({
      program: publishing.program,
      expectedUpdatedAt: DECEMBER_16,
    });

    // assert
    expect(outcome).toBe("published");
    expect(await programs.publicationRowsOf(clientId)).toEqual([
      {
        number: 1,
        status: "superseded",
        publishedAt: VERSION_ONE_AT,
        dayOne: VERSION_ONE_AT,
      },
      {
        number: 2,
        status: "published",
        publishedAt: DECEMBER_16,
        dayOne: VERSION_ONE_AT,
      },
    ]);
  });

  it("answers changed-elsewhere for a draft that moved on, rolls the supersede back, and the unit of work goes on", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
    const database = suite.postgres.applicationDatabase();
    const repository = new PostgresProgramStoreRepository(database);
    const withDraft = startedVersionOf(
      await storedProgram(repository, clientId),
    );
    await repository.addDraft(withDraft);
    const publishing = withDraft.publish(DECEMBER_16, PUBLISH_DAY, NO_CYCLE);

    if (publishing.status !== "published") {
      throw new Error(`Publishing version 2 was ${publishing.status}.`);
    }

    // act
    const outcome = await createUnitOfWork(database)(async () => ({
      publish: await repository.publishDraft({
        program: publishing.program,
        expectedUpdatedAt: VERSION_ONE_AT,
      }),
      versions: (await repository.findByClientId(clientId))?.versionListing(),
    }));

    // assert
    expect(outcome).toEqual({
      publish: "changed-elsewhere",
      versions: [
        {
          number: 1,
          status: "published",
          publishedAt: VERSION_ONE_AT,
          changeNote: "",
        },
        { number: 2, status: "draft", publishedAt: null, changeNote: "" },
      ],
    });
    expect(await programs.publicationRowsOf(clientId)).toEqual([
      {
        number: 1,
        status: "published",
        publishedAt: VERSION_ONE_AT,
        dayOne: VERSION_ONE_AT,
      },
      { number: 2, status: "draft", publishedAt: null, dayOne: VERSION_ONE_AT },
    ]);
  });

  it.each<
    [
      string,
      (
        repository: PostgresProgramStoreRepository,
        drafts: RefusedDrafts,
      ) => Promise<unknown>,
    ]
  >([
    [
      "adding a draft",
      (repository, { refused }) => repository.addDraft(refused),
    ],
    [
      "saving a draft",
      async (repository, { accepted, refused }) => {
        await repository.addDraft(accepted);

        return repository.saveDraft({
          program: refused,
          expectedUpdatedAt: DECEMBER_16,
        });
      },
    ],
    [
      "publishing a draft",
      async (repository, { accepted, refused }) => {
        await repository.addDraft(accepted);
        const publishing = refused.publish(DECEMBER_16, PUBLISH_DAY, NO_CYCLE);

        if (publishing.status !== "published") {
          throw new Error(`Publishing version 2 was ${publishing.status}.`);
        }

        return repository.publishDraft({
          program: publishing.program,
          expectedUpdatedAt: DECEMBER_16,
        });
      },
    ],
  ])(
    "keeps her last period out of the error when Postgres refuses %s",
    async (_case, write) => {
      // arrange
      const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
      const repository = new PostgresProgramStoreRepository(
        suite.postgres.applicationDatabase(),
      );
      const accepted = startedVersionOf(
        await storedProgram(repository, clientId),
      );

      // act
      const error: unknown = await write(repository, {
        accepted,
        refused: withRefusedDraft(accepted),
      }).then(
        () => null,
        (rejection: unknown) => rejection,
      );

      // assert
      expect(error).toMatchObject({ code: "22P05" });
      expect(everythingIn(error)).not.toContain(CORRECTED_PERIOD_START);
    },
  );

  it("lists each client with a published version once, and none with only a draft", async () => {
    // arrange
    const clientId = await programs.beginnerPlanPublishedOn(VERSION_ONE_AT);
    const draftOnlyClientId = await programs.approvedClient(
      MARIA_OWN,
      undefined,
      { visitor: MARIA, purchase: SECOND_PURCHASE },
    );
    await programs.start(draftOnlyClientId, PREFILLED_BEGINNER_SETUP);
    const repository = new PostgresProgramStoreRepository(
      suite.postgres.applicationDatabase(),
    );
    const program = await storedProgram(repository, clientId);
    await repository.addDraft(startedVersionOf(program));

    // act
    const published = await repository.listPublished();

    // assert
    expect(published).toEqual([
      { clientId, programId: program.id, dayOne: VERSION_ONE_AT },
    ]);
  });
});

type RefusedDrafts = { accepted: Program; refused: Program };

async function storedProgram(
  repository: PostgresProgramStoreRepository,
  clientId: string,
): Promise<Program> {
  const program = await repository.findByClientId(clientId);

  if (!program) {
    throw new Error("She has no program.");
  }

  return program;
}

function startedVersionOf(program: Program): Program {
  const start = program.startNextVersion(DECEMBER_16);

  if (start.status !== "started") {
    throw new Error(`Starting version 2 was ${start.status}.`);
  }

  return start.program;
}

function withDraftNumbered(program: Program, number: number): Program {
  const snapshot = program.toSnapshot();

  return Program.reconstitute({
    ...snapshot,
    versions: snapshot.versions.map((version) =>
      version.status === "draft" ? { ...version, number } : version,
    ),
  });
}

function withRefusedDraft(program: Program): Program {
  const snapshot = program.toSnapshot();

  return Program.reconstitute({
    ...snapshot,
    versions: snapshot.versions.map((version) =>
      version.status === "draft"
        ? {
            ...version,
            content: {
              ...version.content,
              header: {
                ...version.content.header,
                title: POSTGRES_REFUSES_IN_JSONB,
              },
              nutrition: {
                cyclePhases: {
                  calorieChanges: NO_CALORIE_CHANGES,
                  correctedCycle: {
                    lastPeriodStart: CORRECTED_PERIOD_START,
                    cycleLengthDays: 31,
                  },
                },
              },
            },
          }
        : version,
    ),
  });
}

function everythingIn(error: unknown): string {
  return inspect(error, {
    depth: Infinity,
    maxArrayLength: Infinity,
    maxStringLength: Infinity,
    showHidden: true,
  });
}
