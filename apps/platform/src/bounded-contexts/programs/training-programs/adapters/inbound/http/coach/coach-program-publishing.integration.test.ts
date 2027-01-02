import { readFile } from "node:fs/promises";

import { COACH_DISPLAY_NAME } from "~/shared/brand";
import { LANDSCAPE_SAMPLE_VIDEO_PATH } from "~test-support/sample-videos";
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
  ClientOnboardingJourney,
  regularSubmission,
  submissionReportingAllergies,
} from "~integration-test-config/client-onboarding-journey";
import { CheckInsJourney } from "~integration-test-config/check-ins-journey";
import { ClientsJourney } from "~integration-test-config/clients-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
  type PlayableExercise,
} from "~integration-test-config/exercise-library-journey";
import { FoodLibraryJourney } from "~integration-test-config/food-library-journey";
import { NotificationsJourney } from "~integration-test-config/notifications-journey";
import { pageDataIn } from "~integration-test-config/page-data";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  PlatformRig,
  type AccountSession,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import {
  ANA,
  FIRST_PURCHASE,
  SubscriptionsJourney,
  type Purchase,
} from "~integration-test-config/subscriptions-journey";
import {
  BACK_SQUAT,
  BANANA,
  beginnerPlan,
  clientSessionOf,
  coachClientPage,
  DAILY_TARGETS,
  exerciseRow,
  filledPlan,
  intervalsSegment,
  LUTEAL_180,
  lutealExtraOf,
  MEAL_PLAN,
  NO_TEXTS,
  placedFoodOf,
  planBlock,
  PREFILLED_BEGINNER_SETUP,
  programBuilderPage,
  programPage,
  programPlan,
  sessionOnTuesday,
  SIGNED_OUT,
  TrainingProgramsJourney,
  type BlockOptions,
  type ClientAdmission,
  type DayEntry,
  type DraftRow,
  type ProgramSetupRequest,
} from "~integration-test-config/training-programs-journey";
import {
  resendFailsWithoutVerdict,
  resendRejects,
} from "~integration-test-config/wire-mock/expectations/resend-emails";
import {
  STRIPE_SUBSCRIPTION_ID,
  stripeRefusesSubscriptionUpdates,
  toUnixSeconds,
} from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const clients = new ClientsJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const foods = new FoodLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const checkIns = new CheckInsJourney(rig);
const notifications = new NotificationsJourney(rig);

const ANA_CLIENT: AccountSession = clientSessionOf(ANA);

const WAITING_PURCHASE: Purchase = {
  ...FIRST_PURCHASE,
  startChoice: "waiting",
};

const ANAS_ADMISSION: ClientAdmission = {
  visitor: ANA,
  purchase: FIRST_PURCHASE,
};

const WAITING_ADMISSION: ClientAdmission = {
  visitor: ANA,
  purchase: WAITING_PURCHASE,
};

const PROGRAM_START_API = "/api/subscriptions/program-start";

const SETTINGS_PAGE = "/client/settings";

const DAY_ONE = new Date("2026-11-02T10:15:30.250Z");

const PAID_THROUGH_FROM_DAY_ONE = new Date("2027-02-02T10:15:30.250Z");

const THURSDAY_EVENINGS = { weekday: "thursday", hour: 17 } as const;

const LAST_THURSDAY_BEFORE_PAID_THROUGH_FROM_DAY_ONE = new Date(
  "2027-01-28T15:00:00.000Z",
);

const OPERATORS_UNCONFIRMED_RENEWALS = `select id, client_id, stripe_subscription_id, day_one, paid_through
from app.coaching_subscriptions
where status = 'active' and day_one is not null and renewal_confirmed_at is null
order by day_one;`;

const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const LONDON = "Europe/London";

const READY_SUBJECT = "Your program is ready";

const PROGRAM_PUBLISHED = "program.published";

const PROGRAM_PAGE_ROUTE = "/pages/client-program/client-program";

const PROGRAM_PAGE_URL = "https://localhost:3000/client/program";

const BUCHAREST = "Europe/Bucharest";

const PAID_THROUGH = new Date("2027-01-21T08:00:00.000Z");

const ONE_HOUR = 3_600_000;

const ONE_DAY = 24 * ONE_HOUR;

const UTC = "UTC";

const UPDATED_SUBJECT = `${COACH_DISPLAY_NAME} updated your program`;

const VERSION_ONE_AT = new Date("2026-12-04T12:00:00.000Z");

const DECEMBER_16 = new Date("2026-12-16T12:00:00.000Z");

const DECEMBER_17 = new Date("2026-12-17T12:00:00.000Z");

const DECEMBER_18 = new Date("2026-12-18T12:00:00.000Z");

const NEW_YEAR_DAWN = new Date("2027-01-01T05:00:00.000Z");

const JANUARY_4 = new Date("2027-01-04T12:00:00.000Z");

const JANUARY_22 = new Date("2027-01-22T12:00:00.000Z");

const MARCH_10 = new Date("2027-03-10T12:00:00.000Z");

const BEGINNER_WEEKS = { foundation: 4, hypertrophy: 6, deload: 1 } as const;

type BeginnerBlockId = keyof typeof BEGINNER_WEEKS;

type BeginnerChanges = Partial<Record<BeginnerBlockId, Partial<BlockOptions>>>;

type DraftThatMovesHer = {
  name: string;
  publishAt: Date;
  draft: (exerciseId: string) => unknown;
  refusal: Record<string, unknown>;
  restored: (exerciseId: string) => unknown;
};

const SLOWER_HYPERTROPHY: (exerciseId: string) => Partial<BlockOptions> = (
  exerciseId,
) => ({
  rows: [
    exerciseRow("hypertrophy-row-1", exerciseId, {
      slot: "A",
      cues: "Three seconds down.",
    }),
  ],
});

/** The four drafts saved on 16 December that do not keep her place on the publish day, each with the restore written out by hand. */
const MOVES_HER: DraftThatMovesHer[] = [
  {
    name: "has no Hypertrophy block",
    publishAt: JANUARY_4,
    draft: (exerciseId) =>
      programPlan(
        beginnerBlock(exerciseId, "foundation"),
        beginnerBlock(exerciseId, "deload"),
      ),
    refusal: {
      code: "started-block-missing",
      originId: "hypertrophy",
      place: 2,
      type: "hypertrophy",
    },
    restored: (exerciseId) => beginnerPlan(exerciseId),
  },
  {
    name: "holds Hypertrophy in third place, after Deload",
    publishAt: JANUARY_4,
    draft: (exerciseId) =>
      programPlan(
        beginnerBlock(exerciseId, "foundation"),
        beginnerBlock(exerciseId, "deload"),
        beginnerBlock(
          exerciseId,
          "hypertrophy",
          SLOWER_HYPERTROPHY(exerciseId),
        ),
      ),
    refusal: {
      code: "started-block-out-of-place",
      blockId: "hypertrophy",
      place: 2,
    },
    restored: (exerciseId) =>
      beginnerPlanWith(exerciseId, {
        hypertrophy: SLOWER_HYPERTROPHY(exerciseId),
      }),
  },
  {
    name: "holds Foundation at 6 weeks",
    publishAt: JANUARY_4,
    draft: (exerciseId) =>
      beginnerPlanWith(exerciseId, { foundation: { weeks: 6 } }),
    refusal: {
      code: "ended-block-length-changed",
      blockId: "foundation",
      weeks: 4,
    },
    restored: (exerciseId) => beginnerPlan(exerciseId),
  },
  {
    name: "holds Hypertrophy at 2 weeks in its week 4",
    publishAt: JANUARY_22,
    draft: (exerciseId) =>
      beginnerPlanWith(exerciseId, { hypertrophy: { weeks: 2 } }),
    refusal: {
      code: "block-shorter-than-weeks-run",
      blockId: "hypertrophy",
      weeksRun: 4,
    },
    restored: (exerciseId) => beginnerPlan(exerciseId),
  },
];

