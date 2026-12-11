import { describe, expect, it, vi } from "vitest";

import type {
  OpenAdmittedExerciseVideoUseCase,
  OpenExerciseVideoResult,
} from "~/bounded-contexts/programs/exercise-library/domain/exercise";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { ExerciseVideosFacadeAdapter } from "./exercise-videos-facade-adapter.server";

const EXERCISE_ID = "e0000000-0000-4000-8000-000000000001";
const VIDEO_ID = "9c1b0000-0000-4000-8000-000000000001";

function exerciseVideosFacadeAdapterAnswering(answer: OpenExerciseVideoResult) {
  let unitsOfWorkOpened = 0;
  const execute = vi.fn(async () => answer);
  const unitOfWork: UnitOfWork = async (work) => {
    unitsOfWorkOpened += 1;

    return work();
  };

  return {
    exerciseVideosFacadeAdapter: new ExerciseVideosFacadeAdapter({
      openAdmittedExerciseVideoUseCase: {
        execute,
      } as unknown as OpenAdmittedExerciseVideoUseCase,
      unitOfWork,
    }),
    execute,
    unitsOfWorkOpened: () => unitsOfWorkOpened,
  };
}

describe("ExerciseVideosFacadeAdapter", () => {
  it("answers what the use case answers for the asked exercise, video and range", async () => {
    // arrange
    const answer: OpenExerciseVideoResult = {
      status: "unsatisfiable",
      sizeBytes: 4_096,
    };
    const { exerciseVideosFacadeAdapter, execute } =
      exerciseVideosFacadeAdapterAnswering(answer);
    const request = {
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: { kind: "from", start: 9_000, end: null },
    } as const;

    // act
    const result = await exerciseVideosFacadeAdapter.openVideo(request);

    // assert
    expect(result).toBe(answer);
    expect(execute).toHaveBeenCalledExactlyOnceWith(request);
  });

  it("opens inside a unit of work, so it joins the caller's", async () => {
    // arrange
    const { exerciseVideosFacadeAdapter, unitsOfWorkOpened } =
      exerciseVideosFacadeAdapterAnswering({ status: "not-found" });

    // act
    await exerciseVideosFacadeAdapter.openVideo({
      exerciseId: EXERCISE_ID,
      videoId: VIDEO_ID,
      requested: null,
    });

    // assert
    expect(unitsOfWorkOpened()).toBe(1);
  });
});
