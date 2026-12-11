import { describe, expect, it } from "vitest";

import type {
  ExerciseVideoAnswer,
  ExerciseVideoRequest,
  ExerciseVideosFacade,
} from "~/bounded-contexts/programs/exercise-library/public/exercise-videos-facade";

import { ExerciseLibraryExerciseVideosAdapter } from "./exercise-library-exercise-videos-adapter.server";

class ExerciseVideosFacadeDouble implements ExerciseVideosFacade {
  readonly asked: ExerciseVideoRequest[] = [];

  constructor(private readonly answer: ExerciseVideoAnswer) {}

  async openVideo(request: ExerciseVideoRequest): Promise<ExerciseVideoAnswer> {
    this.asked.push(request);

    return this.answer;
  }
}

describe("ExerciseLibraryExerciseVideosAdapter.open", () => {
  it("asks the library for the request as given and answers what it opened", async () => {
    // arrange
    const bytes = (async function* () {
      yield new Uint8Array([1, 2, 3]);
    })();
    const opened: ExerciseVideoAnswer = {
      status: "opened",
      mediaType: "video/mp4",
      bytes,
      sizeBytes: 300,
      served: { start: 0, end: 2 },
    };
    const exerciseVideosFacadeDouble = new ExerciseVideosFacadeDouble(opened);
    const request: ExerciseVideoRequest = {
      exerciseId: "exercise-1",
      videoId: "video-1",
      requested: { kind: "from", start: 0, end: 2 },
    };

    // act
    const answer = await new ExerciseLibraryExerciseVideosAdapter(
      exerciseVideosFacadeDouble,
    ).open(request);

    // assert
    expect(exerciseVideosFacadeDouble.asked).toEqual([request]);
    expect(answer).toBe(opened);
  });

  it.each([
    { status: "unsatisfiable", sizeBytes: 300 },
    { status: "not-found" },
  ] as const)(
    "answers the library's $status answer as it is",
    async (given) => {
      // arrange
      const adapter = new ExerciseLibraryExerciseVideosAdapter(
        new ExerciseVideosFacadeDouble(given),
      );

      // act
      const answer = await adapter.open({
        exerciseId: "exercise-1",
        videoId: "video-1",
        requested: null,
      });

      // assert
      expect(answer).toEqual(given);
    },
  );
});
