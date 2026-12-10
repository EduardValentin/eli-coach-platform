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
} from "~integration-test-config/client-onboarding-journey";
import { ClientsJourney } from "~integration-test-config/clients-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "~integration-test-config/exercise-library-journey";
import { NotificationsJourney } from "~integration-test-config/notifications-journey";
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
  coachClientPage,
  exerciseRow,
  intervalsSegment,
  planBlock,
  type DayEntry,
  programBuilderPage,
  SIGNED_OUT,
  TrainingProgramsJourney,
  type DraftRow,
  type ProgramSetupRequest,
} from "~integration-test-config/training-programs-journey";
import {
  resendFailsWithoutVerdict,
  resendRejects,
} from "~integration-test-config/wire-mock/expectations/resend-emails";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const clients = new ClientsJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);
const notifications = new NotificationsJourney(rig);

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_publishing_client",
  subjectId: "user_publishing_client",
};

const WAITING_PURCHASE: Purchase = {
  ...FIRST_PURCHASE,
  startChoice: "waiting",
};

const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const LONDON = "Europe/London";

const READY_SUBJECT = "Your program is ready";

const PROGRAM_PUBLISHED = "program.published";

const PROGRAM_PAGE_URL = "https://localhost:3000/client/program";

const BUCHAREST = "Europe/Bucharest";

const PAID_THROUGH = new Date("2027-01-21T08:00:00.000Z");

const ONE_HOUR = 3_600_000;

const ONE_DAY = 24 * ONE_HOUR;

const PREFILLED_BEGINNER_SETUP: ProgramSetupRequest = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Full gym", "Dumbbells"],
};

const BACK_SQUAT: ExerciseFields = {
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  primaryMuscles: ["Quadriceps", "Glutes"],
  secondaryMuscles: ["Core"],
  equipment: ["Barbell", "Squat rack"],
  difficulty: "Intermediate",
  pattern: "squat",
  role: "main-compound",
  tags: ["Strength"],
  cues: "",
};

function sessionOnTuesday(id: string): Record<string, DayEntry> {
  return { tue: { kind: "session", sessionId: `${id}-a` } };
}

function cardioOnSunday(id: string): Record<string, DayEntry> {
  return { sun: { kind: "cardio", cardioId: `${id}-walk` } };
}