function cardioOnSunday(id: string): Record<string, DayEntry> {
  return { sun: { kind: "cardio", cardioId: `${id}-walk` } };
}

/** One Foundation block whose Sunday cardio day holds a single intervals segment with one item for each given exercise. */
function intervalsPlan(exerciseIds: string[]) {
  return programPlan(
    planBlock({
      id: "b1",
      type: "foundation",
      weeks: 3,
      days: cardioOnSunday("b1"),
      cardioSegments: [intervalsSegment("b1-intervals", exerciseIds)],
    }),
  );
}

/** A filled Foundation block, then a Strength block for a beginner with sessions on two days in a row: warnings, and nothing that refuses. */
function filledPlanWithWarnings(exerciseId: string) {
  return programPlan(
    planBlock({
      id: "block-1",
      type: "foundation",
      weeks: 3,
      days: sessionOnTuesday("block-1"),
      rows: [exerciseRow("row-1", exerciseId, { slot: "A" })],
    }),
    planBlock({
      id: "block-2",
      type: "strength",
      weeks: 4,
      days: {
        tue: { kind: "session", sessionId: "block-2-a" },
        wed: { kind: "session", sessionId: "block-2-a" },
      },
    }),
  );
}

describe("publishing a client's program, and discarding its draft", () => {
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

  describe("what refuses a publish", () => {
    it.each([
      ["a plan with no blocks", () => programPlan(), [{ code: "no-blocks" }]],
      [
        "a Foundation block that is not the first block",
        () =>
          programPlan(
            planBlock({ id: "b1", type: "hypertrophy", weeks: 4 }),
            planBlock({ id: "b2", type: "foundation", weeks: 3 }),
          ),
        [{ code: "foundation-not-first", blockId: "b2" }],
      ],
      [
        "a plan that starts with a Deload",
        () =>
          programPlan(
            planBlock({ id: "b1", type: "deload", weeks: 1 }),
            planBlock({ id: "b2", type: "hypertrophy", weeks: 4 }),
          ),
        [{ code: "starts-with-deload", blockId: "b1" }],
      ],
      [
        "two Deloads in a row",
        () =>
          programPlan(
            planBlock({ id: "b1", type: "hypertrophy", weeks: 4 }),
            planBlock({ id: "b2", type: "deload", weeks: 1 }),
            planBlock({ id: "b3", type: "deload", weeks: 1 }),
          ),
        [{ code: "consecutive-deloads", blockId: "b3" }],
      ],
      [
        "a session without an exercise in a block beginning in week 1",
        () =>
          programPlan(
            planBlock({
              id: "b1",
              type: "foundation",
              weeks: 3,
              days: sessionOnTuesday("b1"),
            }),
          ),
        [{ code: "sessions-without-exercises", blockId: "b1" }],
      ],
      [
        "a cardio day without a segment",
        () =>
          programPlan(
            planBlock({
              id: "b1",
              type: "foundation",
              weeks: 3,
              days: cardioOnSunday("b1"),
            }),
          ),
        [{ code: "empty-cardio-day", blockId: "b1" }],
      ],
      [
        "a cardio segment that names no exercise",
        () =>
          programPlan(
            planBlock({
              id: "b1",
              type: "foundation",
              weeks: 3,
              days: cardioOnSunday("b1"),
              cardioSegments: [
                {
                  id: "b1-walk-0",
                  kind: "steady",
                  exerciseId: "",
                  minutes: 20,
                  intensity: "easy",
                },
              ],
            }),
          ),
        [{ code: "empty-cardio-day", blockId: "b1" }],
      ],
      [
        "an intervals segment with no exercise",
        () => intervalsPlan([]),
        [{ code: "empty-cardio-day", blockId: "b1" }],
      ],
      [
        "an intervals segment whose exercises are all unchosen",
        () => intervalsPlan([""]),
        [{ code: "empty-cardio-day", blockId: "b1" }],
      ],
      [
        "every problem together",
        () =>
          programPlan(
            planBlock({ id: "b1", type: "deload", weeks: 1 }),
            planBlock({
              id: "b2",
              type: "foundation",
              weeks: 3,
              days: { ...sessionOnTuesday("b2"), ...cardioOnSunday("b2") },
            }),
          ),
        [
          { code: "starts-with-deload", blockId: "b1" },
          { code: "foundation-not-first", blockId: "b2" },
          { code: "sessions-without-exercises", blockId: "b2" },
          { code: "empty-cardio-day", blockId: "b2" },
        ],
      ],
    ])(
      "refuses %s with every refusal named and leaves version 1 a draft with no publish time and no day 1",
      async (_case, content, refusals) => {
        // arrange
        const clientId = await clientWithDraft(content());

        // act
        const response = await programs.publishStoredDraft(clientId);

        // assert
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({
          error: "refused",
          refusals,
          now: expect.any(String),
        });
        expect(await programs.publicationRowsOf(clientId)).toEqual([
          { number: 1, status: "draft", publishedAt: null, dayOne: null },
        ]);
      },
    );

    it("refuses a publish on 4 December while a session of the first block is empty, and allows it with only a block starting 25 December empty", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const firstBlockEmpty = programPlan(
        planBlock({
          id: "b1",
          type: "foundation",
          weeks: 3,
          days: sessionOnTuesday("b1"),
        }),
      );
      const blockOfTwentyFifthEmpty = programPlan(
        planBlock({
          id: "b1",
          type: "foundation",
          weeks: 3,
          days: sessionOnTuesday("b1"),
          rows: [exerciseRow("b1-row-1", squat.id, { slot: "A" })],
        }),
        planBlock({
          id: "b2",
          type: "hypertrophy",
          weeks: 4,
          days: sessionOnTuesday("b2"),
        }),
      );
      const clientId = await clientWithDraft(firstBlockEmpty);
      await rig.holdClock(VERSION_ONE_AT);

      // act
      const refused = await programs.publishStoredDraft(clientId, UTC);
      await programs.saveOverStoredDraft(clientId, blockOfTwentyFifthEmpty);
      const allowed = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(refused.status).toBe(409);
      expect(await refused.json()).toEqual({
        error: "refused",
        refusals: [{ code: "sessions-without-exercises", blockId: "b1" }],
        now: VERSION_ONE_AT.toISOString(),
      });
      expect(allowed.status).toBe(200);
    });

    it("refuses the day before her start date, naming when publishing opens", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(WAITING_ADMISSION);
      const workStart = await herWorkStart();
      await rig.holdClock(new Date(workStart.getTime() - ONE_DAY));

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: "refused",
        refusals: [
          {
            code: "start-date-not-reached",
            opensAt: workStart.toISOString(),
          },
        ],
        now: expect.any(String),
      });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });

    it("publishes on the day of her start date, before its hour", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(WAITING_ADMISSION);
      const workStart = await herWorkStart();
      await rig.holdClock(new Date(workStart.getTime() - 2 * ONE_HOUR));

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ status: "published" }),
      ]);
    });

    it("reads the day in the time zone the request names: still the day before in London, already her start day in Bucharest", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(WAITING_ADMISSION);
      const workStart = await herWorkStart();
      await rig.holdClock(new Date(startOfUtcDay(workStart) - ONE_HOUR));

      // act
      const inLondon = await programs.publishStoredDraft(clientId, LONDON);
      const inBucharest = await programs.publishStoredDraft(
        clientId,
        BUCHAREST,
      );

      // assert
      expect(inLondon.status).toBe(409);
      expect(inBucharest.status).toBe(200);
    });

    it("refuses once her coaching has ended", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await endHerCoaching();

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: "refused",
        refusals: [{ code: "coaching-ended" }],
        now: expect.any(String),
      });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });

    it("publishes for a cancelled client whose paid period still runs", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await scheduleHerCancellation();

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
    });
  });

  describe("a publish", () => {
    it("publishes a filled draft with nothing else wrong at the server's time, which becomes her day 1, and answers the program page to open", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "published",
        redirectTo: `${coachClientPage(clientId)}/program`,
      });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        {
          number: 1,
          status: "published",
          publishedAt: rig.now(),
          dayOne: rig.now(),
        },
      ]);
    });

    it("publishes a draft that carries warnings and names nothing about them", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await clientWithDraft(filledPlanWithWarnings(squat.id));

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "published",
        redirectTo: `${coachClientPage(clientId)}/program`,
      });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
    });

    it("publishes a draft whose food carries her allergen, with every other nutrition warning beside it, and keeps her allergies out of the version", async () => {
      // arrange
      const clientId = await clientWithEveryFoodWarning();

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ status: "published" });
      const [version] = await programs.versionRowsOf(clientId);
      const content = JSON.stringify(version.content);
      expect(version.status).toBe("published");
      expect(content).toContain("Tahini");
      expect(content).not.toMatch(/allerg|sesame|kiwi/i);
    });

    it("stays published when the allergens of its food cannot be read", async () => {
      // arrange
      const clientId = await clientWithEveryFoodWarning();
      await suite.postgres.executeSql({
        sql: "alter table app.foods rename to foods_out_of_reach",
      });

      try {
        // act
        const response = await programs.publishStoredDraft(clientId);

        // assert
        expect(response.status).toBe(200);
        expect(await programs.publicationRowsOf(clientId)).toEqual([
          expect.objectContaining({ number: 1, status: "published" }),
        ]);
      } finally {
        await suite.postgres.executeSql({
          sql: "alter table app.foods_out_of_reach rename to foods",
        });
      }
    });

    it("publishes a cardio day whose intervals segment names an exercise", async () => {
      // arrange
      const walk = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await clientWithDraft(intervalsPlan([walk.id]));

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
    });

    it("publishes a luteal extra, which the coach's program page reads with the version's nutrition", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const { mealPlan, oats } = await programs.mealPlanFilledFromLibrary();
      const extra = lutealExtraOf([placedFoodOf(oats)]);
      const clientId = await clientWithDraft({
        ...filledPlan(squat.id),
        nutrition: {
          dailyTargets: DAILY_TARGETS,
          cyclePhases: LUTEAL_180,
          mealPlan: { ...mealPlan, phaseExtras: [extra] },
        },
      });

      // act
      await expectStatus(programs.publishStoredDraft(clientId), 200);

      // assert
      const { nutrition } = await pageDataIn<{ nutrition?: unknown }>(
        await rig.requestAs(COACH_SESSION, `${programPage(clientId)}.data`),
        PROGRAM_PAGE_ROUTE,
      );
      expect(nutrition).toMatchObject([
        {
          versionNumber: 1,
          nutrition: {
            phaseExtras: {
              menstrual: [],
              follicular: [],
              ovulatory: [],
              luteal: [
                {
                  id: extra.id,
                  name: "Extra snack",
                  time: "21:00",
                  calories: 156,
                  items: [
                    {
                      kind: "food",
                      name: "Oats",
                      icon: "grain",
                      grams: 40,
                      calories: 156,
                    },
                  ],
                },
              ],
            },
          },
        },
      ]);
    });

    it("refuses any later save of the published version and keeps its content", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const draft = await storedDraftOf(clientId);
      await expectStatus(programs.publishStoredDraft(clientId), 200);
      const published = await programs.versionRowsOf(clientId);

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content: programPlan(),
        level: "beginner",
        language: "en",
        updatedAt: draft.updatedAt.toISOString(),
      });

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "not-a-draft" });
      expect(await programs.versionRowsOf(clientId)).toEqual(published);
    });

    it("refuses a publish from an older copy as changed elsewhere and publishes nothing", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await clientWithDraft(filledPlan(squat.id));
      const olderCopy = await storedDraftOf(clientId);
      await holdClockAfter(olderCopy.updatedAt);
      await programs.saveOverStoredDraft(clientId, filledPlan(squat.id));

      // act
      const response = await programs.publish(COACH_SESSION, clientId, {
        updatedAt: olderCopy.updatedAt.toISOString(),
        timeZone: LONDON,
      });

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "changed-elsewhere" });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });

    it("answers that she has no program yet", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.publish(COACH_SESSION, clientId, {
        updatedAt: rig.now().toISOString(),
        timeZone: LONDON,
      });

      // assert
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "no-program" });
      expect(await programs.programRowsOf(clientId)).toEqual([]);
    });

    it("publishes once when asked twice in a row, keeping the first publish time and day 1", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const draft = await storedDraftOf(clientId);
      const request = {
        updatedAt: draft.updatedAt.toISOString(),
        timeZone: LONDON,
      };
      const firstPublishedAt = rig.now();
      await expectStatus(
        programs.publish(COACH_SESSION, clientId, request),
        200,
      );
      const providerRequests =
        await lifecycle.providerSubscriptionRequests("POST");
      const paidPeriod = await lifecycle.paidPeriod();
      await holdClockAfter(firstPublishedAt);

      // act
      const response = await programs.publish(COACH_SESSION, clientId, request);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "not-a-draft" });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        {
          number: 1,
          status: "published",
          publishedAt: firstPublishedAt,
          dayOne: firstPublishedAt,
        },
      ]);
      expect(providerRequests).toHaveLength(2);
      expect(await lifecycle.providerSubscriptionRequests("POST")).toEqual(
        providerRequests,
      );
      expect(await lifecycle.paidPeriod()).toEqual(paidPeriod);
    });

    it("emails her once and puts one item in her bell when version 1 is published", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      const emails = await readyEmails();
      expect(emails).toHaveLength(1);
      expect(emails[0].to).toBe(ANA.email);
      expect(emails[0].html).toContain(PROGRAM_PAGE_URL);
      expect(await notifications.entriesOf(ANA_CLIENT)).toEqual([
        expect.objectContaining({
          kind: PROGRAM_PUBLISHED,
          facts: { publication: "first" },
          unread: true,
        }),
      ]);
    });

    it("writes in English for a program in Romanian and says nothing of its content", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await clientWithDraft(
        filledPlan(squat.id),
        FIRST_PURCHASE,
        { ...PREFILLED_BEGINNER_SETUP, language: "ro" },
      );

      // act
      await programs.publishStoredDraft(clientId);

      // assert
      const [email] = await readyEmails();
      expect(email.html).toContain('lang="en"');
      expect(email.html).not.toContain("Back squat");
      expect(email.html).not.toContain("Foundation");
      expect(email.html).not.toContain("Version 1");
    });

    it("puts nothing in the coach's bell or in another client's", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);

      // act
      await programs.publishStoredDraft(clientId);

      // assert
      expect(
        await notifications.entriesOf(COACH_SESSION, PROGRAM_PUBLISHED),
      ).toEqual([]);
      expect(await programPublishedItemCount()).toBe(1);
    });

    it.each([
      [
        "a refused publish",
        async () => {
          const clientId = await clientWithDraft(programPlan());

          return programs.publishStoredDraft(clientId);
        },
      ],
      [
        "a publish with no draft",
        async () => {
          const clientId = await programs.approvedClient(ANA_CLIENT);

          return programs.publish(COACH_SESSION, clientId, {
            updatedAt: rig.now().toISOString(),
            timeZone: LONDON,
          });
        },
      ],
      [
        "a publish over a draft changed elsewhere",
        async () => {
          const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
          const clientId = await clientWithDraft(filledPlan(squat.id));
          const olderCopy = await storedDraftOf(clientId);
          await holdClockAfter(olderCopy.updatedAt);
          await programs.saveOverStoredDraft(clientId, filledPlan(squat.id));

          return programs.publish(COACH_SESSION, clientId, {
            updatedAt: olderCopy.updatedAt.toISOString(),
            timeZone: LONDON,
          });
        },
      ],
    ])("sends and records nothing for %s", async (_name, publishing) => {
      // act
      const response = await publishing();

      // assert
      expect(response.status).not.toBe(200);
      expect(await readyEmails()).toEqual([]);
      expect(await programPublishedItemCount()).toBe(0);
    });

    it("tells her once when the coach submits the same publication twice", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const draft = await storedDraftOf(clientId);
      const request = {
        updatedAt: draft.updatedAt.toISOString(),
        timeZone: LONDON,
      };
      await expectStatus(
        programs.publish(COACH_SESSION, clientId, request),
        200,
      );

      // act
      const second = await programs.publish(COACH_SESSION, clientId, request);

      // assert
      expect(second.status).toBe(409);
      expect(await readyEmails()).toHaveLength(1);
      expect(await programPublishedItemCount()).toBe(1);
    });

    it("publishes and records the bell item when the email provider rejects the email", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const [program] = await programs.programRowsOf(clientId);
      await suite.wireMock.stub(
        resendRejects(`program-publication:${program.id}:1`),
      );

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
      expect(await programPublishedItemCount()).toBe(1);
    });

    it("publishes and records the bell item when the email provider gives no verdict", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const [program] = await programs.programRowsOf(clientId);
      await suite.wireMock.stub(
        resendFailsWithoutVerdict(`program-publication:${program.id}:1`),
      );

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
      expect(await programPublishedItemCount()).toBe(1);
    });

    it("answers a bad request for a time zone the runtime does not know and for a body it cannot read, publishing nothing", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const draft = await storedDraftOf(clientId);

      // act
      const unknownZone = await programs.publish(COACH_SESSION, clientId, {
        updatedAt: draft.updatedAt.toISOString(),
        timeZone: "Nowhere/Zone",
      });
      const unreadable = await programs.publish(COACH_SESSION, clientId, {
        updatedAt: draft.updatedAt.toISOString(),
      });

      // assert
      expect(unknownZone.status).toBe(400);
      expect(unreadable.status).toBe(400);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });
  });

  describe("her paid period", () => {
    it("does not count her as Active before her version 1 is published", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);

      // act
      const page = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      expect(await lifecycle.paidPeriod()).toEqual(
        expect.objectContaining({
          status: "not-started",
          dayOne: null,
          renewalConfirmedAt: null,
        }),
      );
      expect(await clients.standingOf(ANA.email)).toEqual(
        expect.objectContaining({ coachingStatus: "not-started" }),
      );
      const texts = textNodesOf(await visibleDocument(page));
      expect(texts).toContain("Approved");
      expect(texts).not.toContain("Active");
      expect(await activeClientsListNames()).not.toContain("Ana Popescu");
    });

    it("starts her paid period when version 1 is published and tells the provider once", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await rig.holdClock(DAY_ONE);

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      const paidPeriod = await lifecycle.paidPeriod();
      expect(paidPeriod).toEqual({
        status: "active",
        dayOne: DAY_ONE,
        paidThrough: PAID_THROUGH_FROM_DAY_ONE,
        renewalConfirmedAt: expect.any(Date),
      });
      const [hold, renewalStart, ...others] =
        await lifecycle.providerSubscriptionRequests("POST");
      expect(others).toEqual([]);
      expect(hold?.get("pause_collection[behavior]")).toBe("void");
      expect(renewalStart?.get("pause_collection")).toBe("");
      expect(renewalStart?.get("trial_end")).toBe(
        String(toUnixSeconds(PAID_THROUGH_FROM_DAY_ONE)),
      );
      expect(renewalStart?.get("proration_behavior")).toBe("none");
      expect(await lifecycle.providerSubscriptionRequests("DELETE")).toEqual(
        [],
      );
    });

    it("shows her as Active on her client page and under the clients list's Active filter", async () => {
      // arrange
      const clientId = await programs.publishedClient(ANAS_ADMISSION);

      // act
      const page = await programs.openClientPage(COACH_SESSION, clientId);
      const activeNames = await activeClientsListNames();

      // assert
      expect(page.status).toBe(200);
      const texts = textNodesOf(await visibleDocument(page));
      expect(texts).toContain("Active");
      expect(texts).not.toContain("Approved");
      expect(activeNames).toContain("Ana Popescu");
    });

    it("reads Start program and Renews on on her client page after version 1 is published", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await rig.holdClock(DAY_ONE);
      await expectStatus(programs.publishStoredDraft(clientId), 200);

      // act
      const page = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      expect(page.status).toBe(200);
      const texts = textNodesOf(await visibleDocument(page));
      expect(readingOf(texts, "Start program")).toBe("2 November");
      expect(readingOf(texts, "Renews on")).toBe("2 February");
    });

    it("reads Active until that date on her settings and names it for a cancellation", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await rig.holdClock(DAY_ONE);
      await expectStatus(programs.publishStoredDraft(clientId), 200);

      // act
      const settings = await rig.requestAs(ANA_CLIENT, SETTINGS_PAGE);

      // assert
      expect(settings.status).toBe(200);
      const texts = textNodesOf(await visibleDocument(settings));
      expect(texts).toContain(
        "Active until 2 February · renews then unless you cancel first.",
      );
      expect(texts).toContain(
        "You won&#x27;t be charged again, there is no refund for the coaching already paid, and your access stays until 2 February.",
      );
    });

    it("reads Start program with the publication day and keeps Ends on for a client who cancelled before it", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await scheduleHerCancellation();
      await rig.holdClock(DAY_ONE);
      await expectStatus(programs.publishStoredDraft(clientId), 200);

      // act
      const page = await programs.openClientPage(COACH_SESSION, clientId);

      // assert
      expect(page.status).toBe(200);
      const texts = textNodesOf(await visibleDocument(page));
      expect(readingOf(texts, "Start program")).toBe("2 November");
      expect(readingOf(texts, "Ends on")).toBe("21 January");
      expect(texts).not.toContain("Renews on");
    });

    it("publishes for a waiting client once she has asked to start now", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(WAITING_ADMISSION);
      await expectStatus(
        rig.requestAs(ANA_CLIENT, PROGRAM_START_API, { method: "POST" }),
        200,
      );

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.paidPeriod()).toEqual(
        expect.objectContaining({ status: "active", dayOne: rig.now() }),
      );
    });

    it("publishes and starts her paid period when the provider refuses, and lists her as not confirmed", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await suite.wireMock.stub(stripeRefusesSubscriptionUpdates());

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "published",
        redirectTo: `${coachClientPage(clientId)}/program`,
      });
      expect(await lifecycle.paidPeriod()).toEqual(
        expect.objectContaining({
          status: "active",
          dayOne: rig.now(),
          renewalConfirmedAt: null,
        }),
      );
      expect(await operatorsUnconfirmedRenewals()).toEqual([
        expect.objectContaining({
          client_id: clientId,
          stripe_subscription_id: STRIPE_SUBSCRIPTION_ID,
          day_one: rig.now(),
        }),
      ]);
    });

    it("lists nobody after a publication the provider confirmed", async () => {
      // arrange
      await programs.publishedClient(ANAS_ADMISSION);

      // act
      const listed = await operatorsUnconfirmedRenewals();

      // assert
      expect(listed).toEqual([]);
    });

    it("records day 1 and keeps the end date of a client who cancelled before her program was published", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await scheduleHerCancellation();
      const cancelled = await lifecycle.subscriptionRow();
      const periodBefore = await lifecycle.paidPeriod();

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.paidPeriod()).toEqual({
        status: "cancelled",
        dayOne: rig.now(),
        paidThrough: periodBefore.paidThrough,
        renewalConfirmedAt: null,
      });
      expect(await lifecycle.subscriptionRow()).toEqual(
        expect.objectContaining({ accessEndsAt: cancelled.accessEndsAt }),
      );
      const providerRequests =
        await lifecycle.providerSubscriptionRequests("POST");
      expect(
        providerRequests.map((request) => request.has("trial_end")),
      ).not.toContain(true);
      expect(await clients.standingOf(ANA.email)).toEqual(
        expect.objectContaining({ coachingStatus: "cancelled" }),
      );
    });

    it("keeps her weekly check-in series' first week and adds the weeks up to her new paid-through", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const seriesId = await checkIns.seriesSetUp({
        clientId,
        ...THURSDAY_EVENINGS,
      });
      const weeksBefore = await checkIns.seriesWeekRowsOf(seriesId);
      await rig.holdClock(DAY_ONE);

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      const weeks = await checkIns.seriesWeekRowsOf(seriesId);
      expect(weeks.at(0)).toEqual(weeksBefore.at(0));
      expect(weeks).toHaveLength(weeksBefore.length + 2);
      expect(weeks.at(-1)?.startsAt).toEqual(
        LAST_THURSDAY_BEFORE_PAID_THROUGH_FROM_DAY_ONE,
      );
      expect(await checkIns.seriesRowsOf(clientId)).toEqual([
        expect.objectContaining({ coversUntil: PAID_THROUGH_FROM_DAY_ONE }),
      ]);
    });

    it("gives a client without a weekly check-in series none", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await rig.holdClock(DAY_ONE);

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await checkIns.seriesRowsOf(clientId)).toEqual([]);
      expect(await checkIns.checkInRowsOf(clientId)).toEqual([]);
    });

    it("leaves her not started and tells the provider nothing when the publish is refused", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await programs.saveOverStoredDraft(clientId, programPlan());
      const providerRequests =
        await lifecycle.providerSubscriptionRequests("POST");

      // act
      const response = await programs.publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(409);
      expect(await lifecycle.paidPeriod()).toEqual(
        expect.objectContaining({
          status: "not-started",
          dayOne: null,
          renewalConfirmedAt: null,
        }),
      );
      expect(await lifecycle.providerSubscriptionRequests("POST")).toEqual(
        providerRequests,
      );
    });
  });

  describe("a discard", () => {
    it("removes her program and its draft, answers her page to open, and leaves her ready for a new program", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await clientWithDraft(filledPlan(squat.id));

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "discarded",
        redirectTo: coachClientPage(clientId),
      });
      expect(await programs.programRowsOf(clientId)).toEqual([]);
      expect(await programs.publicationRowsOf(clientId)).toEqual([]);
      const page = await visibleDocument(
        await programs.openClientPage(COACH_SESSION, clientId),
      );
      expect(buildProgramLinkOf(page)).toBeDefined();
      expect((await library.remove(COACH_SESSION, squat.id)).status).toBe(200);
      const created = await programs.create(
        COACH_SESSION,
        clientId,
        PREFILLED_BEGINNER_SETUP,
      );
      expect(created.headers.get("location")).toBe(
        programBuilderPage(clientId),
      );
      expect(await programs.programRowsOf(clientId)).toHaveLength(1);
    });

    it("removes the draft of a client whose coaching has ended, and her page then says her coaching has ended and offers nothing", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await endHerCoaching();

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.programRowsOf(clientId)).toEqual([]);
      const page = await visibleDocument(
        await programs.openClientPage(COACH_SESSION, clientId),
      );
      expect(textNodesOf(page)).toContain("Her coaching has ended.");
      expect(buildProgramLinkOf(page)).toBeUndefined();
    });

    it("refuses to discard a published version 1 and changes nothing", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await expectStatus(programs.publishStoredDraft(clientId), 200);
      const published = await programs.publicationRowsOf(clientId);

      // act
      const response = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "not-a-draft" });
      expect(await programs.publicationRowsOf(clientId)).toEqual(published);
    });
  });

  describe("access", () => {
    it("refuses a signed-in client's publish and discard and changes nothing", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const draft = await storedDraftOf(clientId);
      await rig.provisionClient();

      // act
      const publish = await programs.publish(CLIENT_SESSION, clientId, {
        updatedAt: draft.updatedAt.toISOString(),
        timeZone: LONDON,
      });
      const discard = await programs.discard(CLIENT_SESSION, clientId);

      // assert
      expect(publish.status).toBe(403);
      expect(discard.status).toBe(403);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });

    it("sends a signed-out visitor's publish and discard to sign in and changes nothing", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      const draft = await storedDraftOf(clientId);

      // act
      const publish = await programs.publish(SIGNED_OUT, clientId, {
        updatedAt: draft.updatedAt.toISOString(),
        timeZone: LONDON,
      });
      const discard = await programs.discard(SIGNED_OUT, clientId);

      // assert
      expect(publish.status).toBe(302);
      expect(publish.headers.get("location")).toContain("/sign-in");
      expect(discard.status).toBe(302);
      expect(discard.headers.get("location")).toContain("/sign-in");
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });

    it.each([
      ["a client no one paid for", UNKNOWN_CLIENT_ID],
      ["an id that is not one", "not-a-client-id"],
    ])(
      "answers 404 to a publish and a discard for %s",
      async (_case, clientId) => {
        // arrange
        const request = {
          updatedAt: rig.now().toISOString(),
          timeZone: LONDON,
        };

        // act
        const publish = await programs.publish(
          COACH_SESSION,
          clientId,
          request,
        );
        const discard = await programs.discard(COACH_SESSION, clientId);

        // assert
        expect(publish.status).toBe(404);
        expect(discard.status).toBe(404);
      },
    );
  });

  describe("publishing a later version", () => {
    it("publishes version 2 over version 1, keeps day 1 and her paid period, and leaves exactly one version published", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      const paidPeriod = await lifecycle.paidPeriod();
      const providerRequests =
        await lifecycle.providerSubscriptionRequests("POST");
      await draftSavedOn(clientId, DECEMBER_16, beginnerPlan(squatId));

      // act
      const response = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        status: "published",
        redirectTo: `${coachClientPage(clientId)}/program`,
      });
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
      expect(await lifecycle.paidPeriod()).toEqual(paidPeriod);
      expect(await lifecycle.providerSubscriptionRequests("POST")).toEqual(
        providerRequests,
      );
    });

    it.each(MOVES_HER)(
      "refuses a draft that $name, naming it with the server's now, and changes, sends and records nothing",
      async ({ draft, publishAt, refusal }) => {
        // arrange
        const { clientId, squatId } = await herPublishedBeginnerPlan();
        await draftSavedOn(clientId, DECEMBER_16, draft(squatId));
        const versions = await programs.versionRowsOf(clientId);
        await rig.holdClock(publishAt);

        // act
        const response = await programs.publishStoredDraft(clientId, UTC);

        // assert
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({
          error: "refused",
          refusals: [refusal],
          now: publishAt.toISOString(),
        });
        expect(await programs.versionRowsOf(clientId)).toEqual(versions);
        expect(await updatedEmails()).toEqual([]);
        expect(await laterBellItems()).toEqual([]);
      },
    );

    it.each(MOVES_HER)(
      "saves a draft that $name once it no longer keeps her place",
      async ({ draft, publishAt }) => {
        // arrange
        const { clientId, squatId } = await herPublishedBeginnerPlan();
        await draftSavedOn(clientId, DECEMBER_16, beginnerPlan(squatId));
        await rig.holdClock(publishAt);
        const [stored] = await programs.draftRowsOf(clientId);

        // act
        const response = await programs.saveDraft(COACH_SESSION, clientId, {
          ...NO_TEXTS,
          content: draft(squatId),
          level: "beginner",
          language: "en",
          updatedAt: stored?.updatedAt.toISOString(),
        });

        // assert
        expect(response.status).toBe(200);
        expect(await programs.draftRowsOf(clientId)).toEqual([
          { content: draft(squatId), updatedAt: publishAt },
        ]);
      },
    );

    it.each(MOVES_HER)(
      "publishes a draft that $name once the started blocks are restored",
      async ({ draft, publishAt, restored }) => {
        // arrange
        const { clientId, squatId } = await herPublishedBeginnerPlan();
        await draftSavedOn(clientId, DECEMBER_16, draft(squatId));
        await rig.holdClock(publishAt);
        await expectStatus(programs.publishStoredDraft(clientId, UTC), 409);
        await programs.saveOverStoredDraft(clientId, restored(squatId));

        // act
        const response = await programs.publishStoredDraft(clientId, UTC);

        // assert
        expect(response.status).toBe(200);
        expect(await programs.versionRowsOf(clientId)).toEqual([
          expect.objectContaining({ number: 1, status: "superseded" }),
          expect.objectContaining({ number: 2, status: "published" }),
        ]);
      },
    );

    it("publishes the shortened Hypertrophy once raised by hand to the 4 weeks she has run", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(
        clientId,
        DECEMBER_16,
        beginnerPlanWith(squatId, { hypertrophy: { weeks: 2 } }),
      );
      await rig.holdClock(JANUARY_22);
      await programs.saveOverStoredDraft(
        clientId,
        beginnerPlanWith(squatId, { hypertrophy: { weeks: 4 } }),
      );

      // act
      const response = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(response.status).toBe(200);
      expect(
        (await programs.versionRowsOf(clientId))[1]?.content.plan.blocks.map(
          ({ type, weeks }) => ({ type, weeks }),
        ),
      ).toEqual([
        { type: "foundation", weeks: 4 },
        { type: "hypertrophy", weeks: 4 },
        { type: "deload", weeks: 1 },
      ]);
    });

    it("publishes a draft that changed the sessions of Foundation while she was in it", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(
        clientId,
        DECEMBER_16,
        beginnerPlanWith(squatId, {
          foundation: {
            rows: [
              exerciseRow("foundation-row-1", squatId, {
                slot: "A",
                cues: "Pause at the bottom.",
              }),
            ],
          },
        }),
      );
      await rig.holdClock(JANUARY_4);

      // act
      const response = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(response.status).toBe(200);
    });

    it.each([
      [DECEMBER_17, 200, null],
      [
        DECEMBER_18,
        409,
        [{ code: "sessions-without-exercises", blockId: "hypertrophy" }],
      ],
    ] as const)(
      "on %s answers %i to a draft that leaves Hypertrophy unfilled",
      async (publishAt, status, refusals) => {
        // arrange
        const { clientId, squatId } = await herPublishedBeginnerPlan();
        await draftSavedOn(
          clientId,
          DECEMBER_16,
          beginnerPlanWith(squatId, { hypertrophy: { rows: [] } }),
        );
        await rig.holdClock(publishAt);

        // act
        const response = await programs.publishStoredDraft(clientId, UTC);

        // assert
        expect(response.status).toBe(status);
        if (refusals) {
          expect(await response.json()).toEqual({
            error: "refused",
            refusals,
            now: publishAt.toISOString(),
          });
        }
      },
    );

    it("never refuses an ended Foundation for being unfilled", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(
        clientId,
        DECEMBER_16,
        beginnerPlanWith(squatId, { foundation: { rows: [] } }),
      );
      await rig.holdClock(JANUARY_4);

      // act
      const response = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(response.status).toBe(200);
    });

    it("refuses once her coaching has ended, as for version 1, and keeps the draft", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(clientId, DECEMBER_16, beginnerPlan(squatId));
      await endHerCoaching();
      const versions = await programs.versionRowsOf(clientId);

      // act
      const response = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: "refused",
        refusals: [{ code: "coaching-ended" }],
        now: DECEMBER_16.toISOString(),
      });
      expect(await programs.versionRowsOf(clientId)).toEqual(versions);
    });

    it("refuses a publish from an older copy of the draft as changed elsewhere", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(clientId, DECEMBER_16, beginnerPlan(squatId));
      const olderCopy = await storedDraftOf(clientId);
      await holdClockAfter(olderCopy.updatedAt);
      await programs.saveOverStoredDraft(clientId, beginnerPlan(squatId));
      const versions = await programs.versionRowsOf(clientId);

      // act
      const response = await programs.publish(COACH_SESSION, clientId, {
        updatedAt: olderCopy.updatedAt.toISOString(),
        timeZone: UTC,
      });

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "changed-elsewhere" });
      expect(await programs.versionRowsOf(clientId)).toEqual(versions);
    });

    it("publishes once when two publishes of the same draft race, and tells her once", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(clientId, DECEMBER_16, beginnerPlan(squatId));
      const draft = await storedDraftOf(clientId);
      const request = {
        updatedAt: draft.updatedAt.toISOString(),
        timeZone: UTC,
      };

      // act
      const responses = await Promise.all([
        programs.publish(COACH_SESSION, clientId, request),
        programs.publish(COACH_SESSION, clientId, request),
      ]);

      // assert
      const answers = await Promise.all(
        responses.map(async (response) => ({
          status: response.status,
          body: (await response.json()) as unknown,
        })),
      );
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
      expect(answers.find(({ status }) => status === 409)?.body).toEqual({
        error: expect.stringMatching(/^(changed-elsewhere|not-a-draft)$/),
      });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "superseded" }),
        expect.objectContaining({ number: 2, status: "published" }),
      ]);
      expect(await updatedEmails()).toHaveLength(1);
      expect(await laterBellItems()).toHaveLength(1);
    });

    it("judges what has started on the day of the time zone the coach's browser sends", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(
        clientId,
        DECEMBER_16,
        programPlan(
          beginnerBlock(squatId, "foundation"),
          beginnerBlock(squatId, "deload"),
        ),
      );
      await rig.holdClock(NEW_YEAR_DAWN);

      // act
      const inUtc = await programs.publishStoredDraft(clientId, UTC);
      const inAuckland = await programs.publishStoredDraft(
        clientId,
        "Pacific/Auckland",
      );

      // assert
      expect(inUtc.status).toBe(409);
      expect(await inUtc.json()).toEqual({
        error: "refused",
        refusals: [
          {
            code: "started-block-missing",
            originId: "hypertrophy",
            place: 2,
            type: "hypertrophy",
          },
        ],
        now: NEW_YEAR_DAWN.toISOString(),
      });
      expect(inAuckland.status).toBe(200);
    });

    it("emails her once that her program was updated and puts one item in her bell, and nothing in the coach's", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await draftSavedOn(clientId, DECEMBER_16, beginnerPlan(squatId));

      // act
      const response = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(response.status).toBe(200);
      const emails = await updatedEmails();
      expect(emails).toHaveLength(1);
      expect(emails[0].to).toBe(ANA.email);
      expect(emails[0].html).toContain(PROGRAM_PAGE_URL);
      expect(await laterBellItems()).toEqual([
        expect.objectContaining({ kind: PROGRAM_PUBLISHED, unread: true }),
      ]);
      expect(
        await notifications.entriesOf(COACH_SESSION, PROGRAM_PUBLISHED),
      ).toEqual([]);
    });

    it("still plays an exercise version 2 dropped, and plays one only a draft of version 3 uses once that draft is published", async () => {
      // arrange
      await rig.holdClock(VERSION_ONE_AT);
      const squat = await playable("Back squat");
      const lunge = await playable("Walking lunge");
      const press = await playable("Leg press");
      const clientId = await programs.beginnerPlanPublishedOn(
        VERSION_ONE_AT,
        beginnerPlanWith(squat.exerciseId, {
          deload: { rows: [exerciseRow("deload-row-1", lunge.exerciseId)] },
        }),
      );
      await draftSavedOn(clientId, DECEMBER_16, beginnerPlan(squat.exerciseId));
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
      await holdClockAfter(DECEMBER_16);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        beginnerPlanWith(squat.exerciseId, {
          deload: { rows: [exerciseRow("deload-row-1", press.exerciseId)] },
        }),
      );

      // act
      const dropped = await programs.openOwnExerciseVideo(ANA_CLIENT, lunge);
      const draftOnly = await programs.openOwnExerciseVideo(ANA_CLIENT, press);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
      const published = await programs.openOwnExerciseVideo(ANA_CLIENT, press);

      // assert
      expect(dropped.status).toBe(200);
      expect(draftOnly.status).toBe(404);
      expect(published.status).toBe(200);
    });

    it("publishes a block added after the plan ran out once it is filled, keeping day 1, and refuses it while unfilled", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      await rig.holdClock(MARCH_10);
      const started = await programs.startVersion(clientId, COACH_SESSION);
      await programs.saveOverStoredDraft(
        clientId,
        programPlan(
          ...beginnerBlocks(squatId),
          planBlock({
            id: "added",
            type: "hypertrophy",
            weeks: 4,
            days: sessionOnTuesday("added"),
          }),
        ),
      );
      const unfilled = await programs.publishStoredDraft(clientId, UTC);
      await programs.saveOverStoredDraft(
        clientId,
        programPlan(
          ...beginnerBlocks(squatId),
          planBlock({
            id: "added",
            type: "hypertrophy",
            weeks: 4,
            days: sessionOnTuesday("added"),
            rows: [exerciseRow("added-row-1", squatId, { slot: "A" })],
          }),
        ),
      );

      // act
      const filled = await programs.publishStoredDraft(clientId, UTC);

      // assert
      expect(started.status).toBe(200);
      expect(unfilled.status).toBe(409);
      expect(await unfilled.json()).toEqual({
        error: "refused",
        refusals: [{ code: "sessions-without-exercises", blockId: "added" }],
        now: MARCH_10.toISOString(),
      });
      expect(filled.status).toBe(200);
      const [, published] = await programs.publicationRowsOf(clientId);
      expect(published).toEqual({
        number: 2,
        status: "published",
        publishedAt: MARCH_10,
        dayOne: VERSION_ONE_AT,
      });
      const [, version] = await programs.versionRowsOf(clientId);
      expect(
        version?.content.plan.blocks.reduce(
          (weeks, block) => weeks + block.weeks,
          0,
        ),
      ).toBe(15);
    });

    it("answers that there is no draft to a save, a publish and a discard once version 1 is published, and changes nothing", async () => {
      // arrange
      const { clientId, squatId } = await herPublishedBeginnerPlan();
      const versions = await programs.versionRowsOf(clientId);

      // act
      const save = await programs.saveDraft(COACH_SESSION, clientId, {
        ...NO_TEXTS,
        content: beginnerPlan(squatId),
        level: "beginner",
        language: "en",
        updatedAt: VERSION_ONE_AT.toISOString(),
      });
      const publish = await programs.publish(COACH_SESSION, clientId, {
        updatedAt: VERSION_ONE_AT.toISOString(),
        timeZone: UTC,
      });
      const discard = await programs.discard(COACH_SESSION, clientId);

      // assert
      expect([save.status, publish.status, discard.status]).toEqual([
        409, 409, 409,
      ]);
      expect([
        await save.json(),
        await publish.json(),
        await discard.json(),
      ]).toEqual([
        { error: "not-a-draft" },
        { error: "not-a-draft" },
        { error: "not-a-draft" },
      ]);
      expect(await programs.versionRowsOf(clientId)).toEqual(versions);
    });
  });
});

