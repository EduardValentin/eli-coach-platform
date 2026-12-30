import { describe, expect, it, vi } from "vitest";

import type { FoodLibraryPort } from "./food-library-port";
import type { NutritionUsagePort } from "./nutrition-usage-port";
import type { RecipeLibraryPort } from "./recipe-library-port";
import { RecordNutritionUsageUseCase } from "./record-nutrition-usage-use-case";

const COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000001";
const OTHER_COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000002";
const PROGRAM_ID = "a0000000-0000-4000-8000-000000000001";
const OATS_ID = "f0000000-0000-4000-8000-000000000001";
const MILK_ID = "f0000000-0000-4000-8000-000000000002";
const OTHER_COACHS_RICE_ID = "f0000000-0000-4000-8000-000000000003";
const PORRIDGE_ID = "e0000000-0000-4000-8000-000000000001";
const OTHER_COACHS_CURRY_ID = "e0000000-0000-4000-8000-000000000002";
const UNKNOWN_ID = "d0000000-0000-4000-8000-000000000404";

const VERSION = {
  ownerAccountId: COACH_ACCOUNT_ID,
  programId: PROGRAM_ID,
  versionNumber: 2,
};

function ownedAmong(ownerOf: ReadonlyMap<string, string>) {
  return async (ownerAccountId: string, ids: readonly string[]) =>
    ids.filter((id) => ownerOf.get(id) === ownerAccountId);
}

function createUseCase() {
  const nutritionUsagePort = {
    replaceVersionUsage: vi.fn<NutritionUsagePort["replaceVersionUsage"]>(
      async () => undefined,
    ),
  } satisfies NutritionUsagePort;
  const recordNutritionUsageUseCase = new RecordNutritionUsageUseCase({
    foodLibraryPort: {
      ownedIdsAmong: ownedAmong(
        new Map([
          [OATS_ID, COACH_ACCOUNT_ID],
          [MILK_ID, COACH_ACCOUNT_ID],
          [OTHER_COACHS_RICE_ID, OTHER_COACH_ACCOUNT_ID],
        ]),
      ),
    } satisfies Pick<FoodLibraryPort, "ownedIdsAmong">,
    recipeLibraryPort: {
      ownedIdsAmong: ownedAmong(
        new Map([
          [PORRIDGE_ID, COACH_ACCOUNT_ID],
          [OTHER_COACHS_CURRY_ID, OTHER_COACH_ACCOUNT_ID],
        ]),
      ),
    } satisfies Pick<RecipeLibraryPort, "ownedIdsAmong">,
    nutritionUsagePort,
  });

  return { recordNutritionUsageUseCase, nutritionUsagePort };
}

describe("RecordNutritionUsageUseCase", () => {
  it("records the foods and recipes of hers a program version places", async () => {
    // arrange
    const { recordNutritionUsageUseCase, nutritionUsagePort } = createUseCase();

    // act
    const result = await recordNutritionUsageUseCase.execute({
      ...VERSION,
      foodIds: [OATS_ID, MILK_ID],
      recipeIds: [PORRIDGE_ID],
    });

    // assert
    expect(result).toEqual({ status: "recorded" });
    expect(
      nutritionUsagePort.replaceVersionUsage,
    ).toHaveBeenCalledExactlyOnceWith({
      programId: PROGRAM_ID,
      versionNumber: 2,
      foodIds: [OATS_ID, MILK_ID],
      recipeIds: [PORRIDGE_ID],
    });
  });

  it("records a food or recipe the version places several times once", async () => {
    // arrange
    const { recordNutritionUsageUseCase, nutritionUsagePort } = createUseCase();

    // act
    await recordNutritionUsageUseCase.execute({
      ...VERSION,
      foodIds: [OATS_ID, OATS_ID],
      recipeIds: [PORRIDGE_ID, PORRIDGE_ID],
    });

    // assert
    expect(
      nutritionUsagePort.replaceVersionUsage,
    ).toHaveBeenCalledExactlyOnceWith({
      programId: PROGRAM_ID,
      versionNumber: 2,
      foodIds: [OATS_ID],
      recipeIds: [PORRIDGE_ID],
    });
  });

  it("records that a version placing nothing places nothing", async () => {
    // arrange
    const { recordNutritionUsageUseCase, nutritionUsagePort } = createUseCase();

    // act
    const result = await recordNutritionUsageUseCase.execute({
      ...VERSION,
      foodIds: [],
      recipeIds: [],
    });

    // assert
    expect(result).toEqual({ status: "recorded" });
    expect(
      nutritionUsagePort.replaceVersionUsage,
    ).toHaveBeenCalledExactlyOnceWith({
      programId: PROGRAM_ID,
      versionNumber: 2,
      foodIds: [],
      recipeIds: [],
    });
  });

  it.each([
    ["another coach's food", { foodIds: [OATS_ID, OTHER_COACHS_RICE_ID] }],
    ["an unknown food", { foodIds: [OATS_ID, UNKNOWN_ID] }],
    [
      "another coach's recipe",
      { recipeIds: [PORRIDGE_ID, OTHER_COACHS_CURRY_ID] },
    ],
    ["an unknown recipe", { recipeIds: [PORRIDGE_ID, UNKNOWN_ID] }],
  ])("refuses %s and records nothing", async (_case, placed) => {
    // arrange
    const { recordNutritionUsageUseCase, nutritionUsagePort } = createUseCase();

    // act
    const result = await recordNutritionUsageUseCase.execute({
      ...VERSION,
      foodIds: [OATS_ID],
      recipeIds: [PORRIDGE_ID],
      ...placed,
    });

    // assert
    expect(result).toEqual({ status: "unknown-item" });
    expect(nutritionUsagePort.replaceVersionUsage).not.toHaveBeenCalled();
  });
});
