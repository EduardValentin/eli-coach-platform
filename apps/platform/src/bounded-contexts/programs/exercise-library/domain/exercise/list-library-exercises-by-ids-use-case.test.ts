import { describe, expect, it, vi } from "vitest";

import { Exercise, type ExerciseSnapshot } from "./exercise";
import type { ExerciseLibraryPort } from "./exercise-library-port";
import { ListLibraryExercisesByIdsUseCase } from "./list-library-exercises-by-ids-use-case";

const AT = new Date("2026-10-14T09:00:00.000Z");
const WALK_ID = "e0000000-0000-4000-8000-000000000001";
const BIKE_ID = "e0000000-0000-4000-8000-000000000002";

const WALK_SNAPSHOT: ExerciseSnapshot = {
  id: WALK_ID,
  ownerAccountId: "c0000000-0000-4000-8000-000000000001",
  name: "Incline walk",
  type: "cardio",
  unit: "time",
  perSide: false,
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: [],
  difficulty: "Beginner",
  pattern: null,
  role: null,
  tags: [],
  cues: "",
  video: null,
  archivedAt: null,
  createdAt: AT,
  updatedAt: AT,
};

const BIKE_SNAPSHOT: ExerciseSnapshot = {
  ...WALK_SNAPSHOT,
  id: BIKE_ID,
  ownerAccountId: "c0000000-0000-4000-8000-000000000002",
  name: "Bike",
  archivedAt: AT,
};

describe("ListLibraryExercisesByIdsUseCase", () => {
  it("answers the named exercises with their status, archived ones included", async () => {
    // arrange
    const exerciseLibraryPort = {
      listByIds: vi.fn(async () => [
        Exercise.reconstitute(WALK_SNAPSHOT),
        Exercise.reconstitute(BIKE_SNAPSHOT),
      ]),
    } satisfies Pick<ExerciseLibraryPort, "listByIds">;
    const listLibraryExercisesByIdsUseCase =
      new ListLibraryExercisesByIdsUseCase({ exerciseLibraryPort });

    // act
    const exercises = await listLibraryExercisesByIdsUseCase.execute([
      WALK_ID,
      BIKE_ID,
    ]);

    // assert
    expect(exercises).toEqual([
      { ...WALK_SNAPSHOT, status: "active" },
      { ...BIKE_SNAPSHOT, status: "archived" },
    ]);
    expect(exerciseLibraryPort.listByIds).toHaveBeenCalledExactlyOnceWith([
      WALK_ID,
      BIKE_ID,
    ]);
  });
});
