import { describe, expect, it } from "vitest";

import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  rowOf,
  snapshotOf,
} from "~test-support/version-documents";

import type { LibraryExercise } from "./library-exercise";
import { Program } from "./program";
import type { ExerciseRow, ProgramContent } from "./program-content";
import {
  ReadOwnExerciseUseCase,
  type OwnExerciseReading,
} from "./read-own-exercise-use-case";

const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";
const OTHER_CLIENT_ID = "client-2";

const SQUAT_ID = "squat";
const LEG_PRESS_ID = "leg-press";
const GOBLET_ID = "goblet-squat";
const ARM_CIRCLES_ID = "arm-circles";
const CHILDS_POSE_ID = "childs-pose";
const BIKE_ID = "bike";
const LUNGE_ID = "walking-lunge";
const DRAFTED_ID = "deadlift";
const PRESS_ID = "overhead-press";
const UNUSED_ID = "hip-thrust";
const DROPPED_ID = "cable-fly";

const LIBRARY_NAMES: Record<string, string> = {
  [SQUAT_ID]: "Squat",
  [LEG_PRESS_ID]: "Leg press",
  [GOBLET_ID]: "Goblet squat",
  [ARM_CIRCLES_ID]: "Arm circles",
  [CHILDS_POSE_ID]: "Child's pose",
  [BIKE_ID]: "Bike",
  [LUNGE_ID]: "Walking lunge",
  [DRAFTED_ID]: "Deadlift",
  [PRESS_ID]: "Overhead press",
  [UNUSED_ID]: "Hip thrust",
};

function libraryExerciseOf(id: string): LibraryExercise {
  return {
    id,
    name: LIBRARY_NAMES[id],
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles: ["Quadriceps"],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: `${LIBRARY_NAMES[id]} library cue.`,
    videoPath: null,
    archived: false,
  };
}

function archivedLibraryExerciseOf(id: string): LibraryExercise {
  return { ...libraryExerciseOf(id), archived: true };
}

function cuedRow(
  exerciseId: string,
  cues: string,
  substitutions: string[] = [],
): ExerciseRow {
  return { ...rowOf(exerciseId, substitutions), cues };
}