async function clientWithDraft(
  content: unknown,
  purchase: Purchase = FIRST_PURCHASE,
  setup: ProgramSetupRequest = PREFILLED_BEGINNER_SETUP,
): Promise<string> {
  const clientId = await programs.approvedClient(
    ANA_CLIENT,
    regularSubmission(),
    { visitor: ANA, purchase },
  );
  await programs.start(clientId, setup);
  await programs.saveOverStoredDraft(clientId, content);

  return clientId;
}

/** Her draft holds tahini she is allergic to and an unchecked banana on a Monday off its target, every other day empty; kiwi is in her own words. */
async function clientWithEveryFoodWarning(): Promise<string> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const tahini = await foods.createAccepted(COACH_SESSION, {
    ...BANANA,
    name: "Tahini",
    allergens: ["sesame"],
  });
  const banana = await foods.createAccepted(COACH_SESSION, BANANA);
  const clientId = await programs.approvedClient(
    ANA_CLIENT,
    submissionReportingAllergies(["Sesame", "kiwi"]),
  );
  await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
  await programs.saveOverStoredDraft(clientId, {
    ...filledPlan(squat.id),
    nutrition: {
      dailyTargets: DAILY_TARGETS,
      mealPlan: {
        ...MEAL_PLAN,
        filledMeals: MEAL_PLAN.meals.map(({ id: mealId }) => ({
          day: "mon",
          mealId,
          items: [tahini, banana].map((food) => ({
            ...placedFoodOf(food),
            id: `${mealId}-${food.id}`,
          })),
        })),
      },
    },
  });

  return clientId;
}

