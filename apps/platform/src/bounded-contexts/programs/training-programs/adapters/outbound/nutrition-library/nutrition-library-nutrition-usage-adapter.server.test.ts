import { describe, expect, it } from "vitest";

import type {
  NutritionUsageFacade,
  VersionNutritionUsage,
  VersionNutritionUsageRecording,
} from "~/bounded-contexts/programs/nutrition-library/public/nutrition-usage-facade";

import { NutritionLibraryNutritionUsageAdapter } from "./nutrition-library-nutrition-usage-adapter.server";

class NutritionUsageFacadeDouble implements NutritionUsageFacade {
  readonly recorded: VersionNutritionUsage[] = [];

  constructor(
    private readonly recording: VersionNutritionUsageRecording = {
      status: "recorded",
    },
  ) {}

  async recordVersionUsage(
    usage: VersionNutritionUsage,
  ): Promise<VersionNutritionUsageRecording> {
    this.recorded.push(usage);

    return this.recording;
  }
}

describe("NutritionLibraryNutritionUsageAdapter", () => {
  it("hands the library the foods and recipes one program version places, for the coach", async () => {
    // arrange
    const nutritionUsageFacadeDouble = new NutritionUsageFacadeDouble();
    const nutritionLibraryNutritionUsageAdapter =
      new NutritionLibraryNutritionUsageAdapter(nutritionUsageFacadeDouble);

    // act
    await nutritionLibraryNutritionUsageAdapter.recordVersionUsage({
      coachAccountId: "coach-account-1",
      programId: "program-1",
      versionNumber: 2,
      foodIds: ["food-1", "food-2"],
      recipeIds: ["recipe-1"],
    });

    // assert
    expect(nutritionUsageFacadeDouble.recorded).toEqual([
      {
        coachAccountId: "coach-account-1",
        programId: "program-1",
        versionNumber: 2,
        foodIds: ["food-1", "food-2"],
        recipeIds: ["recipe-1"],
      },
    ]);
  });

  it("fails when the library knows one of the items as none of the coach's, so the caller's unit of work rolls back", async () => {
    // arrange
    const nutritionLibraryNutritionUsageAdapter =
      new NutritionLibraryNutritionUsageAdapter(
        new NutritionUsageFacadeDouble({ status: "unknown-item" }),
      );

    // act
    const recorded = nutritionLibraryNutritionUsageAdapter.recordVersionUsage({
      coachAccountId: "coach-account-1",
      programId: "program-1",
      versionNumber: 1,
      foodIds: ["food-9"],
      recipeIds: [],
    });

    // assert
    await expect(recorded).rejects.toThrow(
      "The library refused program program-1 version 1's foods and recipes: unknown-item.",
    );
  });
});
