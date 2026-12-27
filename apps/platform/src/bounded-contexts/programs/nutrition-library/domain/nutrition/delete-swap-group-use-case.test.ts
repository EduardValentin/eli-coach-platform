import { describe, expect, it, vi } from "vitest";

import { DeleteSwapGroupUseCase } from "./delete-swap-group-use-case";
import type { NutritionLibraryIncidentsPort } from "./nutrition-library-incidents-port";
import type { SwapGroupRemoval } from "./swap-group-library-port";

const FRUIT_REFERENCE = {
  ownerAccountId: "coach-account-1",
  swapGroupId: "group-1",
};

function createUseCase() {
  const swapGroups = {
    remove: vi.fn(async (): Promise<SwapGroupRemoval> => "removed"),
  };
  const incidents = {
    swapGroupDeleted: vi.fn(),
    swapGroupDeletionFailed: vi.fn(),
  } satisfies Pick<
    NutritionLibraryIncidentsPort,
    "swapGroupDeleted" | "swapGroupDeletionFailed"
  >;
  const deleteSwapGroupUseCase = new DeleteSwapGroupUseCase({
    swapGroupLibraryPort: swapGroups,
    nutritionLibraryIncidentsPort: incidents,
  });

  return { deleteSwapGroupUseCase, swapGroups, incidents };
}

describe("DeleteSwapGroupUseCase", () => {
  it("removes her group and reports it deleted", async () => {
    // arrange
    const { deleteSwapGroupUseCase, swapGroups, incidents } = createUseCase();

    // act
    const result = await deleteSwapGroupUseCase.execute(FRUIT_REFERENCE);

    // assert
    expect(result).toEqual({ status: "deleted" });
    expect(swapGroups.remove).toHaveBeenCalledExactlyOnceWith(FRUIT_REFERENCE);
    expect(incidents.swapGroupDeleted).toHaveBeenCalledExactlyOnceWith({
      swapGroupId: "group-1",
    });
  });

  it("finds nothing to delete when the library misses the group, reporting nothing", async () => {
    // arrange
    const { deleteSwapGroupUseCase, swapGroups, incidents } = createUseCase();
    swapGroups.remove.mockResolvedValueOnce("missing");

    // act
    const result = await deleteSwapGroupUseCase.execute(FRUIT_REFERENCE);

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(incidents.swapGroupDeleted).not.toHaveBeenCalled();
    expect(incidents.swapGroupDeletionFailed).not.toHaveBeenCalled();
  });

  it("reports a failed removal with the group's id and answers that the deletion failed", async () => {
    // arrange
    const failure = new Error("connection terminated");
    const { deleteSwapGroupUseCase, swapGroups, incidents } = createUseCase();
    swapGroups.remove.mockRejectedValueOnce(failure);

    // act
    const result = await deleteSwapGroupUseCase.execute(FRUIT_REFERENCE);

    // assert
    expect(result).toEqual({ status: "failed" });
    expect(incidents.swapGroupDeletionFailed).toHaveBeenCalledExactlyOnceWith({
      swapGroupId: "group-1",
      error: failure,
    });
    expect(incidents.swapGroupDeleted).not.toHaveBeenCalled();
  });
});
