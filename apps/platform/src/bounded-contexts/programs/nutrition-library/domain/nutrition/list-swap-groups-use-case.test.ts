import { describe, expect, it, vi } from "vitest";

import { ListSwapGroupsUseCase } from "./list-swap-groups-use-case";
import { SwapGroup } from "./swap-group";

const AT = new Date("2026-12-27T09:00:00.000Z");
const COACH_ACCOUNT_ID = "coach-account-1";

const FRUIT = SwapGroup.reconstitute({
  id: "group-1",
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Fruit",
  foodIds: ["food-apple"],
  createdAt: AT,
  updatedAt: AT,
});

describe("ListSwapGroupsUseCase", () => {
  it("lists her swap groups", async () => {
    // arrange
    const swapGroups = { list: vi.fn(async () => [FRUIT]) };
    const listSwapGroupsUseCase = new ListSwapGroupsUseCase({
      swapGroupLibraryPort: swapGroups,
    });

    // act
    const result = await listSwapGroupsUseCase.execute(COACH_ACCOUNT_ID);

    // assert
    expect(result).toEqual({ status: "listed", swapGroups: [FRUIT] });
    expect(swapGroups.list).toHaveBeenCalledWith(COACH_ACCOUNT_ID);
  });
});
