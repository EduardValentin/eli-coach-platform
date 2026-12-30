import { describe, expect, it } from "vitest";

import {
  OwnFormulaDraft,
  type OwnFormulaDraftInput,
} from "./own-formula-draft";

const STRENGTH_CLIENTS: OwnFormulaDraftInput = {
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6.25,
  ageMultiplier: -4,
  constant: 0,
};

function draftOf(
  input: OwnFormulaDraftInput,
  otherNames: readonly string[] = [],
) {
  return OwnFormulaDraft.from(input, { otherNames });
}

function snapshotOf(input: OwnFormulaDraftInput) {
  const result = draftOf(input);

  return result.status === "valid" ? result.draft.toSnapshot() : result;
}

describe("OwnFormulaDraft", () => {
  it("keeps its name trimmed and its four numbers as given", () => {
    // arrange
    const input = { ...STRENGTH_CLIENTS, name: "  Strength clients  " };

    // act
    const snapshot = snapshotOf(input);

    // assert
    expect(snapshot).toEqual(STRENGTH_CLIENTS);
  });

  it("keeps a negative zero as zero", () => {
    // arrange
    const input = { ...STRENGTH_CLIENTS, constant: -0 };

    // act
    const snapshot = snapshotOf(input);

    // assert
    expect(snapshot).toStrictEqual({ ...STRENGTH_CLIENTS, constant: 0 });
  });

  it.each([
    ["a name of 80 characters", { name: "n".repeat(80) }],
    ["a name of 80 characters between spaces", { name: ` ${"n".repeat(80)} ` }],
    ["a number with two decimals", { weightMultiplier: 1.15 }],
  ])("accepts %s", (_case, change) => {
    // act
    const result = draftOf({ ...STRENGTH_CLIENTS, ...change });

    // assert
    expect(result.status).toBe("valid");
  });

  it.each([
    ["an empty name", "", "missing"],
    ["a name of spaces only", "   ", "missing"],
    ["a name of 81 characters", "n".repeat(81), "too-long"],
    ["another formula's name, recased and spaced", "Strength clients", "taken"],
  ])("refuses %s", (_case, name, problem) => {
    // act
    const result = draftOf({ ...STRENGTH_CLIENTS, name }, [
      " strength CLIENTS ",
    ]);

    // assert
    expect(result).toEqual({ status: "invalid", problems: { name: problem } });
  });

  it("reports a problem for each number that has one and for no other", () => {
    // arrange
    const input = {
      ...STRENGTH_CLIENTS,
      weightMultiplier: 10_000.01,
      heightMultiplier: 6.255,
    };

    // act
    const result = draftOf(input);

    // assert
    expect(result).toStrictEqual({
      status: "invalid",
      problems: {
        weightMultiplier: "out-of-range",
        heightMultiplier: "too-precise",
      },
    });
  });

  it("reports a name problem and a number problem together", () => {
    // arrange
    const input = { ...STRENGTH_CLIENTS, name: " ", constant: -10_001 };

    // act
    const result = draftOf(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      problems: { name: "missing", constant: "out-of-range" },
    });
  });
});
