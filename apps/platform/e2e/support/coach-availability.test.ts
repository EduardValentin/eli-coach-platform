import { describe, expect, it } from "vitest";

import {
  CoachAvailability as CoachWeekHours,
  SlotPolicy,
} from "~/bounded-contexts/scheduling/coach-schedule/public/coach-time";

import { dayNameOf } from "./check-in-moments";
import {
  closedCheckInDays,
  COACH_TIME_ZONE,
  coachDayAfter,
  hoursEndedBy,
} from "./coach-availability";

const EVERY_WEEKDAY = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
const ASSESSMENT_CALL_RULES_POLICY = SlotPolicy.of({
  durationMinutes: 30,
  bufferMinutes: 30,
  stepMinutes: 60,
  horizonDays: 3,
  leadMinutes: 120,
});
const CHECK_IN_RULES_POLICY = SlotPolicy.of({
  durationMinutes: 60,
  bufferMinutes: 0,
  stepMinutes: 60,
  horizonDays: 3,
  leadMinutes: 1440,
});
const SECOND_MS = 1000;
const FIVE_MINUTES_MS = 300_000;
const DATES = [
  "2026-12-31",
  "2027-02-28",
  "2026-10-24",
  "2026-10-25",
  "2027-03-27",
  "2027-03-28",
];
const CLOCK_TIMES_UTC = ["21:30", "22:15", "00:30", "01:30"];

const NAMED_HOURS = [
  ["14:25 on 2026-12-07", "2026-12-07T12:25:00Z", 14],
  ["00:10", "2026-12-06T22:10:00Z", 1],
  ["00:59:59", "2026-12-06T22:59:59Z", 1],
  ["01:00", "2026-12-06T23:00:00Z", 1],
  ["23:59", "2026-12-07T21:59:00Z", 23],
  ["the second 03:30 on 2026-10-25", "2026-10-25T01:30:00Z", 3],
  ["04:30 on 2027-03-28", "2027-03-28T01:30:00Z", 4],
] as const;

function instantsToProve(): Date[] {
  const everyHourOfADay = Array.from({ length: 24 }, (_, hour) => {
    const label = String(hour).padStart(2, "0");

    return [
      new Date(`2026-12-07T${label}:00:00Z`),
      new Date(`2026-12-07T${label}:59:59Z`),
    ];
  }).flat();
  const aroundBoundaries = DATES.flatMap((date) =>
    CLOCK_TIMES_UTC.map((time) => new Date(`${date}T${time}:00Z`)),
  );

  return [...everyHourOfADay, ...aroundBoundaries];
}

function dayNamesOf(starts: Date[]): string[] {
  return starts.map((start) => dayNameOf(start, COACH_TIME_ZONE));
}

function startsOffered(options: {
  hours: { startHour: number; endHour: number };
  now: Date;
  policy: SlotPolicy;
}): Date[] {
  const result = CoachWeekHours.from({
    weekdays: EVERY_WEEKDAY,
    timeZone: COACH_TIME_ZONE,
    ...options.hours,
  });

  if (result.status !== "configured") {
    throw new Error(`The hours were refused: ${result.problems.join(", ")}`);
  }

  return result.availability.openSlotStarts({
    now: options.now,
    policy: options.policy,
    busy: [],
  });
}

describe("hoursEndedBy", () => {
  it.each(NAMED_HOURS)("ends the hours at %s", (_name, instant, endHour) => {
    // arrange
    const sample = new Date(instant);

    // act
    const hours = hoursEndedBy(sample);

    // assert
    expect(hours).toEqual({ startHour: 0, endHour });
  });

  it("gives whole hours the coach schedule accepts at every sample", () => {
    // arrange
    const samples = instantsToProve();

    // act
    const allHours = samples.map(hoursEndedBy);

    // assert
    for (const { startHour, endHour } of allHours) {
      expect(Number.isInteger(startHour)).toBe(true);
      expect(Number.isInteger(endHour)).toBe(true);
      expect(startHour).toBeGreaterThanOrEqual(0);
      expect(startHour).toBeLessThan(endHour);
      expect(endHour).toBeLessThanOrEqual(24);
    }
  });
});

