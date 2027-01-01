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
  completeAnswers,
  givenConsents,
  REGULAR_LAST_PERIOD_START,
  type OnboardingSubmission,
} from "~integration-test-config/client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "~integration-test-config/exercise-library-journey";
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
  SubscriptionsJourney,
} from "~integration-test-config/subscriptions-journey";
import {
  beginnerPlan as datedBeginnerPlan,
  clientSessionOf,
  exerciseRow,
  DAILY_TARGETS,
  intervalsSegment,
  planBlock,
  programBuilderPage,
  programPage,
  programPlan,
  programSetupPage,
  SIGNED_OUT,
  TrainingProgramsJourney,
  type ProgramSetupRequest,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_program_page_client",
  subjectId: "user_program_page_client",
};

const UNKNOWN_CLIENT_ID = "0b8d2f7e-2f55-4d3e-9d7c-7d7a3f1c2b10";

const FRIDAY_NOON = new Date("2026-12-04T12:00:00.000Z");

const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

const VERSION_THREE_STARTED_AT = new Date("2026-12-18T12:00:00.000Z");

const PROGRAM_PAGE_ROUTE = "/pages/client-program/client-program";

const HYPERTROPHY_WARNING = "Block 2 starts in 14 days, not filled";

const UTC = "UTC";

