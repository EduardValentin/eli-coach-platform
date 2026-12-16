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

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
  type UploadedVideo,
} from "~integration-test-config/exercise-library-journey";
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
  SECOND_PURCHASE,
  SubscriptionsJourney,
  type Visitor,
} from "~integration-test-config/subscriptions-journey";
import {
  beginnerPlan,
  clientSessionOf,
  exerciseRow,
  planBlock,
  PREFILLED_BEGINNER_SETUP,
  programPlan,
  SIGNED_OUT,
  TrainingProgramsJourney,
} from "~integration-test-config/training-programs-journey";
import { toUnixSeconds } from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, sales);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const library = new ExerciseLibraryJourney(rig);
const programs = new TrainingProgramsJourney(rig, onboarding);

const ANA_OWN = clientSessionOf(ANA);

const MARIA: Visitor = {
  email: "maria.own-exercise@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const MARIA_OWN: AccountSession = {
  sessionId: "sess_own_exercise_maria",
  subjectId: "user_own_exercise_maria",
};

const NOT_FOUND = "We couldn't find this exercise";

const FRIDAY_NOON = new Date("2026-12-04T12:00:00.000Z");

const VERSION_TWO_STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

const UTC = "UTC";

const RESISTANCE: ExerciseFields = {
  name: "Row squat",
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
  cues: "Brace, then sit between the hips.",
};

const STRETCH: ExerciseFields = {
  ...RESISTANCE,
  type: "stretching",
  unit: "time",
  primaryMuscles: ["Glutes"],
  secondaryMuscles: [],
  equipment: ["Mat"],
  difficulty: "Beginner",
  pattern: null,
  role: null,
  tags: [],
};

const CARDIO: ExerciseFields = {
  ...STRETCH,
  type: "cardio",
  primaryMuscles: [],
  equipment: ["Treadmill"],
};

const USES = {
  "a session exercise": RESISTANCE,
  "a swap": { ...RESISTANCE, name: "Swap press", pattern: "horizontal-push" },
  "a warm-up exercise": { ...STRETCH, name: "Warm-up circles" },
  "a cool-down exercise": { ...STRETCH, name: "Cool-down fold" },
  "a cardio segment exercise": { ...CARDIO, name: "Easy walk" },
} as const satisfies Record<string, ExerciseFields>;

type Use = keyof typeof USES;

const UNUSED: ExerciseFields = { ...RESISTANCE, name: "Unused lunge" };

let video: UploadedVideo;

