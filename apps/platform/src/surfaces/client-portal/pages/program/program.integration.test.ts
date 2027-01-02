import { readFile } from "node:fs/promises";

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

import {
  CLIENT_CHECK_IN_FORM_PATH,
  CLIENT_SENT_CHECK_IN_FORMS_PATH,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";
import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  CheckInFormsJourney,
  VALID_ANSWERS,
} from "~integration-test-config/check-in-forms-journey";
import {
  ClientOnboardingJourney,
  REGULAR_LAST_PERIOD_START,
} from "~integration-test-config/client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
  type UploadedVideo,
} from "~integration-test-config/exercise-library-journey";
import { pageDataIn } from "~integration-test-config/page-data";
import {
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
  CALL_ENDED_INSTANT,
  FIRST_PURCHASE,
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  beginnerPlan,
  beginnerPlanWith,
  clientSessionOf,
  exerciseRow,
  LUTEAL_180,
  lutealExtraOf,
  MEAL_PLAN,
  mealPlanFilledWith,
  ownFormulaTargets,
  placedFoodOf,
  planBlock,
  programPlan,
  sessionOnTuesday,
  SIGNED_OUT,
  STRENGTH_CLIENTS_FORMULA,
  TrainingProgramsJourney,
  VERSION_ONE_WORDS,
  VERSION_TWO_WORDS,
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
const forms = new CheckInFormsJourney(rig);

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_own_program_page_ana",
  subjectId: "user_own_program_page_ana",
};

const MARIA_CLIENT: AccountSession = {
  sessionId: "sess_own_program_page_maria",
  subjectId: "user_own_program_page_maria",
};

