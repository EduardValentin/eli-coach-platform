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
  exerciseRow,
  planBlock,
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

const ANA_CLIENT: AccountSession = {
  sessionId: "sess_own_video_ana",
  subjectId: "user_own_video_ana",
};

const MARIA_CLIENT: AccountSession = {
  sessionId: "sess_own_video_maria",
  subjectId: "user_own_video_maria",
};

const MARIA: Visitor = {
  email: "maria.own-video@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

const NOT_FOUND_BODY = "Not Found";
const UNKNOWN_ID = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";

const RESISTANCE: ExerciseFields = {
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

const USES = [
  { use: "a session row", exercise: { ...RESISTANCE, name: "Row squat" } },
  { use: "a substitution", exercise: { ...RESISTANCE, name: "Swap press" } },
  { use: "a warm-up", exercise: { ...STRETCH, name: "Warm-up circles" } },
  { use: "a cool-down", exercise: { ...STRETCH, name: "Cool-down fold" } },
  { use: "a cardio segment", exercise: { ...CARDIO, name: "Easy walk" } },
] as const;

type Use = (typeof USES)[number]["use"];

type Playable = { exerciseId: string; videoId: string };

let video: UploadedVideo;

describe("a client playing the video of an exercise in her program", () => {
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

  describe("an exercise her published version uses", () => {
    it("plays the whole video in the library's media type with the stored bytes", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();

      // act
      const response = await programs.openOwnExerciseVideo(
        ANA_CLIENT,
        exercises["a session row"],
      );

      // assert
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("video/mp4");
      expect(response.headers.get("Content-Length")).toBe(
        String(video.bytes.byteLength),
      );
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(video.bytes);
    });

    it.each(USES.map(({ use }) => use))(
      "plays the video of an exercise used as %s",
      async (use) => {
        // arrange
        const { exercises } = await clientWithPublishedPlan();

        // act
        const response = await programs.openOwnExerciseVideo(
          ANA_CLIENT,
          exercises[use],
        );

        // assert
        expect(response.status).toBe(200);
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(
          video.bytes,
        );
      },
    );

    it("serves the asked bytes when she seeks", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const size = video.bytes.byteLength;

      // act
      const response = await programs.openOwnExerciseVideo(ANA_CLIENT, {
        ...exercises["a session row"],
        range: "bytes=100-199",
      });

      // assert
      expect(response.status).toBe(206);
      expect(response.headers.get("Content-Range")).toBe(
        `bytes 100-199/${size}`,
      );
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(
        video.bytes.slice(100, 200),
      );
    });

    it("answers 416 with the size for a range past the end", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const size = video.bytes.byteLength;

      // act
      const response = await programs.openOwnExerciseVideo(ANA_CLIENT, {
        ...exercises["a session row"],
        range: `bytes=${size}-`,
      });

      // assert
      expect(response.status).toBe(416);
      expect(response.headers.get("Content-Range")).toBe(`bytes */${size}`);
    });

    it("still plays the video of an exercise the coach has archived in her library", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const archived = exercises["a session row"];
      await expectStatus(
        library.archive(COACH_SESSION, archived.exerciseId),
        200,
      );

      // act
      const response = await programs.openOwnExerciseVideo(
        ANA_CLIENT,
        archived,
      );

      // assert
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(video.bytes);
    });
  });

  describe("what is refused as not found", () => {
    it("refuses an exercise of the library none of her versions uses, as it refuses an unknown video, and plays one she uses", async () => {
      // arrange
      const { exercises, unused } = await clientWithPublishedPlan();

      // act
      const refused = await programs.openOwnExerciseVideo(ANA_CLIENT, unused);
      const unknown = await programs.openOwnExerciseVideo(ANA_CLIENT, {
        exerciseId: UNKNOWN_ID,
        videoId: UNKNOWN_ID,
      });
      const played = await programs.openOwnExerciseVideo(
        ANA_CLIENT,
        exercises["a cool-down"],
      );

      // assert
      expect(refused.status).toBe(404);
      expect(await refused.text()).toBe(NOT_FOUND_BODY);
      expect(unknown.status).toBe(404);
      expect(await unknown.text()).toBe(NOT_FOUND_BODY);
      expect(played.status).toBe(200);
    });

    it("refuses an exercise only her draft uses, as the coach still plays it", async () => {
      // arrange
      const draftExercise = await uploaded({
        ...RESISTANCE,
        name: "Draft row",
      });
      await programs.approvedClient(ANA_CLIENT);
      const clientId = await onboarding.clientIdOf(ANA_CLIENT);
      await programs.start(clientId, {
        goal: "Lose fat",
        level: "beginner",
        trainingDays: 3,
        sessionMinutes: 60,
        language: "en",
        dailySteps: 6000,
        splitShape: "full-body",
        equipment: ["Full gym", "Dumbbells"],
      });
      await programs.saveOverStoredDraft(
        clientId,
        planWithRow(draftExercise.exerciseId),
      );

      // act
      const response = await programs.openOwnExerciseVideo(
        ANA_CLIENT,
        draftExercise,
      );

      // assert
      expect(response.status).toBe(404);
      expect(
        (
          await library.playVideo(
            COACH_SESSION,
            draftExercise.exerciseId,
            draftExercise,
          )
        ).status,
      ).toBe(200);
    });

    it("refuses an exercise only another client's program uses, and plays her own", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const marias = await uploaded({ ...RESISTANCE, name: "Maria's press" });
      await programs.publishedReadingClient(
        MARIA_CLIENT,
        planWithRow(marias.exerciseId),
        { visitor: MARIA, purchase: SECOND_PURCHASE },
      );

      // act
      const refused = await programs.openOwnExerciseVideo(ANA_CLIENT, marias);
      const played = await programs.openOwnExerciseVideo(
        ANA_CLIENT,
        exercises["a warm-up"],
      );

      // assert
      expect(refused.status).toBe(404);
      expect(played.status).toBe(200);
    });

    it("refuses a signed-out visitor as not found, and plays the client", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const asked = exercises["a session row"];

      // act
      const visitor = await programs.openOwnExerciseVideo(SIGNED_OUT, asked);
      const client = await programs.openOwnExerciseVideo(ANA_CLIENT, asked);

      // assert
      expect(visitor.status).toBe(404);
      expect(await visitor.text()).toBe(NOT_FOUND_BODY);
      expect(client.status).toBe(200);
    });

    it("refuses a client whose coaching has ended, for an exercise her version uses", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const asked = exercises["a session row"];
      const before = await programs.openOwnExerciseVideo(ANA_CLIENT, asked);
      await endHerCoaching();

      // act
      const response = await programs.openOwnExerciseVideo(ANA_CLIENT, asked);

      // assert
      expect(before.status).toBe(200);
      expect(response.status).toBe(404);
    });

    it("refuses a coach account on the client's address, while the coach's own address still plays it", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const asked = exercises["a session row"];

      // act
      const onClientAddress = await programs.openOwnExerciseVideo(
        COACH_SESSION,
        asked,
      );
      const onCoachAddress = await library.playVideo(
        COACH_SESSION,
        asked.exerciseId,
        asked,
      );

      // assert
      expect(onClientAddress.status).toBe(404);
      expect(onCoachAddress.status).toBe(200);
    });

    it.each([
      ["an exercise id that is not an id", "abc", UNKNOWN_ID],
      ["a video id that is not an id", UNKNOWN_ID, "1"],
    ])(
      "answers not found for %s, never a server error",
      async (_case, exerciseId, videoId) => {
        // arrange
        await clientWithPublishedPlan();

        // act
        const response = await programs.openOwnExerciseVideo(ANA_CLIENT, {
          exerciseId,
          videoId,
        });

        // assert
        expect(response.status).toBe(404);
        expect(await response.text()).toBe(NOT_FOUND_BODY);
      },
    );

    it("refuses a video id that is not the exercise's stored video, and plays the stored one", async () => {
      // arrange
      const { exercises } = await clientWithPublishedPlan();
      const asked = exercises["a session row"];

      // act
      const wrongVideo = await programs.openOwnExerciseVideo(ANA_CLIENT, {
        exerciseId: asked.exerciseId,
        videoId: UNKNOWN_ID,
      });
      const storedVideo = await programs.openOwnExerciseVideo(
        ANA_CLIENT,
        asked,
      );

      // assert
      expect(wrongVideo.status).toBe(404);
      expect(storedVideo.status).toBe(200);
    });
  });
});

