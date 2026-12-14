import { describe, expect, it } from "vitest";

import { restoredExercisesText, restoredWeeksText } from "./restored-weeks";

describe("restoredWeeksText", () => {
  it("names one week back to the first week of the block", () => {
    // arrange
    const planWeeks = [7];

    // act
    const text = restoredWeeksText(planWeeks, 5);

    // assert
    expect(text).toBe("Week 7 is back to week 5's sets.");
  });

  it("joins several weeks with a final and", () => {
    // arrange
    const planWeeks = [7, 9];

    // act
    const text = restoredWeeksText(planWeeks, 5);

    // assert
    expect(text).toBe("Weeks 7 and 9 are back to week 5's sets.");
  });

  it("groups a run of three or more weeks as a range", () => {
    // arrange
    const planWeeks = [6, 7, 8, 10];

    // act
    const text = restoredWeeksText(planWeeks, 5);

    // assert
    expect(text).toBe("Weeks 6–8 and 10 are back to week 5's sets.");
  });

  it("says nothing when no week went back", () => {
    // arrange
    const planWeeks: number[] = [];

    // act
    const text = restoredWeeksText(planWeeks, 5);

    // assert
    expect(text).toBe("");
  });
});

describe("restoredExercisesText", () => {
  it("says nothing when no exercise has a week back", () => {
    // arrange
    const count = 0;

    // act
    const text = restoredExercisesText(count);

    // assert
    expect(text).toBe("");
  });

  it("counts one exercise or several", () => {
    // arrange
    const counts = [1, 3];

    // act
    const texts = counts.map(restoredExercisesText);

    // assert
    expect(texts).toEqual([
      "1 exercise has weeks back to the sets it starts from",
      "3 exercises have weeks back to the sets they start from",
    ]);
  });
});
