import { describe, expect, it, vi } from "vitest";

import { Exercise, type ExerciseSnapshot } from "./exercise";
import type { ExerciseLibraryPort } from "./exercise-library-port";
import type {
  ExerciseVideoOpening,
  ExerciseVideoStorePort,
} from "./exercise-video-store-port";
import { OpenAdmittedExerciseVideoUseCase } from "./open-admitted-exercise-video-use-case";

const STORED_AT = new Date("2026-10-15T09:00:00.000Z");
const EXERCISE_ID = "e0000000-0000-4000-8000-000000000001";
const VIDEO_ID = "9c1b0000-0000-4000-8000-000000000001";

const SQUAT: ExerciseSnapshot = {
  id: EXERCISE_ID,
  ownerAccountId: "c0000000-0000-4000-8000-000000000001",
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  primaryMuscles: ["Quadriceps"],
  secondaryMuscles: [],
  equipment: [],
  difficulty: "Beginner",
  pattern: "squat",
  role: "main-compound",
  tags: [],
  cues: "",
  video: { videoId: VIDEO_ID, format: "mov", sizeBytes: 4_096 },
  archivedAt: null,
  createdAt: STORED_AT,
  updatedAt: STORED_AT,
};

const BYTES: AsyncIterable<Uint8Array> = {
  async *[Symbol.asyncIterator]() {
    yield new Uint8Array([1, 2, 3]);
  },
};

function createUseCase(snapshot: ExerciseSnapshot | null = SQUAT) {
  const library = {
    findById: vi.fn(async (exerciseId: string) =>
      snapshot?.id === exerciseId ? Exercise.reconstitute(snapshot) : null,
    ),
  } satisfies Pick<ExerciseLibraryPort, "findById">;
  const store = {
    open: vi.fn(async (): Promise<ExerciseVideoOpening> => ({
      status: "opened",
      bytes: BYTES,
      sizeBytes: 4_096,
      served: { start: 0, end: 2 },
    })),
  } satisfies Pick<ExerciseVideoStorePort, "open">;

  return {
    openAdmittedExerciseVideoUseCase: new OpenAdmittedExerciseVideoUseCase({
      exerciseLibraryPort: library,
      exerciseVideoStorePort: store,
    }),
    library,
    store,
  };
}

describe("OpenAdmittedExerciseVideoUseCase", () => {
  it("opens the requested range of the exercise's stored video, in its media type", async () => {
    // arrange
    const { openAdmittedExerciseVideoUseCase, library, store } =
      createUseCase();
    const requested = { kind: "from", start: 0, end: 2 } as const;

    // act
    const result = await openAdmittedExerciseVideoUseCase.execute({
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested,
    });

    // assert
    expect(result).toEqual({
      status: "opened",
      mediaType: "video/quicktime",
      bytes: BYTES,
      sizeBytes: 4_096,
      served: { start: 0, end: 2 },
    });
    expect(library.findById).toHaveBeenCalledExactlyOnceWith(EXERCISE_ID);
    expect(store.open).toHaveBeenCalledWith(VIDEO_ID, requested);
  });

  it("opens the video of an archived exercise", async () => {
    // arrange
    const { openAdmittedExerciseVideoUseCase } = createUseCase({
      ...SQUAT,
      archivedAt: STORED_AT,
    });

    // act
    const result = await openAdmittedExerciseVideoUseCase.execute({
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: null,
    });

    // assert
    expect(result.status).toBe("opened");
  });

  it("passes an unsatisfiable range through with the video's size", async () => {
    // arrange
    const { openAdmittedExerciseVideoUseCase, store } = createUseCase();
    store.open.mockResolvedValueOnce({
      status: "unsatisfiable",
      sizeBytes: 4_096,
    });

    // act
    const result = await openAdmittedExerciseVideoUseCase.execute({
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: { kind: "from", start: 9_000, end: null },
    });

    // assert
    expect(result).toEqual({ status: "unsatisfiable", sizeBytes: 4_096 });
  });

  it("answers not found for an unknown exercise without opening the file", async () => {
    // arrange
    const { openAdmittedExerciseVideoUseCase, store } = createUseCase(null);

    // act
    const result = await openAdmittedExerciseVideoUseCase.execute({
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: null,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(store.open).not.toHaveBeenCalled();
  });

  it("answers not found for an exercise without a video without opening the file", async () => {
    // arrange
    const { openAdmittedExerciseVideoUseCase, store } = createUseCase({
      ...SQUAT,
      video: null,
    });

    // act
    const result = await openAdmittedExerciseVideoUseCase.execute({
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: null,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(store.open).not.toHaveBeenCalled();
  });

  it("answers not found for a video id that is not the exercise's stored one without opening the file", async () => {
    // arrange
    const { openAdmittedExerciseVideoUseCase, library, store } =
      createUseCase();

    // act
    const result = await openAdmittedExerciseVideoUseCase.execute({
      exerciseId: EXERCISE_ID,
      videoId: "9c1b0000-0000-4000-8000-000000000000",
      requested: null,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(library.findById).toHaveBeenCalledOnce();
    expect(store.open).not.toHaveBeenCalled();
  });

  it("answers not found when the stored file has gone", async () => {
    // arrange
    const { openAdmittedExerciseVideoUseCase, store } = createUseCase();
    store.open.mockResolvedValueOnce({ status: "missing" });

    // act
    const result = await openAdmittedExerciseVideoUseCase.execute({
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: null,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(store.open).toHaveBeenCalledOnce();
  });
});
