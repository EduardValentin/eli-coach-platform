import { describe, expect, it } from "vitest";

import { OwnFormulaRules } from "./own-formula-rules";

describe("OwnFormulaRules.numberProblemOf", () => {
  it.each([0, -4, 10_000, -10_000, 6.25, 1.15, 8.07, -0.29])(
    "accepts %d",
    (value) => {
      // act
      const problem = OwnFormulaRules.numberProblemOf(value);

      // assert
      expect(problem).toBeUndefined();
    },
  );

  it.each([10_000.01, -10_000.01, Infinity, NaN])(
    "refuses %d as out of range",
    (value) => {
      // act
      const problem = OwnFormulaRules.numberProblemOf(value);

      // assert
      expect(problem).toBe("out-of-range");
    },
  );

  it.each([6.255, 0.001])("refuses %d as too precise", (value) => {
    // act
    const problem = OwnFormulaRules.numberProblemOf(value);

    // assert
    expect(problem).toBe("too-precise");
  });
});

describe("OwnFormulaRules.nameProblemOf", () => {
  it.each<[string, string, string | undefined]>([
    ["an empty name", "", "missing"],
    ["a name of 80 characters", "n".repeat(80), undefined],
    ["a name of 81 characters", "n".repeat(81), "too-long"],
  ])("answers for %s", (_case, name, expected) => {
    // act
    const problem = OwnFormulaRules.nameProblemOf(name);

    // assert
    expect(problem).toBe(expected);
  });
});