async function herWorkStart(): Promise<Date> {
  const [period] = await lifecycle.subscriptionPeriod();

  if (!period) {
    throw new Error("She has no coaching subscription.");
  }

  return period.programStartsAt;
}

function startOfUtcDay(instant: Date): number {
  return Date.UTC(
    instant.getUTCFullYear(),
    instant.getUTCMonth(),
    instant.getUTCDate(),
  );
}

async function storedDraftOf(clientId: string): Promise<DraftRow> {
  const [draft] = await programs.draftRowsOf(clientId);

  if (!draft) {
    throw new Error("Her program holds no draft.");
  }

  return draft;
}

async function holdClockAfter(instant: Date): Promise<void> {
  await rig.holdClock(new Date(instant.getTime() + 60_000));
}

async function expectStatus(
  sending: Promise<Response>,
  status: number,
): Promise<void> {
  const response = await sending;

  if (response.status !== status) {
    throw new Error(
      `Expected ${status}, the request answered ${response.status}: ${await response.text()}`,
    );
  }
}

async function readyEmails() {
  const emails = await suite.sentEmails();

  return emails.filter((email) => email.subject === READY_SUBJECT);
}

function programPublishedItemCount(): Promise<number> {
  return suite.postgres.countRows({
    tableName: "app.notifications",
    values: [PROGRAM_PUBLISHED],
    whereClause: "kind = $1",
  });
}

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_publishing_coaching_ended",
    type: "customer.subscription.deleted",
    object: stripeSubscriptionObject({
      status: "canceled",
      ended_at: toUnixSeconds(rig.now()),
    }),
  });

  if (response.status !== 200) {
    throw new Error(`Ending her coaching answered ${response.status}.`);
  }
}