describe("the hours a journey closes today with", () => {
  const samples = instantsToProve();
  const nowsAfter = (sample: Date) =>
    [SECOND_MS, FIVE_MINUTES_MS].map(
      (delay) => new Date(sample.getTime() + delay),
    );

  it("offer an assessment call on no start of today and first on the next day", () => {
    for (const sample of samples) {
      for (const now of nowsAfter(sample)) {
        // arrange
        const hours = hoursEndedBy(sample);

        // act
        const starts = startsOffered({
          hours,
          now,
          policy: ASSESSMENT_CALL_RULES_POLICY,
        });

        // assert
        expect(dayNamesOf(starts)).not.toContain(
          dayNameOf(sample, COACH_TIME_ZONE),
        );
        expect(dayNamesOf(starts)[0]).toBe(
          dayNameOf(coachDayAfter(sample, 1), COACH_TIME_ZONE),
        );
      }
    }
  });

  it("offer a check-in on no day of closedCheckInDays and on the day after the next", () => {
    for (const sample of samples) {
      for (const now of nowsAfter(sample)) {
        // arrange
        const hours = hoursEndedBy(sample);
        const closedDays = closedCheckInDays(sample);

        // act
        const offeredDays = dayNamesOf(
          startsOffered({ hours, now, policy: CHECK_IN_RULES_POLICY }),
        );

        // assert
        for (const day of closedDays) {
          expect(offeredDays).not.toContain(dayNameOf(day, COACH_TIME_ZONE));
        }
        expect(offeredDays).toContain(
          dayNameOf(coachDayAfter(sample, 2), COACH_TIME_ZONE),
        );
        if (closedDays.length === 2) {
          expect(offeredDays[0]).toBe(
            dayNameOf(coachDayAfter(sample, 2), COACH_TIME_ZONE),
          );
        }
      }
    }
  });

  it("would be contradicted by ordinary hours at midday", () => {
    // arrange
    const midday = new Date("2026-12-07T10:10:00Z");
    const hours = { startHour: 8, endHour: 20 };

    // act
    const assessmentDays = dayNamesOf(
      startsOffered({
        hours,
        now: midday,
        policy: ASSESSMENT_CALL_RULES_POLICY,
      }),
    );
    const checkInDays = dayNamesOf(
      startsOffered({ hours, now: midday, policy: CHECK_IN_RULES_POLICY }),
    );

    // assert
    expect(assessmentDays).toContain(dayNameOf(midday, COACH_TIME_ZONE));
    expect(checkInDays).toContain(
      dayNameOf(coachDayAfter(midday, 1), COACH_TIME_ZONE),
    );
  });
});

describe("closedCheckInDays", () => {
  it("has one day in the hour the clocks go back that makes a day 25 hours long", () => {
    // arrange
    const started = new Date("2026-10-24T21:30:00Z");

    // act
    const days = closedCheckInDays(started);

    // assert
    expect(days).toEqual([started]);
  });

  it.each([
    [
      "01:30 on the day the clocks go back",
      "2026-10-24T22:30:00Z",
      "Monday, 26 October 2026",
    ],
    [
      "the evening before the clocks go forward",
      "2027-03-27T21:30:00Z",
      "Sunday, 28 March 2027",
    ],
    ["midday", "2026-12-07T10:10:00Z", "Tuesday, 8 December 2026"],
  ])("has today and the next calendar day at %s", (_name, instant, next) => {
    // arrange
    const started = new Date(instant);

    // act
    const days = closedCheckInDays(started);

    // assert
    expect(days).toHaveLength(2);
    expect(days[0]).toEqual(started);
    expect(dayNameOf(days[1], COACH_TIME_ZONE)).toBe(next);
  });
});

describe("coachDayAfter", () => {
  it.each([
    ["2027-03-27T21:30:00Z", 1, "Sunday, 28 March 2027"],
    ["2027-03-27T21:30:00Z", 2, "Monday, 29 March 2027"],
    ["2026-12-31T21:30:00Z", 1, "Friday, 1 January 2027"],
    ["2026-10-24T20:30:00Z", 1, "Sunday, 25 October 2026"],
  ])("from %s, %i days later is %s", (instant, days, expected) => {
    // arrange
    const started = new Date(instant);

    // act
    const later = coachDayAfter(started, days);

    // assert
    expect(dayNameOf(later, COACH_TIME_ZONE)).toBe(expected);
  });
});
