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

  it("words a week of its block, and a one-week block without a week number", () => {
    // arrange
    const { blocks } = documentWordingOf("en");
    const foundation = {
      blockType: "foundation",
      blockWeeks: 4,
      weekOfBlock: 1,
    } as const;
    const deload = {
      blockType: "deload",
      blockWeeks: 1,
      weekOfBlock: 1,
    } as const;

    // act
    const texts = [
      blocks.weekOfBlockLong(foundation),
      blocks.weekOfBlockHeading(foundation),
      blocks.weekOfBlockLong(deload),
      blocks.weekOfBlockHeading(deload),
    ];

    // assert
    expect(texts).toEqual([
      "Foundation block, week 1 of 4",
      "Foundation · week 1 of 4",
      "Deload block",
      "Deload week",
    ]);
  });

  it("names the weeks a block's part does not print", () => {
    // arrange
    const { weeks } = documentWordingOf("en");

    // act
    const texts = [
      weeks.repeatPages([2, 3, 4]),
      weeks.repeatPages([2]),
      weeks.repeatSessions([3]),
      weeks.repeatSessions([3, 5]),
    ];

    // assert
    expect(texts).toEqual([
      "Weeks 2–4 print the same pages with their own dates.",
      "Week 2 prints the same pages with its own dates.",
      "Week 3 prints the same sessions with its own dates and targets.",
      "Weeks 3, 5 print the same sessions with their own dates and targets.",
    ]);
  });

  it("says about how long a session takes", () => {
    // arrange
    const minutes = 45;

    // act
    const text = documentWordingOf("en").weeks.aboutMinutes(minutes);

    // assert
    expect(text).toBe("about 45 min");
  });

  it("tells her which log pages to send with her form", () => {
    // arrange
    const { checkIn } = documentWordingOf("en");

    // act
    const texts = [
      checkIn.sendFormWithLog([2]),
      checkIn.sendFormWithLog([1, 2]),
    ];

    // assert
    expect(texts).toEqual([
      "Send your form with photos of your log pages from week 2.",
      "Send your form with photos of your log pages from weeks 1 and 2.",
    ]);
  });

  it("counts reps and weeks", () => {
    // arrange
    const { counted } = documentWordingOf("en");

    // act
    const texts = [
      counted.reps(1),
      counted.reps(8),
      counted.weeks(1),
      counted.weeks(6),
    ];

    // assert
    expect(texts).toEqual(["1 rep", "8 reps", "1 week", "6 weeks"]);
  });

  it("names a session's table and points to the day with the same sets in one sentence", () => {
    // arrange
    const { strengthDay } = documentWordingOf("en");
    const day = "Monday 21 December";

    // act
    const label = strengthDay.tableLabel("Lower A");
    const { before, linked, after } = strengthDay.sameSetsAs(day);

    // assert
    expect(label).toBe("Lower A: sets and your log");
    expect(linked).toBe(day);
    expect(`${before}${linked}${after}`).toBe(
      "Same sets as Monday 21 December.",
    );
  });

  it("words a superset's alternation and its rest as one sentence", () => {
    // arrange
    const { superset } = documentWordingOf("en");

    // act
    const { before, rest, after } = superset.line(["C1", "C2"], "1:15");

    // assert
    expect(rest).toBe("Rest 1:15");
    expect(`${before}${rest}${after}`).toBe(
      "Alternate C1 and C2. Rest 1:15 after C2.",
    );
  });

  it("names a set by its number and a warm-up set by its own", () => {
    // arrange
    const { sets } = documentWordingOf("en");

    // act
    const texts = [
      sets.setNumber(2),
      sets.warmUpSetNumber(1),
      sets.warmUpMark,
      sets.warmUp,
      sets.lighter,
      sets.noRir,
    ];

    // assert
    expect(texts).toEqual([
      "Set 2",
      "Warm-up set 1",
      "W",
      "warm-up",
      "lighter",
      "none",
    ]);
  });

  it("words an interval block's rounds, length and intensity as one line", () => {
    // arrange
    const { cardio } = documentWordingOf("en");

    // act
    const one = cardio.roundsLine(1, "6 min");
    const several = cardio.roundsLine(4, "24 min");

    // assert
    expect(`${one.rounds}${one.total}${one.intensity}Hard`).toBe(
      "1 round · 6 min, intensity Hard",
    );
    expect(several.rounds).toBe("4 rounds");
    expect(`${several.rounds}${several.total}${several.intensity}Easy`).toBe(
      "4 rounds · 24 min, intensity Easy",
    );
  });

  it("names a cardio segment, its steps and each intensity by its talk test", () => {
    // arrange
    const { cardio } = documentWordingOf("en");

    // act
    const caption = cardio.segmentCaption(1, cardio.kinds.rounds);

    // assert
    expect(caption).toBe("Segment 1, Intervals");
    expect(cardio.kinds.steady).toBe("Steady");
    expect([cardio.then, cardio.easy]).toEqual(["then", "easy"]);
    expect(cardio.restBetweenRounds).toBe("Rest between rounds");
    expect(cardio.noExercises).toBe("No exercises yet");
    expect(cardio.heads).toEqual({
      step: "Step",
      time: "Time",
      effort: "Effort",
    });
    expect(cardio.intensities.moderate).toEqual({
      word: "Moderate",
      talkTest: "You can talk, but not sing.",
    });
  });

  it("names the plan's weeks and the check-in weekday in the at-a-glance timeline", () => {
    // arrange
    const { glance } = documentWordingOf("en");

    // act
    const texts = [
      glance.blocksLabel,
      glance.blockWeeksLabel("Foundation"),
      glance.weekOfPlan(3, 11),
      glance.checkInFormOn("Mon 21 Dec"),
      glance.checkInKey,
      glance.checkInKeyOn("mon"),
    ];

    // assert
    expect(texts).toEqual([
      "Plan blocks",
      "Foundation weeks",
      "Week 3 of 11",
      "check-in form Mon 21 Dec",
      "Check-in form day, every two weeks",
      "Check-in form day, every two weeks, on Mondays",
    ]);
  });

  it("speaks a check-in day in a day's summary", () => {
    // arrange
    const { checkIn } = documentWordingOf("en");

    // act
    const spoken = checkIn.spokenDayLabel;

    // assert
    expect(spoken).toBe("check-in form day");
  });
});

