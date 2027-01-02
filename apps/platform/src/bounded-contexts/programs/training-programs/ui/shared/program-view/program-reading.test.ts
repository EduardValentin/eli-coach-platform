import { describe, expect, it } from "vitest";

import { CalendarDay } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { VersionNutritionView } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { examplePublishedPage } from "~test-support/published-program-page";
import { notesOnlyNutrition } from "~test-support/version-nutrition";

import { hasNutrition, nutritionOn, programReadingOf } from "./program-reading";

const FIRST_NUTRITION = notesOnlyNutrition("Eat protein at every meal.");
const SECOND_NUTRITION = notesOnlyNutrition("Eat more vegetables.");
const SWAP = {
  day: "2027-03-10",
  placedRecipeId: "pilaf",
  alternativeId: "curry",
};

function readingWith(
  nutrition: VersionNutritionView[],
  timeZone = "Pacific/Auckland",
) {
  const page = examplePublishedPage();

  return programReadingOf(
    {
      plan: { ...page.plan, versionNumber: 2 },
      reading: page.reading,
      versions: [
        { number: 1, publishedAt: "2027-03-01T12:00:00Z" },
        { number: 2, publishedAt: "2027-03-09T20:00:00Z" },
        { number: 3, publishedAt: null },
      ],
      nutrition,
    },
    timeZone,
  );
}

describe("the versions of a program reading", () => {
  it.each([
    ["Pacific/Auckland", "2027-03-02", "2027-03-10"],
    ["Europe/Bucharest", "2027-03-01", "2027-03-09"],
  ])(
    "were published on the reader's own calendar day in %s, without the draft",
    (timeZone, first, second) => {
      // act
      const reading = readingWith([], timeZone);

      // assert
      expect(
        reading.versionPublishDays.map(({ number, publishDay }) => [
          number,
          publishDay.toIso(),
        ]),
      ).toEqual([
        [1, first],
        [2, second],
      ]);
    },
  );
});

describe("the nutrition on a day", () => {
  it("is the nutrition of the version in force that day, with its number and swaps", () => {
    // arrange
    const reading = readingWith([
      { versionNumber: 1, nutrition: FIRST_NUTRITION, swaps: [] },
      { versionNumber: 2, nutrition: SECOND_NUTRITION, swaps: [SWAP] },
    ]);

    // act
    const dayBefore = nutritionOn(reading, CalendarDay.of(2027, 3, 9));
    const publishDay = nutritionOn(reading, CalendarDay.of(2027, 3, 10));

    // assert
    expect(dayBefore).toEqual({
      versionNumber: 1,
      nutrition: FIRST_NUTRITION,
      swaps: [],
    });
    expect(publishDay).toEqual({
      versionNumber: 2,
      nutrition: SECOND_NUTRITION,
      swaps: [SWAP],
    });
  });

  it("is nothing when the version in force that day has none", () => {
    // arrange
    const reading = readingWith([
      { versionNumber: 2, nutrition: SECOND_NUTRITION, swaps: [] },
    ]);

    // act
    const dayBefore = nutritionOn(reading, CalendarDay.of(2027, 3, 9));

    // assert
    expect(dayBefore).toBeNull();
  });
});

describe("a program reading has nutrition", () => {
  it.each([
    ["when the version it shows has nutrition", 2, true],
    ["not when only an older version has nutrition", 1, false],
  ])("%s", (_case, versionNumber, expected) => {
    // arrange
    const reading = readingWith([
      { versionNumber, nutrition: FIRST_NUTRITION, swaps: [] },
    ]);

    // act
    const answer = hasNutrition(reading);

    // assert
    expect(answer).toBe(expected);
  });
});