const MARIA: Visitor = {
  email: "maria.own-program-page@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const REVIEW_OPENINGS_API = "/api/client-onboarding/review-openings";
const DETAIL_REQUESTS_API = "/api/client-onboarding/detail-requests";

const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;

const ANA_OWN = clientSessionOf(ANA);

const ANA_SECOND: AccountSession = {
  sessionId: "sess_own_program_page_ana_second",
  subjectId: ANA_OWN.subjectId,
};

const VERSION_ONE_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");

const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

const VERSION_THREE_STARTED_AT = new Date("2026-12-18T12:00:00.000Z");

const AFTER_THE_PLAN = new Date("2027-03-10T12:00:00.000Z");

const UTC = "UTC";

const PROGRAM_PAGE_ROUTE = "/client-portal/pages/program/program";

const ON_ITS_WAY = "Your program is on its way";
const WELCOME = "/client/welcome";
const ENDED_PAGE = "/client/ended";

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

const LIBRARY_LUNGE: ExerciseFields = {
  ...BACK_SQUAT,
  name: "Library-only lunge",
};

const standings = [
  {
    standing: "sent to her coach",
    line: "Eli has your answers and will start on them soon.",
    arrange: () => programs.submittedClient(ANA_CLIENT),
  },
  {
    standing: "in her coach's review",
    line: "You'll see the next step here as soon as she has looked through your answers.",
    arrange: clientInReview,
  },
  {
    standing: "approved",
    line: "Eli is putting your program together.",
    arrange: () => programs.approvedClient(ANA_CLIENT),
  },
  {
    standing: "asked for more details",
    line: "Eli needs a few more details from you before she builds it. Your dashboard has what she asked.",
    arrange: clientAskedForDetails,
  },
  {
    standing: "still within her 14 days",
    line: "Eli starts working on your program on 4 November, once your 14-day right of withdrawal has passed.",
    arrange: clientWithinHerFourteenDays,
  },
] as const;

let video: UploadedVideo;

describe("her Program page", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    video = {
      name: "demo.mp4",
      type: "video/mp4",
      bytes: new Uint8Array(await readFile(LANDSCAPE_SAMPLE_VIDEO_PATH)),
    };
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
    await library.clearVideoFiles();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  describe("while nothing is published", () => {
    it.each(standings)(
      "gives a client with nothing published an awaiting page and her standing: $standing",
      async ({ line, arrange }) => {
        // arrange
        await arrange();

        // act
        const response = await programs.openOwnProgram(ANA_CLIENT);

        // assert
        expect(response.status).toBe(200);
        const page = textNodesOf(await visibleDocument(response)).map(decoded);
        expect(page).toEqual(
          expect.arrayContaining(["Program", ON_ITS_WAY, line]),
        );
      },
    );

    it("sends her to her dashboard only when Eli asked for details", async () => {
      // arrange
      await clientAskedForDetails();

      // act
      const asked = await visibleDocument(
        await programs.openOwnProgram(ANA_CLIENT),
      );

      // assert
      expect(textNodesOf(asked)).toContain("Go to your dashboard");
      expect(asked).toContain('href="/client"');
    });

    it("serves nothing of a draft", async () => {
      // arrange
      const draftExercise = await library.createAccepted(COACH_SESSION, {
        ...BACK_SQUAT,
        name: "Draft-only squat",
      });
      const clientId = await programs.approvedClient(ANA_CLIENT);
      await programs.start(clientId, SETUP);
      await programs.saveOverStoredDraft(
        clientId,
        planWith("draft-block", draftExercise.id),
      );

      // act
      const response = await programs.openOwnProgram(ANA_CLIENT);

      // assert
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain(ON_ITS_WAY);
      expect(body).not.toContain("draft-block");
      expect(body).not.toContain(draftExercise.id);
      expect(body).not.toContain("Draft-only squat");
    });
  });

  describe("once a version is published", () => {
    it("serves her published version, in the week of the server's clock", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      await publishedClient(ANA_CLIENT, planWith("block", squat.id));

      // act
      const response = await programs.openOwnProgram(ANA_CLIENT);

      // assert
      expect(response.status).toBe(200);
      const document = await visibleDocument(response);
      const page = textNodesOf(document);
      expect(page).toEqual(
        expect.arrayContaining(["Program", "Plan week 2 of 11", "Plan"]),
      );
      expect(page).not.toContain(ON_ITS_WAY);
    });

    it("serves her Program page in English for a Romanian program", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      await romanianPublishedClient(ANA_CLIENT, planWith("block", squat.id));

      // act
      const response = await programs.openOwnProgram(ANA_CLIENT);

      // assert
      const page = await shown(response);
      expect(response.status).toBe(200);
      expect(page).not.toContain(documentWordingOf("ro").glance.heading);
      expect(page).toContain("Plan week 2 of 11");
    });

    it("serves only the exercises her version uses", async () => {
      // arrange
      const used = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const unused = await library.createAccepted(COACH_SESSION, LIBRARY_LUNGE);
      await publishedClient(ANA_CLIENT, planWith("block", used.id));

      // act
      const response = await programs.openOwnProgram(ANA_CLIENT);

      // assert
      const body = await response.text();
      expect(body).toContain(used.id);
      expect(body).toContain("Back squat");
      expect(body).not.toContain(unused.id);
      expect(body).not.toContain("Library-only lunge");
    });

    it("hides which exercises are archived, while the coach's page still marks it", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await publishedClient(
        ANA_CLIENT,
        planWith("block", squat.id),
      );
      await library.archive(COACH_SESSION, squat.id);

      // act
      const hers = await visibleDocument(
        await programs.openOwnProgram(ANA_CLIENT, "?week=1&day=tue"),
      );
      const coachs = await visibleDocument(
        await rig.requestAs(
          COACH_SESSION,
          `/coach/clients/${clientId}/program?week=1&day=tue`,
        ),
      );

      // assert
      expect(textNodesOf(hers).join(" ")).toContain("Back squat");
      expect(hers).not.toContain("archived");
      expect(textNodesOf(coachs).join(" ")).toContain("Back squat archived");
    });

    it("gives each exercise her own video address", async () => {
      // arrange
      const squat = await exerciseWithVideo(BACK_SQUAT);
      await publishedClient(ANA_CLIENT, planWith("block", squat.exerciseId));

      // act
      const response = await programs.openOwnProgram(ANA_CLIENT);

      // assert
      const body = await response.text();
      expect(body).toContain(
        `/api/client/program/exercises/${squat.exerciseId}/video/${squat.videoId}`,
      );
      expect(body).not.toContain(`/api/exercises/${squat.exerciseId}`);
    });

    it("hands her the same weekly changes for her published version", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      await publishedClient(
        ANA_CLIENT,
        planWith("block", squat.id, WEIGHT_TYPED_IN_WEEK_3),
      );

      // act
      const week3 = await programs.openOwnProgram(
        ANA_CLIENT,
        "?week=3&day=tue",
      );
      const week2 = await programs.openOwnProgram(
        ANA_CLIENT,
        "?week=2&day=tue",
      );

      // assert
      expect(week3.status).toBe(200);
      expect(textNodesOf(await visibleDocument(week3)).join(" ")).toContain(
        "Set 1 10 2 60 kg",
      );
      const week2Texts = textNodesOf(await visibleDocument(week2));
      expect(week2Texts).toContain("Sets for Back squat");
      expect(week2Texts).not.toContain("kg");
    });

    it("shows two clients each her own program", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const press = await library.createAccepted(COACH_SESSION, {
        ...BACK_SQUAT,
        name: "Maria's press",
      });
      await publishedClient(ANA_CLIENT, planWith("anas-block", squat.id));
      await publishedClient(MARIA_CLIENT, planWith("marias-block", press.id), {
        visitor: MARIA,
        purchase: SECOND_PURCHASE,
      });

      // act
      const anas = await (await programs.openOwnProgram(ANA_CLIENT)).text();
      const marias = await (await programs.openOwnProgram(MARIA_CLIENT)).text();

      // assert
      expect(anas).toContain("anas-block");
      expect(anas).not.toContain("marias-block");
      expect(anas).not.toContain("Maria&#x27;s press");
      expect(marias).toContain("marias-block");
      expect(marias).not.toContain("anas-block");
    });
  });

  describe("the texts of her version", () => {
    it("holds the version's own focus and note, and sends its block intro and guide texts", async () => {
      // arrange
      await anaWithWrittenVersionOne();

      // act
      const response = await programs.openOwnProgram(
        ANA_OWN,
        "?week=1&day=tue",
      );

      // assert
      expect(response.status).toBe(200);
      const body = await response.text();
      const page = textNodesOf(body.split("<script")[0]).join(" ");
      expect(page).toContain("Squat your bodyweight by spring.");
      expect(page).toContain("Welcome aboard, we start gently.");
      expect(body).toContain("Technique comes before load.");
      expect(body).toContain("Ten minutes on the rower first.");
      expect(body).toContain("Add one rep a week.");
    });

    it("holds nothing of the texts in a later version's draft", async () => {
      // arrange
      const { clientId, squatId } = await anaWithWrittenVersionOne();
      await startVersionTwoWith(clientId, squatId);

      // act
      const response = await programs.openOwnProgram(
        ANA_OWN,
        "?week=1&day=tue",
      );

      // assert
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain("Squat your bodyweight by spring.");
      expect(body).toContain("Ten minutes on the rower first.");
      expect(body).not.toContain("Hold your form under heavier load.");
      expect(body).not.toContain("Fifteen minutes on the bike first.");
      expect(body).not.toContain("Squats moved to Friday.");
    });

    it("holds a published version 2's own texts and sends its change note", async () => {
      // arrange
      const { clientId, squatId } = await anaWithWrittenVersionOne();
      await startVersionTwoWith(clientId, squatId);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // act
      const response = await programs.openOwnProgram(
        ANA_OWN,
        "?week=1&day=tue",
      );

      // assert
      const body = await response.text();
      expect(body).toContain("Hold your form under heavier load.");
      expect(body).toContain("Fifteen minutes on the bike first.");
      expect(body).toContain("Squats moved to Friday.");
    });

    it("sends no guide texts of her own for a version made without them", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await programs.approvedClient(ANA_OWN);
      await programs.start(clientId, SETUP);
      await programs.saveOverStoredDraft(
        clientId,
        beginnerPlanWith(squat.id, VERSION_ONE_WORDS),
        VERSION_ONE_WORDS.texts,
      );
      await programs.storeDraftWithoutGuideTexts(clientId);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // act
      const response = await programs.openOwnProgram(
        ANA_OWN,
        "?week=1&day=tue",
      );

      // assert
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain("Squat your bodyweight by spring.");
      expect(body).not.toContain("Ten minutes on the rower first.");
    });
  });

  describe("the nutrition of her versions", () => {
    it("serves her targets, her filled meals and phase extras with their calories, and her notes", async () => {
      // arrange
      const { extra, porridge } = await publishedClientWithNutrition();

      // act
      const { nutrition } = await ownProgramOf(ANA_CLIENT);

      // assert
      expect(nutrition).toEqual([
        {
          versionNumber: 1,
          nutrition: {
            targets: {
              dailyCalories: 1571,
              macroShares: { protein: 30, carbs: 40, fat: 30 },
            },
            phaseCalorieChanges: {
              menstrual: 0,
              follicular: 0,
              ovulatory: 0,
              luteal: 180,
            },
            cycle: {
              lastPeriodStart: REGULAR_LAST_PERIOD_START,
              cycleLengthDays: 29,
            },
            mealWeek: {
              mon: [
                {
                  id: "meal-breakfast",
                  name: "Slow breakfast",
                  time: "08:00",
                  calories: 263,
                  items: [
                    {
                      kind: "food",
                      name: "Banana",
                      icon: "other",
                      grams: 120,
                      calories: 107,
                    },
                    {
                      id: `placed-${porridge.id}`,
                      kind: "recipe",
                      name: "Porridge",
                      icon: "pot",
                      minutes: 15,
                      calories: 156,
                      alternatives: [],
                    },
                  ],
                },
              ],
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
            notes: "Eat protein at every meal.",
          },
          swaps: [],
        },
      ]);
    });

    it("serves none of the coach's working figures behind it", async () => {
      // arrange
      await publishedClientWithNutrition();

      // act
      const program = JSON.stringify(await ownProgramOf(ANA_CLIENT));

      // assert
      expect(program).toContain('"Slow breakfast"');
      expect(program).not.toContain('"facts"');
      expect(program).not.toContain('"ingredients"');
      expect(program).not.toContain('"ownFormula"');
    });

    it("serves nothing of the extras of a phase that lowers her calories", async () => {
      // arrange
      await publishedClientWithNutrition({
        calorieChanges: { ...LUTEAL_180.calorieChanges, luteal: -100 },
      });

      // act
      const body = await ownProgramDataBody(ANA_CLIENT);

      // assert
      expect(body).toContain('"Slow breakfast"');
      expect(body).not.toContain("Extra snack");
    });

    it("serves nothing of the meals in a later version's draft", async () => {
      // arrange
      const { clientId, content, banana } =
        await publishedClientWithNutrition();
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(clientId, {
        ...content,
        nutrition: {
          mealPlan: {
            ...mealPlanFilledWith([placedFoodOf(banana)]),
            meals: MEAL_PLAN.meals.map((meal) => ({
              ...meal,
              name: `Drafted ${meal.id}`,
            })),
          },
        },
      });

      // act
      const body = await ownProgramDataBody(ANA_CLIENT);

      // assert
      expect(body).toContain('"Slow breakfast"');
      expect(body).not.toContain("Drafted meal-breakfast");
    });

    it("never serves it to another client", async () => {
      // arrange
      const { content } = await publishedClientWithNutrition();
      await publishedClient(
        MARIA_CLIENT,
        { ...content, nutritionNotes: "", nutrition: undefined },
        { visitor: MARIA, purchase: SECOND_PURCHASE },
      );

      // act
      const { nutrition } = await ownProgramOf(MARIA_CLIENT);
      const body = await ownProgramDataBody(MARIA_CLIENT);

      // assert
      expect(nutrition).toEqual([]);
      expect(body).not.toContain("Slow breakfast");
      expect(body).not.toContain("Eat protein at every meal.");
    });
  });

  describe("her versions", () => {
    it("lists no versions while one version is published", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);

      // act
      const body = await (await programs.openOwnProgram(ANA_OWN)).text();

      // assert
      expect(body).not.toContain("Versions");
    });

    it("offers her versions and nothing of a later draft whose content differs", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await programs.beginnerPlanPublishedOn(
        VERSION_ONE_PUBLISHED_AT,
        beginnerPlan(squat.id),
      );
      await rig.holdClock(VERSION_TWO_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
      await rig.holdClock(VERSION_THREE_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        withBlockAdded(squat.id, "draft-only-block"),
      );

      // act
      const body = await (await programs.openOwnProgram(ANA_OWN)).text();
      const versions = await programs.ownProgramVersionNumbers(ANA_OWN);

      // assert
      expect(versions).toEqual([1, 2]);
      expect(body).not.toContain("draft-only-block");
    });

    it("counts a block added once the plan has run out in her weeks", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      const clientId = await programs.beginnerPlanPublishedOn(
        VERSION_ONE_PUBLISHED_AT,
        beginnerPlan(squat.id),
      );
      await rig.holdClock(AFTER_THE_PLAN);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await programs.saveOverStoredDraft(
        clientId,
        withBlockAdded(squat.id, "added-block"),
      );
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // act
      const body = await (await programs.openOwnProgram(ANA_OWN)).text();

      // assert
      expect(body).toContain("Week 14 of 15");
    });
  });

  describe("what changed", () => {
    it("shows what changed in a published version 2, first on her page", async () => {
      // arrange
      await anaWithVersionTwoPublished();

      // act
      const response = await programs.openOwnProgram(ANA_OWN);

      // assert
      expect(response.status).toBe(200);
      const page = await shown(response);
      expect(page).toContain("What changed:");
      expect(page).toContain("Squats moved to Friday.");
      expect(page.indexOf("What changed:")).toBeLessThan(
        page.search(/Plan week \d+ of \d+/),
      );
    });

    it("shows nothing for version 1", async () => {
      // arrange
      await anaWithWrittenVersionOne();

      // act
      const response = await programs.openOwnProgram(ANA_OWN);

      // assert
      expect(response.status).toBe(200);
      expect(await response.text()).not.toContain("What changed");
    });

    it("shows nothing when the coach wrote only white space", async () => {
      // arrange
      await anaWithVersionTwoPublished(" \n ");

      // act
      const page = await shown(await programs.openOwnProgram(ANA_OWN));

      // assert
      expect(page).not.toContain("What changed:");
    });

    it("shows nothing when a later version was published without a note", async () => {
      // arrange
      const clientId = await anaWithVersionTwoPublished();
      await rig.holdClock(VERSION_THREE_STARTED_AT);
      await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // act
      const page = await shown(await programs.openOwnProgram(ANA_OWN));
      const versions = await programs.ownProgramVersionNumbers(ANA_OWN);

      // assert
      expect(versions).toEqual([1, 2, 3]);
      expect(page).not.toContain("What changed:");
    });

    it("shows nothing of a draft's note while version 2 is published", async () => {
      // arrange
      const clientId = await anaWithVersionTwoPublished();
      await startVersionThreeWith(clientId, "Deload moved a week earlier.");

      // act
      const response = await programs.openOwnProgram(ANA_OWN);

      // assert
      const body = await response.text();
      expect(body).not.toContain("Deload moved a week earlier.");
      const page = textNodesOf(body.split("<script")[0]).join(" ");
      expect(page).toContain("What changed:");
      expect(page).toContain("Squats moved to Friday.");
    });

    it("stays dismissed on a reload and on her other device, and keeps the note in her versions list", async () => {
      // arrange
      await anaWithVersionTwoPublished();

      // act
      await expectStatus(programs.dismissWhatChanged(ANA_OWN, "2"), 200);

      // assert
      for (const session of [ANA_OWN, ANA_SECOND]) {
        const body = await (await programs.openOwnProgram(session)).text();
        const page = textNodesOf(body.split("<script")[0]).join(" ");
        expect(page).not.toContain("What changed:");
        expect(page).toContain("Versions");
        expect(body).toContain("Squats moved to Friday.");
      }
    });

    it("shows a newer version's own notice after she dismissed the older one", async () => {
      // arrange
      const clientId = await anaWithVersionTwoPublished();
      await expectStatus(programs.dismissWhatChanged(ANA_OWN, "2"), 200);
      await startVersionThreeWith(clientId, "Deload moved a week earlier.");
      await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

      // act
      const page = await shown(await programs.openOwnProgram(ANA_OWN));

      // assert
      expect(page).toContain("What changed:");
      expect(page).toContain("Deload moved a week earlier.");
    });
  });

  describe("her check-in form", () => {
    const CHECK_IN_FORM_LINK = `href="${CLIENT_CHECK_IN_FORM_PATH}"`;
    const SENT_FORMS_LINK = `href="${CLIENT_SENT_CHECK_IN_FORMS_PATH}"`;
    const CHECK_IN_FORM_BUTTON =
      /<button[^>]*aria-disabled="true"[^>]*>\s*Check-in form/;
    const DUE = "Due";

    async function programPageOn(instant: string): Promise<string[]> {
      await rig.holdClock(new Date(instant));

      return textNodesOf(
        await visibleDocument(await programs.openOwnProgram(ANA_OWN)),
      );
    }

    it("is offered on her Program page from publication, also after her plan's last week", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
      await rig.holdClock(VERSION_ONE_PUBLISHED_AT);

      // act
      const onPublication = await (
        await programs.openOwnProgram(ANA_OWN)
      ).text();
      await rig.holdClock(AFTER_THE_PLAN);
      const afterThePlan = await (
        await programs.openOwnProgram(ANA_OWN)
      ).text();

      // assert
      expect(onPublication).toContain(CHECK_IN_FORM_LINK);
      expect(afterThePlan).toContain(CHECK_IN_FORM_LINK);
    });

    it("switches the control off with its reason once she has sent her turn's form", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
      await rig.holdClock(new Date("2026-12-08T12:00:00.000Z"));
      await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);

      // act
      const body = await (await programs.openOwnProgram(ANA_OWN)).text();

      // assert
      expect(body).not.toContain(CHECK_IN_FORM_LINK);
      expect(body).toMatch(CHECK_IN_FORM_BUTTON);
    });

    it("leads to her sent forms from her Program page, also while the control is off", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
      await rig.holdClock(new Date("2026-12-08T12:00:00.000Z"));
      await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);

      // act
      const body = await (await programs.openOwnProgram(ANA_OWN)).text();

      // assert
      expect(body).toContain(SENT_FORMS_LINK);
    });

    it("holds none of the answers she kept on her unfinished form", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
      await rig.holdClock(new Date("2026-12-08T12:00:00.000Z"));
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await expectStatus(
        forms.keepUnfinished(ANA_OWN, {
          sendId,
          answers: {
            ...VALID_ANSWERS,
            wentWell: "Kept every squats session.",
            pain: true,
            painWhere: "Left knee",
            painWhen: "On the stairs",
          },
        }),
        204,
      );

      // act
      const page = await programs.openOwnProgram(ANA_OWN);
      const data = await rig.requestAs(ANA_OWN, `${CLIENT_PROGRAM_PATH}.data`);

      // assert
      expect(page.status).toBe(200);
      expect(data.status).toBe(200);
      for (const body of [await page.text(), await data.text()]) {
        expect(body).not.toContain("Kept every squats session.");
        expect(body).not.toContain("Left knee");
        expect(body).not.toContain("On the stairs");
      }
    });

    it("shows that a form is due from the 14th day after day 1", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);

      // act
      const onThe13thDay = await programPageOn("2026-12-17T12:00:00.000Z");
      const onThe14thDay = await programPageOn("2026-12-18T12:00:00.000Z");

      // assert
      expect(onThe13thDay).not.toContain(DUE);
      expect(onThe14thDay).toContain(DUE);
    });

    it("shows no due form once she sends it, until the 14th day after that", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
      await rig.holdClock(new Date("2026-12-18T12:00:00.000Z"));
      await expectStatus(forms.send(ANA_OWN, forms.validSend()), 200);

      // act
      const onTheDaySheSent = await programPageOn("2026-12-18T12:00:00.000Z");
      const onThe13thDay = await programPageOn("2026-12-31T12:00:00.000Z");
      const onThe14thDay = await programPageOn("2027-01-01T12:00:00.000Z");

      // assert
      expect(onTheDaySheSent).not.toContain(DUE);
      expect(onThe13thDay).not.toContain(DUE);
      expect(onThe14thDay).toContain(DUE);
    });

    it("keeps the due day when a new version is published", async () => {
      // arrange
      await anaWithVersionTwoPublished();

      // act
      const onThe13thDay = await programPageOn("2026-12-17T12:00:00.000Z");
      const onThe14thDay = await programPageOn("2026-12-18T12:00:00.000Z");

      // assert
      expect(onThe13thDay).not.toContain(DUE);
      expect(onThe14thDay).toContain(DUE);
    });

    it("still shows a due form she has started and not sent", async () => {
      // arrange
      await programs.beginnerPlanPublishedOn(VERSION_ONE_PUBLISHED_AT);
      await rig.holdClock(new Date("2026-12-18T12:00:00.000Z"));
      const sendId = await forms.formSendIdOf(ANA_OWN);
      await expectStatus(
        forms.keepUnfinished(ANA_OWN, { sendId, answers: VALID_ANSWERS }),
        204,
      );

      // act
      const page = await programPageOn("2026-12-18T12:00:00.000Z");

      // assert
      expect(page).toContain(DUE);
    });

    it("offers no check-in form before publication", async () => {
      // arrange
      await programs.clientWithPublishableDraft({
        visitor: ANA,
        purchase: FIRST_PURCHASE,
      });

      // act
      const page = await shown(await programs.openOwnProgram(ANA_OWN));

      // assert
      expect(page).toContain(ON_ITS_WAY);
      expect(page).not.toContain("Check-in form");
      expect(page).not.toContain(SENT_FORMS_LINK);
    });
  });

  describe("access", () => {
    it("sends a signed-out visitor to sign in", async () => {
      // act
      const response = await programs.openOwnProgram(SIGNED_OUT);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toContain("/sign-in");
    });

    it("refuses a coach account", async () => {
      // act
      const response = await programs.openOwnProgram(COACH_SESSION);

      // assert
      expect(response.status).toBe(403);
    });

    it("leads a client whose coaching has ended to the ended page", async () => {
      // arrange
      const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
      await publishedClient(ANA_CLIENT, planWith("block", squat.id));
      await endHerCoaching();

      // act
      const response = await programs.openOwnProgram(ANA_CLIENT);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(ENDED_PAGE);
    });

    it("leads a client who has not sent her onboarding to it", async () => {
      // arrange
      await onboarding.admit(ANA, ANA_CLIENT);

      // act
      const response = await programs.openOwnProgram(ANA_CLIENT);

      // assert
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(WELCOME);
    });
  });
});

