import { describe, expect, it } from "vitest";

import { SwapGroup } from "./swap-group";
import { SwapGroupDraft, type SwapGroupDraftInput } from "./swap-group-draft";

const ADDED_AT = new Date("2026-12-27T09:00:00.000Z");
const REVISED_AT = new Date("2026-12-28T09:00:00.000Z");
const COACH_ACCOUNT_ID = "coach-account-1";

function validDraft(input: SwapGroupDraftInput): SwapGroupDraft {
  const result = SwapGroupDraft.from(input, {
    otherNames: [],
    activeFoodIds: ["food-apple", "food-banana"],
  });

  if (result.status !== "valid") {
    throw new Error("The draft is meant to be valid.");
  }

  return result.draft;
}

describe("SwapGroup", () => {
  it("is added with its draft, owned by the coach who added it, created and updated at the same moment", () => {
    // arrange
    const draft = validDraft({ name: "Fruit", foodIds: ["food-apple"] });

    // act
    const swapGroup = SwapGroup.added({
      id: "group-1",
      ownerAccountId: COACH_ACCOUNT_ID,
      draft,
      at: ADDED_AT,
    });

    // assert
    expect(swapGroup.toSnapshot()).toEqual({
      id: "group-1",
      ownerAccountId: COACH_ACCOUNT_ID,
      name: "Fruit",
      foodIds: ["food-apple"],
      createdAt: ADDED_AT,
      updatedAt: ADDED_AT,
    });
  });

  it("is revised as a whole, keeping its id, its owner and the moment it was created", () => {
    // arrange
    const swapGroup = SwapGroup.reconstitute({
      id: "group-1",
      ownerAccountId: COACH_ACCOUNT_ID,
      name: "Fruit",
      foodIds: ["food-apple"],
      createdAt: ADDED_AT,
      updatedAt: ADDED_AT,
    });
    const draft = validDraft({ name: "Snacks", foodIds: ["food-banana"] });

    // act
    const revised = swapGroup.revised(draft, REVISED_AT);

    // assert
    expect(revised.toSnapshot()).toEqual({
      id: "group-1",
      ownerAccountId: COACH_ACCOUNT_ID,
      name: "Snacks",
      foodIds: ["food-banana"],
      createdAt: ADDED_AT,
      updatedAt: REVISED_AT,
    });
  });
});
