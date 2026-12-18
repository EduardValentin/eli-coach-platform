import { describe, expect, it } from "vitest";

import { documentWordingOf } from "./document-wording";

describe("the English wording sheet", () => {
  it("names a version, a standard title and the cover's lines as the document prints them today", () => {
    // arrange
    const language = "en";

    // act
    const wording = documentWordingOf(language);

    // assert
    expect(wording.language).toBe("en");
    expect(wording.title.standard).toBe("Your training program");
    expect(wording.title.standardFor("Ana")).toBe("Ana's training program");
    expect(wording.title.version(2)).toBe("Version 2");
    expect(wording.cover.documentLabel("Ana Pop")).toBe("Ana Pop program");
    expect(wording.cover.fromCoach("Eli")).toBe("From Coach Eli");
    expect(wording.cover.published("4 December 2026")).toBe(
      "published 4 December 2026",
    );
    expect(wording.cover.noteFrom("Eli")).toBe("A note from Eli");
  });

  it("holds today's month and weekday names, long and short", () => {
    // arrange
    const language = "en";

    // act
    const { dates } = documentWordingOf(language);

    // assert
    expect(dates.months).toHaveLength(12);
    expect(dates.months[11]).toBe("December");
    expect(dates.shortMonths[11]).toBe("Dec");
    expect(dates.weekdays.mon).toBe("Monday");
    expect(dates.weekdayAbbreviations.sat).toBe("Sat");
    expect(dates.spokenRange("4 Dec", "31 Dec")).toBe("4 Dec to 31 Dec");
  });

  it("groups thousands with a comma and leaves a weight as it is written", () => {
    // arrange
    const language = "en";

    // act
    const { numbers } = documentWordingOf(language);

    // assert
    expect(numbers.whole(8000)).toBe("8,000");
    expect(numbers.whole(950)).toBe("950");
    expect(numbers.decimal(42.5)).toBe("42.5");
    expect(numbers.decimal(40)).toBe("40");
  });
});