/** The dated beginner plan with a filled four-week block added last. */
/** Ana's version 1 published with her own words and texts. */
async function anaWithWrittenVersionOne(): Promise<{
  clientId: string;
  squatId: string;
}> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const clientId = await programs.beginnerPlanPublishedOn(
    VERSION_ONE_PUBLISHED_AT,
    beginnerPlanWith(squat.id, VERSION_ONE_WORDS),
    VERSION_ONE_WORDS.texts,
  );

  return { clientId, squatId: squat.id };
}

/** A version 2 draft that holds other texts than version 1's. */
async function startVersionTwoWith(
  clientId: string,
  squatId: string,
): Promise<void> {
  await rig.holdClock(VERSION_TWO_STARTED_AT);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  await programs.saveOverStoredDraft(
    clientId,
    beginnerPlanWith(squatId, VERSION_TWO_WORDS),
    VERSION_TWO_WORDS.texts,
  );
}

/** Ana's version 2 published over her written version 1, with the change note given. */
async function anaWithVersionTwoPublished(
  changeNote = VERSION_TWO_WORDS.texts.changeNote,
): Promise<string> {
  const { clientId, squatId } = await anaWithWrittenVersionOne();
  await rig.holdClock(VERSION_TWO_STARTED_AT);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  await programs.saveOverStoredDraft(
    clientId,
    beginnerPlanWith(squatId, VERSION_TWO_WORDS),
    { ...VERSION_TWO_WORDS.texts, changeNote },
  );
  await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

  return clientId;
}

