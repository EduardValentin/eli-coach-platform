import { describe, expect, it } from "vitest";

import { MethodSteps } from "./method-steps";

describe("MethodSteps.of", () => {
  it.each([
    [
      "each line as a step, in order",
      "Cook rice.\nBoil carrots.",
      ["Cook rice.", "Boil carrots."],
    ],
    [
      "steps without their typed numbers, blank lines or outer spaces",
      "1. Cook rice.\r\n\r\n2) Boil carrots.  ",
      ["Cook rice.", "Boil carrots."],
    ],
    [
      "a quantity at the start of a line as part of the step",
      "2 eggs, beaten\n1.5 cups of milk",
      ["2 eggs, beaten", "1.5 cups of milk"],
    ],
    [
      "no step from a line holding only a typed number",
      "1.\nCook rice.\n2) \nBoil carrots.",
      ["Cook rice.", "Boil carrots."],
    ],
    ["one line as one step", "Just mix everything.", ["Just mix everything."]],
    ["no step from empty instructions", "", []],
    ["no step from blank instructions", "  \n ", []],
  ])("reads %s", (_case, instructions, expected) => {
    // act
    const steps = MethodSteps.of(instructions);

    // assert
    expect(steps).toEqual(expected);
  });
});
