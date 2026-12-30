import { describe, expect, it } from "vitest";

import type { RecordNutritionUsageUseCase } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type { VersionNutritionUsageRecording } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-usage-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { NutritionUsageFacadeAdapter } from "./nutrition-usage-facade-adapter.server";

const COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000001";
const PROGRAM_ID = "a0000000-0000-4000-8000-000000000001";
const OATS_ID = "f0000000-0000-4000-8000-000000000001";
const PORRIDGE_ID = "e0000000-0000-4000-8000-000000000001";

function nutritionUsageFacadeAdapterAnswering(
  recording: VersionNutritionUsageRecording,
) {
  const recorded: unknown[] = [];
  let unitsOfWorkOpened = 0;
  let unitsOfWorkOpenWhenRecording = 0;
  const recordNutritionUsageUseCase = {
    execute: async (input: unknown) => {
      recorded.push(input);
      unitsOfWorkOpenWhenRecording = unitsOfWorkOpened;

      return recording;
    },
  } as unknown as RecordNutritionUsageUseCase;
  const unitOfWork: UnitOfWork = async (work) => {
    unitsOfWorkOpened += 1;

    return work();
  };

  return {
    nutritionUsageFacadeAdapter: new NutritionUsageFacadeAdapter({
      recordNutritionUsageUseCase,
      unitOfWork,
    }),
    recorded,
    unitsOfWorkOpened: () => unitsOfWorkOpened,
    unitsOfWorkOpenWhenRecording: () => unitsOfWorkOpenWhenRecording,
  };
}

describe("NutritionUsageFacadeAdapter", () => {
  it.each<VersionNutritionUsageRecording>([
    { status: "recorded" },
    { status: "unknown-item" },
  ])(
    "records the foods and recipes a program version places for the coach as their owner and answers %o",
    async (recording) => {
      // arrange
      const { nutritionUsageFacadeAdapter, recorded } =
        nutritionUsageFacadeAdapterAnswering(recording);

      // act
      const answer = await nutritionUsageFacadeAdapter.recordVersionUsage({
        coachAccountId: COACH_ACCOUNT_ID,
        programId: PROGRAM_ID,
        versionNumber: 3,
        foodIds: [OATS_ID],
        recipeIds: [PORRIDGE_ID],
      });

      // assert
      expect(answer).toEqual(recording);
      expect(recorded).toEqual([
        {
          ownerAccountId: COACH_ACCOUNT_ID,
          programId: PROGRAM_ID,
          versionNumber: 3,
          foodIds: [OATS_ID],
          recipeIds: [PORRIDGE_ID],
        },
      ]);
    },
  );

  it("records inside a unit of work, so it joins the caller's", async () => {
    // arrange
    const {
      nutritionUsageFacadeAdapter,
      unitsOfWorkOpened,
      unitsOfWorkOpenWhenRecording,
    } = nutritionUsageFacadeAdapterAnswering({ status: "recorded" });

    // act
    await nutritionUsageFacadeAdapter.recordVersionUsage({
      coachAccountId: COACH_ACCOUNT_ID,
      programId: PROGRAM_ID,
      versionNumber: 1,
      foodIds: [],
      recipeIds: [],
    });

    // assert
    expect(unitsOfWorkOpened()).toBe(1);
    expect(unitsOfWorkOpenWhenRecording()).toBe(1);
  });
});