async function scheduleHerCancellation(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_publishing_cancellation_scheduled",
    type: "customer.subscription.updated",
    object: stripeSubscriptionObject({
      cancel_at: toUnixSeconds(PAID_THROUGH),
    }),
    previousAttributes: { cancel_at: null },
  });

  if (response.status !== 200) {
    throw new Error(`Scheduling her cancellation answered ${response.status}.`);
  }
}

function readingOf(texts: string[], label: string): string | undefined {
  return texts[texts.indexOf(label) + 1];
}

function buildProgramLinkOf(page: string): string | undefined {
  return /<a[^>]*>Build program<\/a>/.exec(page)?.[0];
}

async function activeClientsListNames(): Promise<string[]> {
  const response = await rig.requestAs(
    COACH_SESSION,
    "/coach/clients?status=active",
  );

  return textNodesOf(await visibleDocument(response));
}

function operatorsUnconfirmedRenewals(): Promise<Record<string, unknown>[]> {
  return suite.postgres.queryRows<Record<string, unknown>>({
    sql: OPERATORS_UNCONFIRMED_RENEWALS,
    values: [],
  });
}

/** Her client id and the exercise her plan uses: the beginner plan, every block filled, published as version 1 on 4 December 2026. */
async function herPublishedBeginnerPlan(): Promise<{
  clientId: string;
  squatId: string;
}> {
  await rig.holdClock(VERSION_ONE_AT);
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.beginnerPlanPublishedOn(
    VERSION_ONE_AT,
    beginnerPlan(squat.id),
  );

  return { clientId, squatId: squat.id };
}