describe("her exercise page", () => {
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

  it.each(Object.keys(USES) as Use[])(
    "serves an exercise her published version uses as %s",
    async (use) => {
      // arrange
      const { ids } = await anaWithPublishedPlan();

      // act
      const response = await programs.openOwnExercise(ANA_OWN, ids[use]);

      // assert
      expect(response.status).toBe(200);
      const visible = await visibleDocument(response);
      expect(titleOf(visible)).toBe(`${USES[use].name} | Evoa`);
      expect(pageText(visible)).toContain(USES[use].name);
    },
  );

  it("serves an exercise only a superseded version uses", async () => {
    // arrange
    const first = await library.createAccepted(COACH_SESSION, RESISTANCE);
    const second = await library.createAccepted(COACH_SESSION, UNUSED);
    const clientId = await programs.beginnerPlanPublishedOn(
      FRIDAY_NOON,
      beginnerPlan(first.id),
    );
    await rig.holdClock(VERSION_TWO_STARTED_AT);
    await expectStatus(programs.startVersion(clientId, COACH_SESSION), 200);
    await programs.saveOverStoredDraft(clientId, beginnerPlan(second.id));
    await expectStatus(programs.publishStoredDraft(clientId, UTC), 200);

    // act
    const superseded = await programs.openOwnExercise(ANA_OWN, first.id);
    const published = await programs.openOwnExercise(ANA_OWN, second.id);

    // assert
    expect(superseded.status).toBe(200);
    expect(pageText(await visibleDocument(superseded))).toContain(
      RESISTANCE.name,
    );
    expect(published.status).toBe(200);
  });

  it("serves an archived exercise with its video and no word archived", async () => {
    // arrange
    const { ids, videoIds } = await anaWithPublishedPlan();
    const archivedId = ids["a session exercise"];
    await expectStatus(library.archive(COACH_SESSION, archivedId), 200);

    // act
    const response = await programs.openOwnExercise(ANA_OWN, archivedId);

    // assert
    expect(response.status).toBe(200);
    const visible = await visibleDocument(response);
    expect(pageText(visible)).toContain(RESISTANCE.name);
    expect(videoSourceOf(visible)).toBe(
      `/api/client/program/exercises/${archivedId}/video/${videoIds[archivedId]}`,
    );
    expect(pageText(visible).toLowerCase()).not.toContain("archived");
  });

  it.each([
    "in her coach's library that none of her versions uses",
    "only her draft uses",
    "only another client's program uses",
    "that is no exercise id",
  ] as const)(
    "answers 404 and We couldn't find this exercise for an exercise %s",
    async (which) => {
      // arrange
      const exerciseId = await exerciseIdFor(which);

      // act
      const response = await programs.openOwnExercise(ANA_OWN, exerciseId);

      // assert
      expect(response.status).toBe(404);
      const page = pageText(await visibleDocument(response.clone()));
      expect(page).toContain(NOT_FOUND);
      expect(page).toContain("Go to your program");
      const body = await response.text();
      expect(body).not.toContain(UNUSED.name);
      expect(body).not.toContain("Draft row");
      expect(body).not.toContain("Maria press");
    },
  );

  it("holds only that exercise and its swaps", async () => {
    // arrange
    const { ids } = await anaWithPublishedPlan();

    // act
    const response = await programs.openOwnExercise(
      ANA_OWN,
      ids["a session exercise"],
    );

    // assert
    const body = await response.text();
    expect(body).toContain(USES["a session exercise"].name);
    expect(body).toContain(USES["a swap"].name);
    expect(body).not.toContain(USES["a warm-up exercise"].name);
    expect(body).not.toContain(USES["a cardio segment exercise"].name);
    expect(body).not.toContain(UNUSED.name);
  });

  it("plays her video from the page's address with a range", async () => {
    // arrange
    const { ids } = await anaWithPublishedPlan();
    const page = await visibleDocument(
      await programs.openOwnExercise(ANA_OWN, ids["a session exercise"]),
    );
    const [, exerciseId = "", videoId = ""] =
      /\/api\/client\/program\/exercises\/([^/"]+)\/video\/([^/"]+)/.exec(
        videoSourceOf(page),
      ) ?? [];

    // act
    const response = await programs.openOwnExerciseVideo(ANA_OWN, {
      exerciseId,
      videoId,
      range: "bytes=0-99",
    });

    // assert
    expect(exerciseId).toBe(ids["a session exercise"]);
    expect(response.status).toBe(206);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      video.bytes.slice(0, 100),
    );
  });

  it("sends a signed-out visitor to sign in, refuses a coach account, and leads an ended or not-onboarded client as her other pages do", async () => {
    // arrange
    const { ids } = await anaWithPublishedPlan();
    const exerciseId = ids["a session exercise"];
    const signedOutProgram = await programs.openOwnProgram(SIGNED_OUT);
    const coachProgram = await programs.openOwnProgram(COACH_SESSION);
    await endHerCoaching();
    await onboarding.admit(MARIA, MARIA_OWN, SECOND_PURCHASE);
    const endedProgram = await programs.openOwnProgram(ANA_OWN);
    const unsentProgram = await programs.openOwnProgram(MARIA_OWN);

    // act
    const signedOut = await programs.openOwnExercise(SIGNED_OUT, exerciseId);
    const coach = await programs.openOwnExercise(COACH_SESSION, exerciseId);
    const ended = await programs.openOwnExercise(ANA_OWN, exerciseId);
    const unsent = await programs.openOwnExercise(MARIA_OWN, exerciseId);

    // assert
    expect(signedOut.status).toBe(signedOutProgram.status);
    expect(signInAddressOf(signedOut)).toBe(signInAddressOf(signedOutProgram));
    expect(signInAddressOf(signedOut)).toContain("/sign-in");
    expect(coach.status).toBe(coachProgram.status);
    expect(coach.status).toBe(403);
    expect(ended.status).toBe(302);
    expect(ended.headers.get("location")).toBe(
      endedProgram.headers.get("location"),
    );
    expect(ended.headers.get("location")).toBe("/client/ended");
    expect(unsent.status).toBe(302);
    expect(unsent.headers.get("location")).toBe(
      unsentProgram.headers.get("location"),
    );
    expect(unsent.headers.get("location")).toBe("/client/welcome");
  });
});