const SETUP: ProgramSetupRequest = {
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

/** `calibrated-hypertrophy` opens Hypertrophy with a calibration week; `unwritten-deload` leaves the Deload without an exercise; `weight-typed-in-week-3` types 60 kg for Foundation's set 1 in week 3. */
type PlanVariant =
  | "written"
  | "calibrated-hypertrophy"
  | "unwritten-deload"
  | "intervals-on-wednesday"
  | "weight-typed-in-week-3";

/** The beginner plan: Foundation for 4 weeks, Hypertrophy for 6, then a one-week Deload, 11 weeks in all. */
function beginnerPlan(exerciseId: string, variant: PlanVariant = "written") {
  const planned = (id: string, type: string, weeks: number) => {
    const withIntervals =
      variant === "intervals-on-wednesday" && id === "block-1";
    const withTypedWeight =
      variant === "weight-typed-in-week-3" && id === "block-1";

    return planBlock({
      id,
      type,
      weeks,
      rows: [
        exerciseRow(`${id}-row`, exerciseId, {
          slot: "A",
          ...(withTypedWeight && {
            weekChanges: {
              3: { typed: { [`${id}-row-set-1`]: { weightKg: 60 } } },
            },
          }),
        }),
      ],
      days: {
        tue: { kind: "session", sessionId: `${id}-a` },
        ...(withIntervals && { wed: { kind: "cardio", cardioId: "walk" } }),
      },
      ...(withIntervals && {
        cardioSession: { id: "walk", name: "Intervals" },
        cardioSegments: [intervalsSegment("walk-intervals", [exerciseId])],
      }),
    });
  };
  const deload =
    variant === "unwritten-deload"
      ? planBlock({ id: "block-3", type: "deload", weeks: 1 })
      : planned("block-3", "deload", 1);

  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: {
      blocks: [
        planned("block-1", "foundation", 4),
        {
          ...planned("block-2", "hypertrophy", 6),
          calibrationWeek: variant === "calibrated-hypertrophy",
        },
        deload,
      ],
    },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

function submissionWithCheckInDay(checkInDay: string): OnboardingSubmission {
  const answers = completeAnswers(REGULAR_LAST_PERIOD_START);

  return {
    answers: {
      ...answers,
      "nutrition-lifestyle": { ...answers["nutrition-lifestyle"], checkInDay },
    },
    consents: givenConsents(),
  };
}

describe("the coach's program page", () => {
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

  describe("once version 1 is published", () => {
    it("reads week 1 of 11 ending 18 February and the version, on the day of a publish at noon UTC on Friday 4 December 2026", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toEqual(
        expect.arrayContaining([
          "Program",
          "Version 1 · published 4 December",
          "Plan",
          "Week 1 of 11",
          "ends 18 February",
          "Versions",
        ]),
      );
    });

    it.each([
      ["2026-12-10T23:59:00.000Z", "Week 1 of 11"],
      ["2026-12-11T00:00:00.000Z", "Week 2 of 11"],
    ])(
      "reads the week by the server's clock: at %s it is %s",
      async (instant, week) => {
        // arrange
        const clientId = await clientPublishedAt(FRIDAY_NOON);
        await rig.holdClock(new Date(instant));

        // act
        const page = await programPageTexts(clientId);

        // assert
        expect(page).toContain(week);
      },
    );

    it("says the plan ended on its last day after it", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);
      await rig.holdClock(new Date("2027-02-19T12:00:00.000Z"));

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("Ended 18 February");
      expect(page).not.toContain("ends 18 February");
      expect(page).not.toContain("Next check-in form");
    });

    it("names no next check-in form day and no form-day key in the week of 21 December for a client whose preferred check-in day is Monday", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON, {
        submission: submissionWithCheckInDay("Monday"),
      });
      await rig.holdClock(new Date("2026-12-21T09:00:00.000Z"));

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("Week 3 of 11");
      expect(page).not.toContain("Next check-in form");
      expect(page.join(" ")).not.toMatch(/check-in form day|every two weeks/i);
    });

    it("reads the week card of the week she is in, with its dates", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);
      await rig.holdClock(new Date("2026-12-16T10:00:00.000Z"));

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toEqual(
        expect.arrayContaining([
          "Plan week 2 of 11",
          "11–17\u00a0Dec\u00a02026",
        ]),
      );
    });

    it("reads a week whose block has no exercise as not written yet at the week the address names", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON, {
        variant: "unwritten-deload",
      });

      // act
      const page = await programPageTexts(clientId, "?week=11");

      // assert
      expect(page).toEqual(
        expect.arrayContaining([
          "Plan week 11 of 11",
          "This block isn&#x27;t written yet",
          "Deload has no sessions. It must be published before it starts on 12 February.",
        ]),
      );
    });

    it("marks the calibration week at the week the address names", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON, {
        variant: "calibrated-hypertrophy",
      });

      // act
      const page = await programPageTexts(clientId, "?week=5");

      // assert
      expect(page).toEqual(
        expect.arrayContaining(["Plan week 5 of 11", "Calibration week"]),
      );
    });

    it("reads a session day of week 1 at the address that names it, with her library's exercise and the row's stored reps", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const page = await programPageTexts(clientId, "?week=1&day=tue");

      // assert
      const openedDay = page.slice(page.lastIndexOf("Tuesday 8 December"));
      expect(openedDay[1]).toBe("Full Body A");
      expect(openedDay.join(" ")).toContain("A Back squat");
      expect(openedDay).toContain("8–10");
    });

    it("hands the published version's weekly changes to the program page", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON, {
        variant: "weight-typed-in-week-3",
      });

      // act
      const week3 = await programPageTexts(clientId, "?week=3&day=tue");
      const week2 = await programPageTexts(clientId, "?week=2&day=tue");

      // assert
      expect(openedDayOf(week3, "Tuesday 22 December").join(" ")).toContain(
        "Set 1 10 2 60 kg",
      );
      const openedWeek2 = openedDayOf(week2, "Tuesday 15 December");
      expect(openedWeek2).toContain("Sets for Back squat");
      expect(openedWeek2).not.toContain("kg");
    });

    it("reads a version saved without weekly changes as before", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const page = await programPageTexts(clientId, "?week=3&day=tue");

      // assert
      const openedDay = openedDayOf(page, "Tuesday 22 December");
      expect(openedDay.join(" ")).toContain("A Back squat");
      expect(openedDay.join(" ")).toContain("Set 1 10 2");
      expect(openedDay).not.toContain("Weight");
    });

    it("keeps reading an exercise she archives, marked archived, and reads it as before once she restores it", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await clientPublishedAt(FRIDAY_NOON, {
        exerciseId: squat.id,
      });
      await library.archive(COACH_SESSION, squat.id);

      // act
      const archived = openedDayOf(
        await programPageTexts(clientId, "?week=1&day=tue"),
      );
      await library.restore(COACH_SESSION, squat.id);
      const restored = openedDayOf(
        await programPageTexts(clientId, "?week=1&day=tue"),
      );

      // assert
      expect(archived.join(" ")).toContain("A Back squat archived");
      expect(archived).toContain("8–10");
      expect(restored.join(" ")).toContain("A Back squat");
      expect(restored).toContain("8–10");
      expect(restored).not.toContain("archived");
    });

    it("reads a cardio day with an intervals segment at the address that names it: its heading, rounds and length, the exercise's work and the easy time", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON, {
        variant: "intervals-on-wednesday",
      });

      // act
      const page = await programPageTexts(clientId, "?week=1&day=wed");

      // assert
      const openedDay = page.slice(page.lastIndexOf("Wednesday 9 December"));
      expect(openedDay).toContain("Intervals");
      expect(openedDay.join(" ")).toContain("8 rounds · 16 min");
      expect(openedDay.join(" ")).toContain("Back squat");
      expect(openedDay.join(" ")).toContain("30 s then 1:30 easy");
    });

    it("leads the plan with the focus and leaves the nutrition notes out of the page", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON, {
        texts: {
          header: {
            title: "",
            focus: "Build the habit of three sessions a week.",
            personalNote: "",
          },
          nutritionNotes: "Eat protein at every meal.",
        },
      });

      // act
      const page = await programPageTexts(clientId);

      // assert
      const focus = page.indexOf("Focus");
      expect(page.slice(focus, focus + 2)).toEqual([
        "Focus",
        "Build the habit of three sessions a week.",
      ]);
      expect(page).not.toContain("Eat protein at every meal.");
      expect(page).not.toContain("Personal note");
    });

    it("links each week of her client page's timeline to the program page on that week", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const page = await visibleDocument(
        await programs.openClientPage(COACH_SESSION, clientId),
      );

      // assert
      expect(page).toContain(`href="${programPage(clientId)}?week=3"`);
      expect(page).toContain(`href="${programPage(clientId)}?week=11"`);
    });

    it("shows the same summary on her client page, with the way to the program page", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const page = await visibleDocument(
        await programs.openClientPage(COACH_SESSION, clientId),
      );

      // assert
      expect(textNodesOf(page)).toEqual(
        expect.arrayContaining([
          "Week 1 of 11",
          "ends 18 February",
          "Version 1",
          "published 4 December",
          "View program",
        ]),
      );
      expect(page).toContain(`href="${programPage(clientId)}"`);
      expect(page).not.toContain("Next check-in form");
    });

    it("leads the builder's and the setup's addresses to the program page", async () => {
      // arrange
      const clientId = await clientPublishedAt(FRIDAY_NOON);

      // act
      const builder = await programs.openBuilder(COACH_SESSION, clientId);
      const setup = await programs.openSetup(COACH_SESSION, clientId);
      const afterSetup = await programs.openBuilder(COACH_SESSION, clientId);

      // assert
      expect(builder.status).toBe(302);
      expect(builder.headers.get("location")).toBe(programPage(clientId));
      expect(setup.status).toBe(302);
      expect(setup.headers.get("location")).toBe(programBuilderPage(clientId));
      expect(afterSetup.headers.get("location")).toBe(programPage(clientId));
    });
  });

  describe("before the first publication", () => {
    it("says no version is published yet and promises she sees it once it is", async () => {
      // arrange
      const clientId = await clientWithDraft();

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toEqual(
        expect.arrayContaining([
          "No published version yet",
          "Version 1 is a draft. Ana sees her program once you publish it.",
          "Continue draft",
        ]),
      );
      expect(page).not.toContain("Versions");
    });

    it("says her coaching has ended in place of the promise once it has", async () => {
      // arrange
      const clientId = await clientWithDraft();
      await endHerCoaching();

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("Version 1 is a draft. Her coaching has ended.");
    });
  });

  describe("for a client with no program", () => {
    it("says her program waits for her answers to be approved, with no way to build it", async () => {
      // arrange
      const clientId = await programs.submittedClient(ANA_CLIENT);

      // act
      const response = await programs.openProgramPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      const texts = textNodesOf(page);
      expect(response.status).toBe(200);
      expect(page).toContain("<title>Ana’s program | Evoa</title>");
      expect(texts).toEqual(
        expect.arrayContaining([
          "No program yet",
          "The program opens once her answers are approved.",
        ]),
      );
      expect(texts).not.toContain("Build program");
      expect(await clientPageTexts(clientId)).toEqual(
        expect.arrayContaining([
          "No program yet",
          "The program opens once her answers are approved.",
        ]),
      );
    });

    it("offers to build her program once her answers are approved", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);

      // act
      const response = await programs.openProgramPage(COACH_SESSION, clientId);

      // assert
      const page = await visibleDocument(response);
      expect(response.status).toBe(200);
      expect(textNodesOf(page)).toEqual(
        expect.arrayContaining([
          "No program yet",
          "Build it from her profile.",
          "Build program",
        ]),
      );
      expect(page).toMatch(
        new RegExp(`href="[^"]*${programSetupPage(clientId)}"`),
      );
      expect(await clientPageTexts(clientId)).toEqual(
        expect.arrayContaining([
          "No program yet",
          "Build it from her profile.",
        ]),
      );
    });

    it("says her coaching has ended, with no way to build a program, once it has", async () => {
      // arrange
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await endHerCoaching();

      // act
      const response = await programs.openProgramPage(COACH_SESSION, clientId);

      // assert
      const texts = textNodesOf(await visibleDocument(response));
      expect(response.status).toBe(200);
      expect(texts).toEqual(
        expect.arrayContaining(["No program", "Her coaching has ended."]),
      );
      expect(texts).not.toContain("Build program");
      expect(await clientPageTexts(clientId)).toEqual(
        expect.arrayContaining(["No program", "Her coaching has ended."]),
      );
    });
  });

  describe("the next version", () => {
    it("reads version 2 in the same week once it is started and published unchanged, and her own page gains its versions in the same week", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      const ownPageBefore = await ownProgramBody();
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // act
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // assert
      const page = await programPageTexts(clientId);
      expect(page).toEqual(
        expect.arrayContaining([
          "Version 2 · published 16 December",
          "Week 2 of 11",
          "Versions",
        ]),
      );
      const ownPage = await ownProgramBody();
      expect(ownPageBefore).toContain("Week 2 of 11");
      expect(ownPageBefore).not.toContain("Versions");
      expect(ownPage).toContain("Week 2 of 11");
      expect(ownPage).toContain("Versions");
    });

    it("offers Continue draft while version 3 is drafted", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
      await rig.holdClock(VERSION_THREE_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("Continue draft");
      expect(page).not.toContain("New version");
    });

    it("offers New version while no draft exists", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("New version");
      expect(page).not.toContain("Continue draft");
    });

    it("offers no next version once her coaching has ended and no draft exists", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await endHerCoaching();

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).not.toContain("New version");
      expect(page).not.toContain("Continue draft");
    });

    it("offers New version again once the draft of version 2 is discarded", async () => {
      // arrange
      const clientId = await publishedOnFriday();
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.discard(COACH_SESSION, clientId), 200);

      // act
      const page = await programPageTexts(clientId);

      // assert
      expect(page).toContain("New version");
      expect(page).not.toContain("Draft");
    });

    it("warns of a block from the published version, not from the draft that fills it, until that draft is published", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await programs.beginnerPlanPublishedOn(
        FRIDAY_NOON,
        withHypertrophyEmpty(squat.id),
      );
      await rig.holdClock(VERSION_THREE_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(clientId, datedBeginnerPlan(squat.id));
      const whileDrafted = await programPageTexts(clientId);

      // act
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // assert
      expect(whileDrafted).toContain(HYPERTROPHY_WARNING);
      expect(await programPageTexts(clientId)).not.toContain(
        HYPERTROPHY_WARNING,
      );
    });
  });

  describe("the nutrition of her versions", () => {
    it("carries each published version's nutrition, and never the draft's", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const { mealPlan } = await programs.mealPlanFilledFromLibrary();
      const plan = datedBeginnerPlan(squat.id);
      const clientId = await programs.beginnerPlanPublishedOn(FRIDAY_NOON, {
        ...plan,
        nutritionNotes: "Eat protein at every meal.",
        nutrition: { dailyTargets: DAILY_TARGETS, mealPlan },
      });
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(clientId, {
        ...plan,
        nutritionNotes: "Drink more water.",
      });
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
      await rig.holdClock(VERSION_THREE_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(clientId, {
        ...plan,
        nutritionNotes: "Drafted notes.",
      });

      // act
      const { nutrition } = await pageDataIn<{ nutrition?: unknown }>(
        await rig.requestAs(COACH_SESSION, `${programPage(clientId)}.data`),
        PROGRAM_PAGE_ROUTE,
      );

      // assert
      expect(nutrition).toMatchObject([
        {
          versionNumber: 1,
          nutrition: {
            targets: {
              dailyCalories: 1567,
              macroShares: { protein: 30, carbs: 40, fat: 30 },
            },
            mealWeek: {
              mon: [
                {
                  name: "Slow breakfast",
                  calories: 263,
                  items: [
                    { name: "Banana", calories: 107 },
                    { name: "Porridge", calories: 156 },
                  ],
                },
              ],
              tue: [],
            },
            notes: "Eat protein at every meal.",
          },
        },
        {
          versionNumber: 2,
          nutrition: { targets: null, notes: "Drink more water." },
        },
      ]);
    });
  });

  describe("access", () => {
    it.each([
      ["a client no one paid for", UNKNOWN_CLIENT_ID],
      ["an id that is not one", "not-a-client-id"],
    ])("answers client not found for %s", async (_case, clientId) => {
      // act
      const response = await programs.openProgramPage(COACH_SESSION, clientId);

      // assert
      expect(response.status).toBe(404);
      expect(textNodesOf(await visibleDocument(response))).toContain(
        "Client not found",
      );
    });

    it("refuses a signed-in client and sends a signed-out visitor to sign in", async () => {
      // arrange
      const clientId = await clientWithDraft();
      await rig.provisionClient();

      // act
      const refused = await programs.openProgramPage(CLIENT_SESSION, clientId);
      const visitor = await programs.openProgramPage(SIGNED_OUT, clientId);

      // assert
      expect(refused.status).toBe(403);
      expect(visitor.status).toBe(302);
      expect(visitor.headers.get("location")).toContain("/sign-in");
    });
  });
});