function withWarmUpCoolDownAndCardio(content: ProgramContent): ProgramContent {
  const [block] = content.plan.blocks;
  const [session] = block.sessions;

  return {
    ...content,
    plan: {
      blocks: [
        {
          ...block,
          sessions: [
            {
              ...session,
              warmUp: {
                items: [
                  {
                    id: "warm-up-1",
                    exerciseId: ARM_CIRCLES_ID,
                    sets: 1,
                    seconds: 30,
                  },
                ],
              },
              coolDown: {
                enabled: true,
                items: [
                  {
                    id: "cool-down-1",
                    exerciseId: CHILDS_POSE_ID,
                    seconds: 30,
                  },
                ],
              },
            },
          ],
          cardioSessions: [
            {
              id: "cardio-1",
              originId: "cardio-1",
              name: "Easy cardio",
              segments: [
                {
                  id: "segment-1",
                  kind: "steady",
                  exerciseId: BIKE_ID,
                  minutes: 30,
                  intensity: "easy",
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

function programOf(
  clientId: string,
  versions: ReturnType<typeof snapshotOf>[],
): Program {
  return Program.reconstitute({
    id: `program-${clientId}`,
    clientId,
    goal: "Build muscle",
    level: "intermediate",
    language: "ro",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: versions.some(({ status }) => status !== "draft")
      ? FIRST_PUBLISHED_AT
      : null,
    versions,
  });
}

const PROGRAM = programOf(CLIENT_ID, [
  snapshotOf(
    1,
    "superseded",
    contentOf("Version one", [cuedRow(LUNGE_ID, "Step long.", [GOBLET_ID])]),
  ),
  snapshotOf(
    2,
    "published",
    withWarmUpCoolDownAndCardio(
      contentOf("Version two", [
        cuedRow(SQUAT_ID, "Brace first.", [LEG_PRESS_ID, GOBLET_ID]),
        cuedRow(SQUAT_ID, "Slow down."),
        rowOf(DROPPED_ID),
      ]),
    ),
  ),
  snapshotOf(
    3,
    "draft",
    contentOf("Draft", [cuedRow(DRAFTED_ID, "Draft cue.", [SQUAT_ID])]),
  ),
]);

const OTHER_CLIENT_PROGRAM = programOf(OTHER_CLIENT_ID, [
  snapshotOf(1, "published", contentOf("Maria's", [rowOf(PRESS_ID)])),
]);

type Arrangement = {
  clientId?: string | null;
  programs?: Program[];
  archivedIds?: string[];
};

function arrangeUseCase({
  clientId = CLIENT_ID,
  programs = [PROGRAM, OTHER_CLIENT_PROGRAM],
  archivedIds = [],
}: Arrangement = {}) {
  const libraryAskedFor: (readonly string[])[] = [];
  const readOwnExerciseUseCase = new ReadOwnExerciseUseCase({
    ownClientPort: {
      clientIdOf: async (authSubjectId) =>
        authSubjectId === AUTH_SUBJECT_ID ? clientId : null,
    },
    programStorePort: {
      findByClientId: async (id) =>
        programs.find((program) => program.clientId === id) ?? null,
    },
    libraryExercisesPort: {
      listUsedByProgram: async (exerciseIds) => {
        libraryAskedFor.push(exerciseIds);

        return exerciseIds
          .filter((id) => id in LIBRARY_NAMES)
          .map((id) =>
            archivedIds.includes(id)
              ? archivedLibraryExerciseOf(id)
              : libraryExerciseOf(id),
          )
          .sort((first, second) => first.name.localeCompare(second.name));
      },
    },
  });

  return {
    libraryAskedFor,
    read: (exerciseId: string) =>
      readOwnExerciseUseCase.execute({
        authSubjectId: AUTH_SUBJECT_ID,
        exerciseId,
      }),
  };
}

function exerciseOf(reading: OwnExerciseReading) {
  if (reading.status !== "exercise") throw new Error("expected an exercise");

  return reading;
}

describe("ReadOwnExerciseUseCase", () => {
  it.each([
    ["a session exercise", SQUAT_ID],
    ["a swap", LEG_PRESS_ID],
    ["a warm-up exercise", ARM_CIRCLES_ID],
    ["a cool-down exercise", CHILDS_POSE_ID],
    ["a cardio segment exercise", BIKE_ID],
  ])(
    "opens for an exercise her published version uses as %s",
    async (_place, exerciseId) => {
      // arrange
      const { read } = arrangeUseCase();

      // act
      const reading = await read(exerciseId);

      // assert
      expect(exerciseOf(reading).exercise).toEqual(
        libraryExerciseOf(exerciseId),
      );
    },
  );

  it("opens for an exercise only a superseded version uses, with the library's cues and no swaps", async () => {
    // arrange
    const { read } = arrangeUseCase();

    // act
    const reading = exerciseOf(await read(LUNGE_ID));

    // assert
    expect(reading.exercise.id).toBe(LUNGE_ID);
    expect(reading.cues).toEqual(["Walking lunge library cue."]);
    expect(reading.swaps).toEqual([]);
  });

  it("gives her the cues of her published version", async () => {
    // arrange
    const { read } = arrangeUseCase();

    // act
    const reading = exerciseOf(await read(SQUAT_ID));

    // assert
    expect(reading.cues).toEqual(["Brace first.", "Slow down."]);
  });

  it("lists her swaps in the order the coach stored them, not the library's", async () => {
    // arrange
    const { read } = arrangeUseCase();

    // act
    const reading = exerciseOf(await read(SQUAT_ID));

    // assert
    expect(reading.swaps.map(({ id }) => id)).toEqual([
      LEG_PRESS_ID,
      GOBLET_ID,
    ]);
  });

  it.each([
    [
      "in her coach's library that none of her published versions uses",
      UNUSED_ID,
    ],
    ["only her draft uses", DRAFTED_ID],
    ["only another client's program uses", PRESS_ID],
    ["that does not exist", "not-an-exercise"],
    ["her version uses but the library no longer returns", DROPPED_ID],
  ])("answers not-found for an exercise %s", async (_case, exerciseId) => {
    // arrange
    const { read } = arrangeUseCase();

    // act
    const reading = await read(exerciseId);

    // assert
    expect(reading).toEqual({ status: "not-found" });
  });

  it("answers not-found for a client with no program", async () => {
    // arrange
    const { read, libraryAskedFor } = arrangeUseCase({
      programs: [OTHER_CLIENT_PROGRAM],
    });

    // act
    const reading = await read(SQUAT_ID);

    // assert
    expect(reading).toEqual({ status: "not-found" });
    expect(libraryAskedFor).toEqual([]);
  });

  it("answers not-found for an account that is no client", async () => {
    // arrange
    const { read, libraryAskedFor } = arrangeUseCase({ clientId: null });

    // act
    const reading = await read(SQUAT_ID);

    // assert
    expect(reading).toEqual({ status: "not-found" });
    expect(libraryAskedFor).toEqual([]);
  });

  it("leaves out a swap the library no longer returns and keeps the others in stored order", async () => {
    // arrange
    const program = programOf(CLIENT_ID, [
      snapshotOf(
        1,
        "published",
        contentOf("Version one", [
          rowOf(SQUAT_ID, [LEG_PRESS_ID, DROPPED_ID, GOBLET_ID]),
        ]),
      ),
    ]);
    const { read } = arrangeUseCase({ programs: [program] });

    // act
    const reading = exerciseOf(await read(SQUAT_ID));

    // assert
    expect(reading.swaps.map(({ id }) => id)).toEqual([
      LEG_PRESS_ID,
      GOBLET_ID,
    ]);
  });

  it("reads an archived exercise and its archived swaps as any other", async () => {
    // arrange
    const { read } = arrangeUseCase({
      archivedIds: [SQUAT_ID, LEG_PRESS_ID, GOBLET_ID],
    });

    // act
    const reading = exerciseOf(await read(SQUAT_ID));

    // assert
    expect(reading.exercise).toEqual(libraryExerciseOf(SQUAT_ID));
    expect(reading.swaps).toEqual([
      libraryExerciseOf(LEG_PRESS_ID),
      libraryExerciseOf(GOBLET_ID),
    ]);
  });

  it("asks the library for the exercise and its swaps only", async () => {
    // arrange
    const { read, libraryAskedFor } = arrangeUseCase();

    // act
    await read(SQUAT_ID);

    // assert
    expect(libraryAskedFor).toEqual([[SQUAT_ID, LEG_PRESS_ID, GOBLET_ID]]);
  });
});