/** A version 3 draft over her published version 2, holding the change note given. */
async function startVersionThreeWith(
  clientId: string,
  changeNote: string,
): Promise<void> {
  await rig.holdClock(VERSION_THREE_STARTED_AT);
  await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
  const [draft] = (await programs.versionRowsOf(clientId)).filter(
    ({ status }) => status === "draft",
  );

  if (!draft) {
    throw new Error("Her program holds no version 3 draft.");
  }

  await programs.saveOverStoredDraft(clientId, draft.content, {
    guideTexts: draft.guideTexts,
    changeNote,
  });
}

/** The visible text of her page, without the data its scripts carry. */
async function shown(response: Response): Promise<string> {
  const body = await response.text();

  return textNodesOf(body.split("<script")[0]).join(" ");
}

function withBlockAdded(exerciseId: string, blockId: string) {
  return programPlan(
    ...beginnerPlan(exerciseId).plan.blocks,
    planBlock({
      id: blockId,
      type: "hypertrophy",
      weeks: 4,
      days: sessionOnTuesday(blockId),
      rows: [exerciseRow(`${blockId}-row-1`, exerciseId, { slot: "A" })],
    }),
  );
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

function decoded(text: string): string {
  return text.replaceAll("&#x27;", "'");
}

const WEIGHT_TYPED_IN_WEEK_3 = {
  3: { typed: { "block-row-set-1": { weightKg: 60 } } },
};

function planWith(
  blockId: string,
  exerciseId: string,
  firstBlockWeekChanges?: Record<number, unknown>,
) {
  const planned = (id: string, type: string, weeks: number) =>
    planBlock({
      id,
      type,
      weeks,
      rows: [
        exerciseRow(`${id}-row`, exerciseId, {
          slot: "A",
          ...(id === blockId &&
            firstBlockWeekChanges && { weekChanges: firstBlockWeekChanges }),
        }),
      ],
      days: { tue: { kind: "session", sessionId: `${id}-a` } },
    });

  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: {
      blocks: [
        planned(blockId, "foundation", 4),
        planned(`${blockId}-2`, "hypertrophy", 6),
        planned(`${blockId}-3`, "deload", 1),
      ],
    },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

async function publishedClient(
  session: AccountSession,
  content: unknown,
  admission?: Parameters<TrainingProgramsJourney["publishedReadingClient"]>[2],
): Promise<string> {
  const clientId = await programs.publishedReadingClient(
    session,
    content,
    admission,
  );
  const [version] = await programs.publicationRowsOf(clientId);

  if (!version?.dayOne) {
    throw new Error("Her published program has no first day.");
  }

  await rig.holdClock(new Date(version.dayOne.getTime() + ONE_WEEK));

  return clientId;
}

/** Ana's version 1 published with targets worked out by an own formula, a filled Monday breakfast, a luteal extra and nutrition notes; luteal raises her calories unless told otherwise. */
async function publishedClientWithNutrition(cyclePhases = LUTEAL_180) {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const { banana, oats, porridge, mealPlan } =
    await programs.mealPlanFilledFromLibrary();
  const extra = lutealExtraOf([placedFoodOf(oats)]);
  const formula = await programs.createdOwnFormula(
    COACH_SESSION,
    STRENGTH_CLIENTS_FORMULA,
  );
  const content = {
    ...planWith("block", squat.id),
    nutritionNotes: "Eat protein at every meal.",
    nutrition: {
      dailyTargets: ownFormulaTargets(formula.id),
      cyclePhases,
      mealPlan: { ...mealPlan, phaseExtras: [extra] },
    },
  };
  const clientId = await publishedClient(ANA_CLIENT, content);

  return { clientId, content, banana, extra, porridge };
}

function openOwnProgramData(session: AccountSession): Promise<Response> {
  return rig.requestAs(session, `${CLIENT_PROGRAM_PATH}.data`);
}

async function ownProgramDataBody(session: AccountSession): Promise<string> {
  const response = await openOwnProgramData(session);

  if (response.status !== 200) {
    throw new Error(`Her Program page's data answered ${response.status}.`);
  }

  return response.text();
}

async function ownProgramOf(
  session: AccountSession,
): Promise<{ nutrition?: unknown }> {
  const { program } = await pageDataIn<{ program: { nutrition?: unknown } }>(
    await openOwnProgramData(session),
    PROGRAM_PAGE_ROUTE,
  );

  return program;
}

async function romanianPublishedClient(
  session: AccountSession,
  content: unknown,
): Promise<string> {
  const clientId = await programs.approvedClient(session);
  await programs.start(clientId, { ...SETUP, language: "ro" });
  await programs.saveOverStoredDraft(clientId, content);
  await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);
  const [version] = await programs.publicationRowsOf(clientId);

  if (!version?.dayOne) {
    throw new Error("Her published program has no first day.");
  }

  await rig.holdClock(new Date(version.dayOne.getTime() + ONE_WEEK));

  return clientId;
}

async function exerciseWithVideo(
  fields: ExerciseFields,
): Promise<{ exerciseId: string; videoId: string }> {
  const created = await library.createWithVideo(
    COACH_SESSION,
    { ...fields, video: "attach" },
    video,
  );

  if (created.status !== 200) {
    throw new Error(`Creating ${fields.name} answered ${created.status}.`);
  }

  const [row] = (await library.exerciseRows()).filter(
    ({ name }) => name === fields.name,
  );
  const { videoId } = await library.videoColumnsOf(row?.id ?? "");

  if (!row || !videoId) {
    throw new Error(`${fields.name} stored no video.`);
  }

  return { exerciseId: row.id, videoId };
}

async function clientInReview(): Promise<string> {
  const clientId = await programs.submittedClient(ANA_CLIENT);
  const opened = await coachPosts(REVIEW_OPENINGS_API, { clientId });

  if (opened.status !== 200) {
    throw new Error(`Opening her review answered ${opened.status}.`);
  }

  return clientId;
}

async function clientAskedForDetails(): Promise<string> {
  const clientId = await clientInReview();
  const asked = await coachPosts(DETAIL_REQUESTS_API, {
    clientId,
    questions: [{ formId: "goal-availability", fieldId: "weight" }],
    note: "Your weight looks off.",
  });

  if (asked.status !== 200) {
    throw new Error(`Asking for details answered ${asked.status}.`);
  }

  return clientId;
}

async function clientWithinHerFourteenDays(): Promise<string> {
  await rig.holdClock(CALL_ENDED_INSTANT);

  return programs.submittedClient(ANA_CLIENT, undefined, {
    visitor: ANA,
    purchase: { ...FIRST_PURCHASE, startChoice: "waiting" },
  });
}

function coachPosts(path: string, body: unknown): Promise<Response> {
  return rig.requestAs(COACH_SESSION, path, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
}

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_own_program_page_coaching_ended",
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