function plan(...blocks: ReturnType<typeof planBlock>[]) {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

/** One Foundation block whose Sunday cardio day holds a single intervals segment with one item for each given exercise. */
function intervalsPlan(exerciseIds: string[]) {
  return plan(
    planBlock({
      id: "b1",
      type: "foundation",
      weeks: 3,
      days: cardioOnSunday("b1"),
      cardioSegments: [intervalsSegment("b1-intervals", exerciseIds)],
    }),
  );
}

/** A filled Foundation block of three weeks, then a Hypertrophy block beginning in week 4 whose session is still empty. */
function filledPlan(exerciseId: string) {
  return plan(
    planBlock({
      id: "block-1",
      type: "foundation",
      weeks: 3,
      days: sessionOnTuesday("block-1"),
      rows: [exerciseRow("row-1", exerciseId, { slot: "A" })],
    }),
    planBlock({
      id: "block-2",
      type: "hypertrophy",
      weeks: 4,
      days: sessionOnTuesday("block-2"),
    }),
  );
}

/** A filled Foundation block, then a Strength block for a beginner with sessions on two days in a row: warnings, and nothing that refuses. */
function filledPlanWithWarnings(exerciseId: string) {
  return plan(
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

describe("publishing version 1 of a client's program, and discarding its draft", () => {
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
      ["a plan with no blocks", () => plan(), [{ code: "no-blocks" }]],
      [
        "a Foundation block that is not the first block",
        () =>
          plan(
            planBlock({ id: "b1", type: "hypertrophy", weeks: 4 }),
            planBlock({ id: "b2", type: "foundation", weeks: 3 }),
          ),
        [{ code: "foundation-not-first", blockId: "b2" }],
      ],
      [
        "a plan that starts with a Deload",
        () =>
          plan(
            planBlock({ id: "b1", type: "deload", weeks: 1 }),
            planBlock({ id: "b2", type: "hypertrophy", weeks: 4 }),
          ),
        [{ code: "starts-with-deload", blockId: "b1" }],
      ],
      [
        "two Deloads in a row",
        () =>
          plan(
            planBlock({ id: "b1", type: "hypertrophy", weeks: 4 }),
            planBlock({ id: "b2", type: "deload", weeks: 1 }),
            planBlock({ id: "b3", type: "deload", weeks: 1 }),
          ),
        [{ code: "consecutive-deloads", blockId: "b3" }],
      ],
      [
        "a session without an exercise in a block beginning in week 1",
        () =>
          plan(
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
          plan(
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
          plan(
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
          plan(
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
        const response = await publishStoredDraft(clientId);

        // assert
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({ error: "refused", refusals });
        expect(await programs.publicationRowsOf(clientId)).toEqual([
          { number: 1, status: "draft", publishedAt: null, dayOne: null },
        ]);
      },
    );

    it("refuses the day before her start date, naming when publishing opens", async () => {
      // arrange
      const clientId = await waitingClientWithFilledDraft();
      const workStart = await herWorkStart();
      await rig.holdClock(new Date(workStart.getTime() - ONE_DAY));

      // act
      const response = await publishStoredDraft(clientId);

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
      });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });

    it("publishes on the day of her start date, before its hour", async () => {
      // arrange
      const clientId = await waitingClientWithFilledDraft();
      const workStart = await herWorkStart();
      await rig.holdClock(new Date(workStart.getTime() - 2 * ONE_HOUR));

      // act
      const response = await publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ status: "published" }),
      ]);
    });

    it("reads the day in the time zone the request names: still the day before in London, already her start day in Bucharest", async () => {
      // arrange
      const clientId = await waitingClientWithFilledDraft();
      const workStart = await herWorkStart();
      await rig.holdClock(new Date(startOfUtcDay(workStart) - ONE_HOUR));

      // act
      const inLondon = await publishStoredDraft(clientId, LONDON);
      const inBucharest = await publishStoredDraft(clientId, BUCHAREST);

      // assert
      expect(inLondon.status).toBe(409);
      expect(inBucharest.status).toBe(200);
    });

    it("refuses once her coaching has ended", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();
      await endHerCoaching();

      // act
      const response = await publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: "refused",
        refusals: [{ code: "coaching-ended" }],
      });
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        { number: 1, status: "draft", publishedAt: null, dayOne: null },
      ]);
    });

    it("publishes for a cancelled client whose paid period still runs", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();
      await scheduleHerCancellation();

      // act
      const response = await publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
    });
  });

  describe("a publish", () => {
    it("publishes a filled draft with nothing else wrong at the server's time, which becomes her day 1, and answers the program page to open", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();

      // act
      const response = await publishStoredDraft(clientId);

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
      const response = await publishStoredDraft(clientId);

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

    it("publishes a cardio day whose intervals segment names an exercise", async () => {
      // arrange
      const walk = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await clientWithDraft(intervalsPlan([walk.id]));

      // act
      const response = await publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
    });

    it("refuses any later save of the published version and keeps its content", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();
      const draft = await storedDraftOf(clientId);
      await expectStatus(publishStoredDraft(clientId), 200);
      const published = await programs.versionRowsOf(clientId);

      // act
      const response = await programs.saveDraft(COACH_SESSION, clientId, {
        content: plan(),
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
      const clientId = await clientWithFilledDraft();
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
    });

    it("emails her once and puts one item in her bell when version 1 is published", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();

      // act
      const response = await publishStoredDraft(clientId);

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

    it("leaves her client status and subscription as they were", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();
      const standingBefore = await clients.standingOf(ANA.email);
      const subscriptionBefore = await lifecycle.subscriptionRow();

      // act
      const response = await publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await clients.standingOf(ANA.email)).toEqual(standingBefore);
      expect(await lifecycle.subscriptionRow()).toEqual(subscriptionBefore);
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
      await publishStoredDraft(clientId);

      // assert
      const [email] = await readyEmails();
      expect(email.html).toContain('lang="en"');
      expect(email.html).not.toContain("Back squat");
      expect(email.html).not.toContain("Foundation");
      expect(email.html).not.toContain("Version 1");
    });

    it("puts nothing in the coach's bell or in another client's", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();

      // act
      await publishStoredDraft(clientId);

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
          const clientId = await clientWithDraft(plan());

          return publishStoredDraft(clientId);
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
      const clientId = await clientWithFilledDraft();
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
      const clientId = await clientWithFilledDraft();
      const [program] = await programs.programRowsOf(clientId);
      await suite.wireMock.stub(
        resendRejects(`program-publication:${program.id}:1`),
      );

      // act
      const response = await publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
      expect(await programPublishedItemCount()).toBe(1);
    });

    it("publishes and records the bell item when the email provider gives no verdict", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();
      const [program] = await programs.programRowsOf(clientId);
      await suite.wireMock.stub(
        resendFailsWithoutVerdict(`program-publication:${program.id}:1`),
      );

      // act
      const response = await publishStoredDraft(clientId);

      // assert
      expect(response.status).toBe(200);
      expect(await programs.publicationRowsOf(clientId)).toEqual([
        expect.objectContaining({ number: 1, status: "published" }),
      ]);
      expect(await programPublishedItemCount()).toBe(1);
    });

    it("answers a bad request for a time zone the runtime does not know and for a body it cannot read, publishing nothing", async () => {
      // arrange
      const clientId = await clientWithFilledDraft();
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
      const clientId = await clientWithFilledDraft();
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
      const clientId = await clientWithFilledDraft();
      await expectStatus(publishStoredDraft(clientId), 200);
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
      const clientId = await clientWithFilledDraft();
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
      const clientId = await clientWithFilledDraft();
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

async function clientWithFilledDraft(): Promise<string> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);

  return clientWithDraft(filledPlan(squat.id));
}

async function waitingClientWithFilledDraft(): Promise<string> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);

  return clientWithDraft(filledPlan(squat.id), WAITING_PURCHASE);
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

async function publishStoredDraft(
  clientId: string,
  timeZone: string = LONDON,
): Promise<Response> {
  const draft = await storedDraftOf(clientId);

  return programs.publish(COACH_SESSION, clientId, {
    updatedAt: draft.updatedAt.toISOString(),
    timeZone,
  });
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

function buildProgramLinkOf(page: string): string | undefined {
  return /<a[^>]*>Build program<\/a>/.exec(page)?.[0];
}