async function uploaded(fields: ExerciseFields): Promise<Playable> {
  const response = await library.createWithVideo(
    COACH_SESSION,
    { ...fields, video: "attach" },
    video,
  );
  await expectStatus(Promise.resolve(response), 200);
  const rows = (await library.exerciseRows()).filter(
    ({ name }) => name === fields.name,
  );
  const [created] = rows;

  if (!created) {
    throw new Error(`${fields.name} was not stored.`);
  }

  const { videoId } = await library.videoColumnsOf(created.id);

  if (!videoId) {
    throw new Error(`${fields.name} stored no video.`);
  }

  return { exerciseId: created.id, videoId };
}

async function clientWithPublishedPlan(): Promise<{
  exercises: Record<Use, Playable>;
  unused: Playable;
}> {
  const entries = await Promise.all(
    USES.map(async ({ use, exercise }) => [use, await uploaded(exercise)]),
  );
  const exercises = Object.fromEntries(entries) as Record<Use, Playable>;
  const unused = await uploaded({ ...RESISTANCE, name: "Unused lunge" });
  await programs.publishedReadingClient(ANA_CLIENT, planUsing(exercises));

  return { exercises, unused };
}

function planUsing(exercises: Record<Use, Playable>) {
  return plan(
    planBlock({
      id: "b1",
      type: "foundation",
      weeks: 3,
      days: {
        tue: { kind: "session", sessionId: "b1-a" },
        sun: { kind: "cardio", cardioId: "b1-walk" },
      },
      rows: [
        exerciseRow("row-1", exercises["a session row"].exerciseId, {
          slot: "A",
          substitutions: [exercises["a substitution"].exerciseId],
        }),
      ],
      warmUp: [
        {
          id: "warm-1",
          exerciseId: exercises["a warm-up"].exerciseId,
          sets: 1,
          seconds: 30,
        },
      ],
      coolDown: {
        enabled: true,
        items: [
          {
            id: "cool-1",
            exerciseId: exercises["a cool-down"].exerciseId,
            seconds: 30,
          },
        ],
      },
      cardioSegments: [
        {
          id: "b1-walk-0",
          kind: "steady",
          exerciseId: exercises["a cardio segment"].exerciseId,
          minutes: 20,
          intensity: "easy",
        },
      ],
    }),
  );
}

function planWithRow(exerciseId: string) {
  return plan(
    planBlock({
      id: "b1",
      type: "foundation",
      weeks: 3,
      days: { tue: { kind: "session", sessionId: "b1-a" } },
      rows: [exerciseRow("row-1", exerciseId, { slot: "A" })],
    }),
  );
}

function plan(...blocks: ReturnType<typeof planBlock>[]) {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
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

async function endHerCoaching(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_own_video_coaching_ended",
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