type PublishedPlan = {
  ids: Record<Use, string>;
  videoIds: Record<string, string>;
  unusedId: string;
};

/** Ana's published version 1: a session row with a swap, a warm-up, a cool-down and a cardio segment, each exercise with a video; an unused library exercise beside them. */
async function anaWithPublishedPlan(): Promise<PublishedPlan> {
  const entries = await Promise.all(
    (Object.keys(USES) as Use[]).map(async (use) => {
      const created = await library.playableExercise(USES[use], video);

      return [use, created] as const;
    }),
  );
  const created = Object.fromEntries(entries) as Record<
    Use,
    { exerciseId: string; videoId: string }
  >;
  const ids = Object.fromEntries(
    entries.map(([use, { exerciseId }]) => [use, exerciseId]),
  ) as Record<Use, string>;
  const unused = await library.createAccepted(COACH_SESSION, UNUSED);
  await programs.publishedReadingClient(ANA_OWN, planUsing(ids));

  return {
    ids,
    unusedId: unused.id,
    videoIds: Object.fromEntries(
      Object.values(created).map(({ exerciseId, videoId }) => [
        exerciseId,
        videoId,
      ]),
    ),
  };
}

async function exerciseIdFor(
  which:
    | "in her coach's library that none of her versions uses"
    | "only her draft uses"
    | "only another client's program uses"
    | "that is no exercise id",
): Promise<string> {
  switch (which) {
    case "in her coach's library that none of her versions uses": {
      const { unusedId } = await anaWithPublishedPlan();

      return unusedId;
    }
    case "only her draft uses": {
      const draftOnly = await library.createAccepted(COACH_SESSION, {
        ...RESISTANCE,
        name: "Draft row",
      });
      const clientId = await programs.approvedClient(ANA_OWN);
      await programs.start(clientId, PREFILLED_BEGINNER_SETUP);
      await programs.saveOverStoredDraft(clientId, beginnerPlan(draftOnly.id));

      return draftOnly.id;
    }
    case "only another client's program uses": {
      await anaWithPublishedPlan();
      const marias = await library.createAccepted(COACH_SESSION, {
        ...RESISTANCE,
        name: "Maria press",
      });
      await programs.publishedReadingClient(
        MARIA_OWN,
        beginnerPlan(marias.id),
        {
          visitor: MARIA,
          purchase: SECOND_PURCHASE,
        },
      );

      return marias.id;
    }
    case "that is no exercise id":
      await anaWithPublishedPlan();

      return "not-an-exercise";
  }
}

function planUsing(ids: Record<Use, string>) {
  return programPlan(
    planBlock({
      id: "b1",
      type: "foundation",
      weeks: 3,
      days: {
        tue: { kind: "session", sessionId: "b1-a" },
        sun: { kind: "cardio", cardioId: "b1-walk" },
      },
      rows: [
        exerciseRow("row-1", ids["a session exercise"], {
          slot: "A",
          substitutions: [ids["a swap"]],
        }),
      ],
      warmUp: [
        {
          id: "warm-1",
          exerciseId: ids["a warm-up exercise"],
          sets: 1,
          seconds: 30,
        },
      ],
      coolDown: {
        enabled: true,
        items: [
          {
            id: "cool-1",
            exerciseId: ids["a cool-down exercise"],
            seconds: 30,
          },
        ],
      },
      cardioSegments: [
        {
          id: "b1-walk-0",
          kind: "steady",
          exerciseId: ids["a cardio segment exercise"],
          minutes: 20,
          intensity: "easy",
        },
      ],
    }),
  );
}

function titleOf(page: string): string {
  return /<title>([^<]*)<\/title>/.exec(page)?.[1] ?? "";
}

function pageText(page: string): string {
  return textNodesOf(page).join(" ").replaceAll("&#x27;", "'");
}

function videoSourceOf(page: string): string {
  return /<video[^>]*\ssrc="([^"]*)"/.exec(page)?.[1] ?? "";
}

function signInAddressOf(response: Response): string {
  const location = new URL(response.headers.get("location") ?? "");

  return `${location.origin}${location.pathname}`;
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
    id: "evt_own_exercise_coaching_ended",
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
