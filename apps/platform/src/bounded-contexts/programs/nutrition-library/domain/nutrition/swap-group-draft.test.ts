import { describe, expect, it } from "vitest";

import { SwapGroupDraft, type SwapGroupDraftInput } from "./swap-group-draft";

const ACTIVE_FOOD_IDS = ["food-apple", "food-banana"];

const FRUIT: SwapGroupDraftInput = {
  name: "Fruit",
  foodIds: ["food-apple", "food-banana"],
};

function draftOf(
  input: SwapGroupDraftInput,
  otherNames: readonly string[] = [],
) {
  return SwapGroupDraft.from(input, {
    otherNames,
    activeFoodIds: ACTIVE_FOOD_IDS,
  });
}

function snapshotOf(input: SwapGroupDraftInput) {
  const result = draftOf(input);

  return result.status === "valid" ? result.draft.toSnapshot() : result;
}

describe("SwapGroupDraft", () => {
  it("keeps its name trimmed and its foods in the order chosen", () => {
    // arrange
    const input = { ...FRUIT, name: "  Fruit  " };

    // act
    const snapshot = snapshotOf(input);

    // assert
    expect(snapshot).toEqual(FRUIT);
  });

  it("keeps each chosen food once", () => {
    // arrange
    const input = {
      ...FRUIT,
      foodIds: ["food-banana", "food-apple", "food-banana"],
    };

    // act
    const snapshot = snapshotOf(input);

    // assert
    expect(snapshot).toEqual({
      name: "Fruit",
      foodIds: ["food-banana", "food-apple"],
    });
  });

  it.each([
    ["no foods", { ...FRUIT, foodIds: [] }],
    ["one food", { ...FRUIT, foodIds: ["food-apple"] }],
    ["a name of 80 characters", { ...FRUIT, name: "n".repeat(80) }],
    [
      "a name of 80 characters between spaces",
      { ...FRUIT, name: ` ${"n".repeat(80)} ` },
    ],
  ])("accepts %s", (_case, input) => {
    // act
    const result = draftOf(input);

    // assert
    expect(result.status).toBe("valid");
  });

  it.each([
    ["an empty name", "", "missing"],
    ["a name of spaces only", "   ", "missing"],
    ["a name of 81 characters", "n".repeat(81), "too-long"],
    ["another group's name, recased and spaced", "  FRUIT ", "taken"],
  ])("refuses %s", (_case, name, problem) => {
    // act
    const result = draftOf({ ...FRUIT, name }, ["Fruit"]);

    // assert
    expect(result).toEqual({ status: "invalid", problems: { name: problem } });
  });

  it("refuses a food that is not among the active foods", () => {
    // arrange
    const input = { ...FRUIT, foodIds: ["food-apple", "food-gone"] };

    // act
    const result = draftOf(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      problems: { foodIds: "unknown" },
    });
  });

  it("reports a name problem and a food problem together", () => {
    // arrange
    const input = { name: " ", foodIds: ["food-gone"] };

    // act
    const result = draftOf(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      problems: { name: "missing", foodIds: "unknown" },
    });
  });
});
