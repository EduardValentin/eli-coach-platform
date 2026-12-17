import { describe, expect, it } from "vitest";

import type {
  ExerciseVideoOpening,
  ExerciseVideoRequest,
} from "./exercise-videos-port";
import { OpenOwnExerciseVideoUseCase } from "./open-own-exercise-video-use-case";
import { Program } from "./program";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";

const AT = new Date("2026-12-04T12:00:00.000Z");
const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";

const OPENED: ExerciseVideoOpening = {
  status: "opened",
  mediaType: "video/mp4",
  bytes: (async function* () {})(),
  sizeBytes: 100,
  served: { start: 10, end: 19 },
};

function contentUsing(exerciseId: string): ProgramContent {
  const row: ExerciseRow = {
    id: "row-1",
    exerciseId,
    slot: "A",
    startSets: [],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
  const block = {
    id: "block-1",
    originId: "block-1",
    calendar: {
      mon: { kind: "rest" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
    sessions: [
      {
        id: "session-1",
        originId: "session-1",
        name: "Full body",
        warmUp: { items: [] },
        coolDown: { enabled: false, items: [] },
        rows: [row],
      },
    ],
    cardioSessions: [],
  } as unknown as Block;

  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks: [block] },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

function versionOf(
  number: number,
  status: ProgramVersionSnapshot["status"],
  exerciseId: string,
): ProgramVersionSnapshot {
  return {
    number,
    status,
    content: contentUsing(exerciseId),
    guideTexts: {},
    changeNote: "",
    createdAt: AT,
    updatedAt: AT,
    publishedAt: status === "draft" ? null : AT,
  };
}

function programWith(...versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: AT,
    updatedAt: AT,
    dayOne: versions.some((version) => version.status !== "draft") ? AT : null,
    versions,
  });
}

type Arrangement = {
  clientId?: string | null;
  coachingEnded?: boolean;
  program?: Program | null;
};

function openVideo(
  { clientId = CLIENT_ID, coachingEnded = false, program = null }: Arrangement,
  exerciseId: string,
) {
  const opened: ExerciseVideoRequest[] = [];
  const openOwnExerciseVideoUseCase = new OpenOwnExerciseVideoUseCase({
    ownClientPort: { clientIdOf: async () => clientId },
    coachingEndedPort: { hasEnded: async () => coachingEnded },
    programStorePort: { findByClientId: async () => program },
    exerciseVideosPort: {
      open: async (request) => {
        opened.push(request);

        return OPENED;
      },
    },
  });

  return {
    opened,
    opening: openOwnExerciseVideoUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      exerciseId,
      videoId: "video-1",
      requested: { kind: "from", start: 10, end: 19 },
    }),
  };
}

describe("OpenOwnExerciseVideoUseCase", () => {
  it("opens a video her published version uses and passes the range through", async () => {
    // arrange
    const program = programWith(versionOf(1, "published", "squat"));
    const { opening, opened } = openVideo({ program }, "squat");

    // act
    const result = await opening;

    // assert
    expect(result).toBe(OPENED);
    expect(opened).toEqual([
      {
        exerciseId: "squat",
        videoId: "video-1",
        requested: { kind: "from", start: 10, end: 19 },
      },
    ]);
  });

  it("opens the video of an exercise only a superseded version uses", async () => {
    // arrange
    const program = programWith(
      versionOf(1, "superseded", "old"),
      versionOf(2, "published", "squat"),
    );
    const { opening } = openVideo({ program }, "old");

    // act
    const result = await opening;

    // assert
    expect(result).toBe(OPENED);
  });

  it.each<[string, Arrangement, string]>([
    ["the subject has no client", { clientId: null }, "squat"],
    ["she has no program", { program: null }, "squat"],
    [
      "her coaching has ended",
      {
        coachingEnded: true,
        program: programWith(versionOf(1, "published", "squat")),
      },
      "squat",
    ],
    [
      "only her draft uses the exercise",
      {
        program: programWith(
          versionOf(1, "published", "squat"),
          versionOf(2, "draft", "drafted"),
        ),
      },
      "drafted",
    ],
    [
      "no version of hers uses the exercise",
      { program: programWith(versionOf(1, "published", "squat")) },
      "other",
    ],
  ])(
    "is not found, without asking the video port, when %s",
    async (_case, arrangement, exerciseId) => {
      // arrange
      const { opening, opened } = openVideo(arrangement, exerciseId);

      // act
      const result = await opening;

      // assert
      expect(result).toEqual({ status: "not-found" });
      expect(opened).toEqual([]);
    },
  );
});
