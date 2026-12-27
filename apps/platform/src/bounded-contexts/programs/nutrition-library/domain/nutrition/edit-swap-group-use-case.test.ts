import { describe, expect, it, vi } from "vitest";

import { EditSwapGroupUseCase } from "./edit-swap-group-use-case";
import { Food } from "./food";
import type { NutritionLibraryIncidentsPort } from "./nutrition-library-incidents-port";
import { SwapGroup } from "./swap-group";
import type { SwapGroupReplacement } from "./swap-group-library-port";

const CREATED_AT = new Date("2026-12-26T09:00:00.000Z");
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
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
});

const FRUIT = SwapGroup.reconstitute({
  id: "group-1",
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Fruit",
  foodIds: [],
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
});

const GRAINS = SwapGroup.reconstitute({
  ...FRUIT.toSnapshot(),
  id: "group-2",
  name: "Grains",
});

const OTHER_COACHS_NUTS = SwapGroup.reconstitute({
  ...FRUIT.toSnapshot(),
  id: "group-3",
  ownerAccountId: OTHER_COACH_ACCOUNT_ID,
  name: "Nuts",
});

const FRESH_FRUIT = { name: " Fresh fruit ", foodIds: ["food-apple"] };

function createUseCase() {
  const swapGroups = {
    list: vi.fn(async (ownerAccountId: string) =>
      [FRUIT, GRAINS, OTHER_COACHS_NUTS].filter(
        (group) => group.toSnapshot().ownerAccountId === ownerAccountId,
      ),
    ),
    replace: vi.fn(async (): Promise<SwapGroupReplacement> => "replaced"),
  };
  const foods = { list: vi.fn(async () => [APPLE]) };
  const incidents = {
    swapGroupSaved: vi.fn(),
    swapGroupEditFailed: vi.fn(),
  } satisfies Pick<
    NutritionLibraryIncidentsPort,
    "swapGroupSaved" | "swapGroupEditFailed"
  >;
  const editSwapGroupUseCase = new EditSwapGroupUseCase({
    swapGroupLibraryPort: swapGroups,
    foodLibraryPort: foods,
    clockPort: { now: () => NOW },
    nutritionLibraryIncidentsPort: incidents,
  });

  return { editSwapGroupUseCase, swapGroups, foods, incidents };
}

describe("EditSwapGroupUseCase", () => {
  it("replaces her group's name and foods, updated now, and reports it saved", async () => {
    // arrange
    const { editSwapGroupUseCase, swapGroups, foods, incidents } =
      createUseCase();

    // act
    const result = await editSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      swapGroupId: "group-1",
      draft: FRESH_FRUIT,
    });

    // assert
    const edited = SwapGroup.reconstitute({
      ...FRUIT.toSnapshot(),
      name: "Fresh fruit",
      foodIds: ["food-apple"],
      updatedAt: NOW,
    });
    expect(result).toEqual({ status: "edited", swapGroup: edited });
    expect(foods.list).toHaveBeenCalledWith(COACH_ACCOUNT_ID);
    expect(swapGroups.replace).toHaveBeenCalledExactlyOnceWith(edited);
    expect(incidents.swapGroupSaved).toHaveBeenCalledExactlyOnceWith({
      swapGroupId: "group-1",
    });
  });

  it("renames a group only in letter case", async () => {
    // arrange
    const { editSwapGroupUseCase } = createUseCase();

    // act
    const result = await editSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      swapGroupId: "group-1",
      draft: { ...FRESH_FRUIT, name: "FRUIT" },
    });

    // assert
    expect(result.status).toBe("edited");
  });

  it.each([
    [
      "a name another of her groups has",
      { ...FRESH_FRUIT, name: "grains" },
      { name: "taken" },
    ],
    [
      "a food that is not an active food of hers",
      { ...FRESH_FRUIT, foodIds: ["food-gone"] },
      { foodIds: "unknown" },
    ],
  ])(
    "refuses %s, writing and reporting nothing",
    async (_case, draft, problems) => {
      // arrange
      const { editSwapGroupUseCase, swapGroups, incidents } = createUseCase();

      // act
      const result = await editSwapGroupUseCase.execute({
        ownerAccountId: COACH_ACCOUNT_ID,
        swapGroupId: "group-1",
        draft,
      });

      // assert
      expect(result).toEqual({ status: "invalid", problems });
      expect(swapGroups.replace).not.toHaveBeenCalled();
      expect(incidents.swapGroupSaved).not.toHaveBeenCalled();
      expect(incidents.swapGroupEditFailed).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["an unknown group", "group-9"],
    ["another coach's group", "group-3"],
  ])("finds nothing to edit for %s", async (_case, swapGroupId) => {
    // arrange
    const { editSwapGroupUseCase, swapGroups, incidents } = createUseCase();

    // act
    const result = await editSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      swapGroupId,
      draft: FRESH_FRUIT,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(swapGroups.replace).not.toHaveBeenCalled();
    expect(incidents.swapGroupSaved).not.toHaveBeenCalled();
  });

  it.each([
    ["name-taken", { status: "invalid", problems: { name: "taken" } }],
    ["missing", { status: "not-found" }],
  ] as const)(
    "answers a library that finds the group %s meanwhile, reporting nothing",
    async (replacement, expected) => {
      // arrange
      const { editSwapGroupUseCase, swapGroups, incidents } = createUseCase();
      swapGroups.replace.mockResolvedValueOnce(replacement);

      // act
      const result = await editSwapGroupUseCase.execute({
        ownerAccountId: COACH_ACCOUNT_ID,
        swapGroupId: "group-1",
        draft: FRESH_FRUIT,
      });

      // assert
      expect(result).toEqual(expected);
      expect(incidents.swapGroupSaved).not.toHaveBeenCalled();
    },
  );

  it("reports a failed write with the group's id and answers that the edit failed", async () => {
    // arrange
    const failure = new Error("connection terminated");
    const { editSwapGroupUseCase, swapGroups, incidents } = createUseCase();
    swapGroups.replace.mockRejectedValueOnce(failure);

    // act
    const result = await editSwapGroupUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      swapGroupId: "group-1",
      draft: FRESH_FRUIT,
    });

    // assert
    expect(result).toEqual({ status: "failed" });
    expect(incidents.swapGroupEditFailed).toHaveBeenCalledExactlyOnceWith({
      swapGroupId: "group-1",
      error: failure,
    });
    expect(incidents.swapGroupSaved).not.toHaveBeenCalled();
  });
});