describe("the Romanian wording sheet", () => {
  it("is its own sheet", () => {
    // arrange
    const english = documentWordingOf("en");

    // act
    const wording = documentWordingOf("ro");

    // assert
    expect(wording.language).toBe("ro");
    expect(wording.glance.heading).not.toBe(english.glance.heading);
  });

  it.each([0, 2, 19, 101, 119])("counts %i without de", (count) => {
    // arrange
    const { counted } = documentWordingOf("ro");

    // act
    const text = counted.weeks(count);

    // assert
    expect(text).toMatch(new RegExp(`^${count} (?!de )\\S`));
  });

  it.each([20, 21, 100, 120])("counts %i with de", (count) => {
    // arrange
    const { counted } = documentWordingOf("ro");

    // act
    const text = counted.weeks(count);

    // assert
    expect(text).toMatch(new RegExp(`^${count} de \\S`));
  });

  it("counts one in the singular, unlike two", () => {
    // arrange
    const { counted } = documentWordingOf("ro");

    // act
    const one = counted.reps(1);
    const two = counted.reps(2);

    // assert
    expect(one).not.toBe(two.replace("2", "1"));
  });

  it("counts the minutes a session takes like any other count", () => {
    // arrange
    const { weeks } = documentWordingOf("ro");

    // act
    const texts = [1, 2, 19, 20, 45].map(weeks.aboutMinutes);

    // assert
    expect(texts[0]).not.toBe(texts[1].replace("2", "1"));
    expect(texts[2]).not.toMatch(/ 19 de /);
    expect(texts[3]).toMatch(/ 20 de \S/);
    expect(texts[4]).toMatch(/ 45 de \S/);
  });

  it("joins three superset labels with commas and și before the last", () => {
    // arrange
    const { superset } = documentWordingOf("ro");

    // act
    const two = superset.line(["C1", "C2"], "1:15");
    const three = superset.line(["B1", "B2", "B3"], "1:30");

    // assert
    expect(two.before).toContain("C1 și C2");
    expect(three.before).toContain("B1, B2 și B3");
    expect(three.after).toContain("B3");
  });

  it("groups thousands with a point and writes a decimal comma", () => {
    // arrange
    const { numbers } = documentWordingOf("ro");

    // act
    const wholes = [8000, 12500, 950, 1250000].map(numbers.whole);
    const decimals = [42.5, 42.25, 40].map(numbers.decimal);

    // assert
    expect(wholes).toEqual(["8.000", "12.500", "950", "1.250.000"]);
    expect(decimals).toEqual(["42,5", "42,25", "40"]);
  });

  it("keeps the key terms in English", () => {
    // arrange
    const language = "ro";

    // act
    const wording = documentWordingOf(language);

    // assert
    expect(wording.blocks.names.deload).toBe("Deload");
    expect(wording.checkIn.dayLabel).toMatch(/check-in/i);
    expect(wording.glance.checkInKey).toMatch(/check-in/i);
  });

  it("names twelve months and seven weekdays in lower case", () => {
    // arrange
    const language = "ro";

    // act
    const { dates } = documentWordingOf(language);

    // assert
    expect(dates.months).toHaveLength(12);
    expect(dates.shortMonths).toHaveLength(12);
    expect(dates.months[11]).toBe("decembrie");
    expect(dates.weekdays.mon).toBe("luni");
  });
});