/** Texts no production screen writes yet, saved with the draft the way the texts story will. */
type ProgramTexts = Partial<
  Pick<ReturnType<typeof beginnerPlan>, "header" | "nutritionNotes">
>;

type ClientProgram = {
  submission?: OnboardingSubmission;
  variant?: PlanVariant;
  texts?: ProgramTexts;
  exerciseId?: string;
};

async function clientWithDraft({
  submission,
  variant,
  texts,
  exerciseId,
}: ClientProgram = {}): Promise<string> {
  const rowExerciseId =
    exerciseId ?? (await library.createAccepted(COACH_SESSION, BACK_SQUAT)).id;
  const clientId = await programs.approvedClient(ANA_CLIENT, submission);
  await programs.start(clientId, SETUP);
  await programs.saveOverStoredDraft(clientId, {
    ...beginnerPlan(rowExerciseId, variant),
    ...texts,
  });

  return clientId;
}

async function clientPublishedAt(
  instant: Date,
  program: ClientProgram = {},
): Promise<string> {
  const clientId = await clientWithDraft(program);
  await rig.holdClock(instant);
  const [draft] = await programs.draftRowsOf(clientId);

  if (!draft) {
    throw new Error("Her program holds no draft to publish.");
  }

  const response = await programs.publish(COACH_SESSION, clientId, {
    updatedAt: draft.updatedAt.toISOString(),
    timeZone: "Europe/London",
  });

  if (response.status !== 200) {
    throw new Error(
      `Publishing her draft answered ${response.status}: ${await response.text()}`,
    );
  }

  return clientId;
}

