import { describe, expect, it, vi } from "vitest";

import { CreateSwapGroupUseCase } from "./create-swap-group-use-case";
import { Food } from "./food";
import type { NutritionLibraryIncidentsPort } from "./nutrition-library-incidents-port";
import { SwapGroup } from "./swap-group";
import type { SwapGroupAddition } from "./swap-group-library-port";

const STORED_AT = new Date("2026-12-26T09:00:00.000Z");
const NOW = new Date("2026-12-27T09:00:00.000Z");
const COACH_ACCOUNT_ID = "coach-account-1";
const OTHER_COACH_ACCOUNT_ID = "coach-account-2";

const APPLE = Food.reconstitute({
  id: "food-apple",
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Apple",
  category: "carb",
  icon: "apple",
  kcal: 52,
  protein: 0.3,
  carb: 14,
  fat: 0.2,
  defaultPortionGrams: 150,
  allergens: null,
  tagIds: [],
  archivedAt: null,
  createdAt: STORED_AT,
  updatedAt: STORED_AT,
});

const OTHER_COACHS_PEAR = Food.reconstitute({
  ...APPLE.toSnapshot(),
  id: "food-pear",
  ownerAccountId: OTHER_COACH_ACCOUNT_ID,
  name: "Pear",
});

const GRAINS = SwapGroup.reconstitute({
  id: "group-1",
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Grains",
  foodIds: [],
  createdAt: STORED_AT,
  updatedAt: STORED_AT,
});

const FRUIT = { name: " Fruit ", foodIds: ["food-apple"] };

function createUseCase() {
  const swapGroups = {
    list: vi.fn(async () => [GRAINS]),
    add: vi.fn(async (): Promise<SwapGroupAddition> => "added"),
  };
  const foods = {
    list: vi.fn(async (ownerAccountId: string) =>
      [APPLE, OTHER_COACHS_PEAR].filter(
        (food) => food.toSnapshot().ownerAccountId === ownerAccountId,
      ),
    ),
  };
  const incidents = {
    swapGroupSaved: vi.fn(),
    swapGroupCreationFailed: vi.fn(),
  } satisfies Pick<
    NutritionLibraryIncidentsPort,
    "swapGroupSaved" | "swapGroupCreationFailed"
  >;
  const createSwapGroupUseCase = new CreateSwapGroupUseCase({
    swapGroupLibraryPort: swapGroups,
    foodLibraryPort: foods,
    swapGroupIdsPort: { generate: () => "group-2" },
    clockPort: { now: () => NOW },
    nutritionLibraryIncidentsPort: incidents,
  });

  return { createSwapGroupUseCase, swapGroups, foods, incidents };
}

describe("CreateSwapGroupUseCase", () => {
  it("adds the group to her library, created now, and reports it saved", async () => {
    // arrange
    const { createSwapGroupUseCase, swapGroups, incidents } = createUseCase();

    // act
    const result = await createSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      draft: FRUIT,
    });

    // assert
    const created = SwapGroup.reconstitute({
      id: "group-2",
      ownerAccountId: COACH_ACCOUNT_ID,
      name: "Fruit",
      foodIds: ["food-apple"],
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(result).toEqual({ status: "created", swapGroup: created });
    expect(swapGroups.list).toHaveBeenCalledWith(COACH_ACCOUNT_ID);
    expect(swapGroups.add).toHaveBeenCalledExactlyOnceWith(created);
    expect(incidents.swapGroupSaved).toHaveBeenCalledExactlyOnceWith({
      swapGroupId: "group-2",
    });
  });

  it.each([
    [
      "a name another of her groups has",
      { ...FRUIT, name: "grains" },
      { name: "taken" },
    ],
    [
      "another coach's food",
      { ...FRUIT, foodIds: ["food-pear"] },
      { foodIds: "unknown" },
    ],
  ])(
    "refuses %s, writing and reporting nothing",
    async (_case, draft, problems) => {
      // arrange
      const { createSwapGroupUseCase, swapGroups, incidents } = createUseCase();

      // act
      const result = await createSwapGroupUseCase.execute({
        ownerAccountId: COACH_ACCOUNT_ID,
        draft,
      });

      // assert
      expect(result).toEqual({ status: "invalid", problems });
      expect(swapGroups.add).not.toHaveBeenCalled();
      expect(incidents.swapGroupSaved).not.toHaveBeenCalled();
      expect(incidents.swapGroupCreationFailed).not.toHaveBeenCalled();
    },
  );

  it("refuses the name when the library finds it taken meanwhile, reporting nothing", async () => {
    // arrange
    const { createSwapGroupUseCase, swapGroups, incidents } = createUseCase();
    swapGroups.add.mockResolvedValueOnce("name-taken");

    // act
    const result = await createSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      draft: FRUIT,
    });

    // assert
    expect(result).toEqual({ status: "invalid", problems: { name: "taken" } });
    expect(incidents.swapGroupSaved).not.toHaveBeenCalled();
  });

  it("reports a failed write and answers that the creation failed", async () => {
    // arrange
    const failure = new Error("connection terminated");
    const { createSwapGroupUseCase, swapGroups, incidents } = createUseCase();
    swapGroups.add.mockRejectedValueOnce(failure);

    // act
    const result = await createSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      draft: FRUIT,
    });

    // assert
    expect(result).toEqual({ status: "failed" });
    expect(incidents.swapGroupCreationFailed).toHaveBeenCalledExactlyOnceWith({
      error: failure,
    });
    expect(incidents.swapGroupSaved).not.toHaveBeenCalled();
  });

  it("reports a failed read of her foods and answers that the creation failed", async () => {
    // arrange
    const failure = new Error("connection terminated");
    const { createSwapGroupUseCase, foods, incidents } = createUseCase();
    foods.list.mockRejectedValueOnce(failure);

    // act
    const result = await createSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      draft: FRUIT,
    });

    // assert
    expect(result).toEqual({ status: "failed" });
    expect(incidents.swapGroupCreationFailed).toHaveBeenCalledExactlyOnceWith({
      error: failure,
    });
  });
});