/** Starts her next version on the day, or continues its draft, and saves the content over it. */
async function draftSavedOn(
  clientId: string,
  instant: Date,
  content: unknown,
): Promise<void> {
  await rig.holdClock(instant);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  await programs.saveOverStoredDraft(clientId, content);
}

function beginnerBlock(
  exerciseId: string,
  id: BeginnerBlockId,
  changes: Partial<BlockOptions> = {},
) {
  return planBlock({
    id,
    type: id,
    weeks: BEGINNER_WEEKS[id],
    days: sessionOnTuesday(id),
    rows: [exerciseRow(`${id}-row-1`, exerciseId, { slot: "A" })],
    ...changes,
  });
}

function beginnerBlocks(exerciseId: string, changes: BeginnerChanges = {}) {
  return (Object.keys(BEGINNER_WEEKS) as BeginnerBlockId[]).map((id) =>
    beginnerBlock(exerciseId, id, changes[id]),
  );
}

function beginnerPlanWith(exerciseId: string, changes: BeginnerChanges) {
  return programPlan(...beginnerBlocks(exerciseId, changes));
}

async function updatedEmails() {
  const emails = await suite.sentEmails();

  return emails.filter((email) => email.subject === UPDATED_SUBJECT);
}

async function laterBellItems() {
  const entries = await notifications.entriesOf(ANA_CLIENT, PROGRAM_PUBLISHED);

  return entries.filter(({ facts }) => facts.publication === "later");
}

async function playable(name: string): Promise<PlayableExercise> {
  return library.playableExercise(
    { ...BACK_SQUAT, name },
    {
      name: "demo.mp4",
      type: "video/mp4",
      bytes: new Uint8Array(await readFile(LANDSCAPE_SAMPLE_VIDEO_PATH)),
    },
  );
}