function openedDayOf(
  page: readonly string[],
  dayHeading = "Tuesday 8 December",
): string[] {
  return page.slice(page.lastIndexOf(dayHeading));
}

async function programPageTexts(
  clientId: string,
  search = "",
): Promise<string[]> {
  const response = await rig.requestAs(
    COACH_SESSION,
    `${programPage(clientId)}${search}`,
  );

  if (response.status !== 200) {
    throw new Error(`Her program page answered ${response.status}.`);
  }

  return textNodesOf(await visibleDocument(response));
}

async function clientPageTexts(clientId: string): Promise<string[]> {
  return textNodesOf(
    await visibleDocument(
      await programs.openClientPage(COACH_SESSION, clientId),
    ),
  );
}

function publishedOnFriday(): Promise<string> {
  return programs.beginnerPlanPublishedOn(FRIDAY_NOON);
}

/** The dated beginner plan with Hypertrophy's session left without exercises. */
function withHypertrophyEmpty(exerciseId: string) {
  const blocks = datedBeginnerPlan(exerciseId).plan.blocks.map((block) =>
    block.type === "hypertrophy"
      ? {
          ...block,
          sessions: block.sessions.map((session) => ({
            ...session,
            rows: [],
          })),
        }
      : block,
  );

  return programPlan(...blocks);
}

async function ownProgramBody(): Promise<string> {
  const response = await programs.openOwnProgram(clientSessionOf(ANA));

  if (response.status !== 200) {
    throw new Error(`Her own Program page answered ${response.status}.`);
  }

  return response.text();
}

async function expectStatus(
  pending: Promise<Response>,
  status: number,
): Promise<void> {
  const response = await pending;

  if (response.status !== status) {
    throw new Error(
      `Expected ${status}, answered ${response.status}: ${await response.text()}`,
    );
  }
}

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_program_page_coaching_ended",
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
