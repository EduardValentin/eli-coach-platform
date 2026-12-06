import { describe, expect, it } from "vitest";

import {
  clockTimeOf,
  dayNameOf,
  emailMomentOf,
  hoursAndHalfBefore,
  shortDayOf,
  shortMomentOf,
  shownTimePatternOf,
  wholeHoursBefore,
  weeklyMomentOf,
  weeklyStartsBetween,
} from "./check-in-moments";

const BUCHAREST = "Europe/Bucharest";

const BOUNDARY_INSTANTS = [
  {
    name: "23:30 on a Tuesday",
    at: "2026-11-10T21:30:00Z",
    dayName: "Tuesday, 10 November 2026",
    shortDay: "Tue, Nov 10",
    clockTime: "11:30 PM",
    weekday: "Tuesday",
  },
  {
    name: "00:15 on the next day",
    at: "2026-11-10T22:15:00Z",
    dayName: "Wednesday, 11 November 2026",
    shortDay: "Wed, Nov 11",
    clockTime: "12:15 AM",
    weekday: "Wednesday",
  },
  {
    name: "06:00, before the 08:00 to 20:00 window",
    at: "2026-11-10T04:00:00Z",
    dayName: "Tuesday, 10 November 2026",
    shortDay: "Tue, Nov 10",
    clockTime: "6:00 AM",
    weekday: "Tuesday",
  },
  {
    name: "21:00, after the 08:00 to 20:00 window",
    at: "2026-11-10T19:00:00Z",
    dayName: "Tuesday, 10 November 2026",
    shortDay: "Tue, Nov 10",
    clockTime: "9:00 PM",
    weekday: "Tuesday",
  },
  {
    name: "23:30 on the last day of a month",
    at: "2026-11-30T21:30:00Z",
    dayName: "Monday, 30 November 2026",
    shortDay: "Mon, Nov 30",
    clockTime: "11:30 PM",
    weekday: "Monday",
  },
  {
    name: "00:30 on the first day after a month's end",
    at: "2026-11-30T22:30:00Z",
    dayName: "Tuesday, 1 December 2026",
    shortDay: "Tue, Dec 1",
    clockTime: "12:30 AM",
    weekday: "Tuesday",
  },
  {
    name: "23:30 the evening before the October 2026 clock change",
    at: "2026-10-24T20:30:00Z",
    dayName: "Saturday, 24 October 2026",
    shortDay: "Sat, Oct 24",
    clockTime: "11:30 PM",
    weekday: "Saturday",
  },
  {
    name: "03:30 before the October 2026 clocks go back",
    at: "2026-10-25T00:30:00Z",
    dayName: "Sunday, 25 October 2026",
    shortDay: "Sun, Oct 25",
    clockTime: "3:30 AM",
    weekday: "Sunday",
  },
  {
    name: "03:30 again after the October 2026 clocks go back",
    at: "2026-10-25T01:30:00Z",
    dayName: "Sunday, 25 October 2026",
    shortDay: "Sun, Oct 25",
    clockTime: "3:30 AM",
    weekday: "Sunday",
  },
  {
    name: "23:30 the evening before the March 2027 clock change",
    at: "2027-03-27T21:30:00Z",
    dayName: "Saturday, 27 March 2027",
    shortDay: "Sat, Mar 27",
    clockTime: "11:30 PM",
    weekday: "Saturday",
  },
  {
    name: "02:30 before the March 2027 clocks go forward",
    at: "2027-03-28T00:30:00Z",
    dayName: "Sunday, 28 March 2027",
    shortDay: "Sun, Mar 28",
    clockTime: "2:30 AM",
    weekday: "Sunday",
  },
  {
    name: "04:30 after the March 2027 clocks go forward",
    at: "2027-03-28T01:30:00Z",
    dayName: "Sunday, 28 March 2027",
    shortDay: "Sun, Mar 28",
    clockTime: "4:30 AM",
    weekday: "Sunday",
  },
];

function plainSpaces(text: string): string {
  return text.replace(/\s/g, " ");
}

describe.each(BOUNDARY_INSTANTS)("at $name", (boundary) => {
  const instant = new Date(boundary.at);

  it("names the day in the coach's time zone", () => {
    // arrange
    const expected = boundary.dayName;

    // act
    const name = dayNameOf(instant, BUCHAREST);

    // assert
    expect(name).toBe(expected);
  });

  it("shortens the day in the coach's time zone", () => {
    // arrange
    const expected = boundary.shortDay;

    // act
    const day = shortDayOf(instant, BUCHAREST);

    // assert
    expect(plainSpaces(day)).toBe(expected);
  });

  it("reads the clock time in the coach's time zone", () => {
    // arrange
    const expected = boundary.clockTime;

    // act
    const time = clockTimeOf(instant, BUCHAREST);

    // assert
    expect(plainSpaces(time)).toBe(expected);
  });

  it("joins the short day and the clock time", () => {
    // arrange
    const expected = `${boundary.shortDay} · ${boundary.clockTime}`;

    // act
    const moment = shortMomentOf(instant, BUCHAREST);

    // assert
    expect(plainSpaces(moment)).toBe(expected);
  });

  it("joins the day name and the clock time as an email does", () => {
    // arrange
    const expected = `${boundary.dayName} at ${boundary.clockTime}`;

    // act
    const moment = emailMomentOf(instant, BUCHAREST);

    // assert
    expect(plainSpaces(moment)).toBe(expected);
  });

  it("names the weekly moment", () => {
    // arrange
    const expected = `Every ${boundary.weekday} at ${boundary.clockTime}`;

    // act
    const moment = weeklyMomentOf(instant, BUCHAREST);

    // assert
    expect(plainSpaces(moment)).toBe(expected);
  });

  it("matches the time as the page spells it, with any kind of space", () => {
    // arrange
    const pageText = `Starts ${clockTimeOf(instant, BUCHAREST)} sharp`;

    // act
    const pattern = shownTimePatternOf(instant, BUCHAREST);

    // assert
    expect(pageText).toMatch(pattern);
    expect(plainSpaces(pageText)).toMatch(pattern);
  });
});

describe("weeklyStartsBetween", () => {
  it("leaves out a start that falls before the window opens", () => {
    // arrange
    const weekly = { day: "Tuesday", hour: 23, timeZone: BUCHAREST };
    const week = {
      from: new Date("2026-11-10T21:30:00Z"),
      until: new Date("2026-11-11T22:00:00Z"),
    };

    // act
    const starts = weeklyStartsBetween(weekly, week);

    // assert
    expect(starts).toEqual([]);
  });

  it("includes a start at 23:00 that falls inside the window", () => {
    // arrange
    const weekly = { day: "Tuesday", hour: 23, timeZone: BUCHAREST };
    const week = {
      from: new Date("2026-11-10T20:30:00Z"),
      until: new Date("2026-11-11T22:00:00Z"),
    };

    // act
    const starts = weeklyStartsBetween(weekly, week);

    // assert
    expect(starts).toEqual([new Date("2026-11-10T21:00:00Z")]);
  });

  it("includes a start at 00:00 that begins the next day", () => {
    // arrange
    const weekly = { day: "Wednesday", hour: 0, timeZone: BUCHAREST };
    const week = {
      from: new Date("2026-11-10T21:30:00Z"),
      until: new Date("2026-11-11T22:00:00Z"),
    };

    // act
    const starts = weeklyStartsBetween(weekly, week);

    // assert
    expect(starts).toEqual([new Date("2026-11-10T22:00:00Z")]);
  });

  it("finds starts at 06:00 and 21:00, outside the hours coaches offer", () => {
    // arrange
    const early = { day: "Tuesday", hour: 6, timeZone: BUCHAREST };
    const late = { day: "Tuesday", hour: 21, timeZone: BUCHAREST };
    const week = {
      from: new Date("2026-11-09T22:00:00Z"),
      until: new Date("2026-11-10T22:00:00Z"),
    };

    // act
    const earlyStarts = weeklyStartsBetween(early, week);
    const lateStarts = weeklyStartsBetween(late, week);

    // assert
    expect(earlyStarts).toEqual([new Date("2026-11-10T04:00:00Z")]);
    expect(lateStarts).toEqual([new Date("2026-11-10T19:00:00Z")]);
  });

  it("finds the start on the last day of a month and the first of the next", () => {
    // arrange
    const lastDay = { day: "Monday", hour: 23, timeZone: BUCHAREST };
    const firstDay = { day: "Tuesday", hour: 0, timeZone: BUCHAREST };
    const week = {
      from: new Date("2026-11-30T12:00:00Z"),
      until: new Date("2026-12-01T12:00:00Z"),
    };

    // act
    const lastDayStarts = weeklyStartsBetween(lastDay, week);
    const firstDayStarts = weeklyStartsBetween(firstDay, week);

    // assert
    expect(lastDayStarts).toEqual([new Date("2026-11-30T21:00:00Z")]);
    expect(firstDayStarts).toEqual([new Date("2026-11-30T22:00:00Z")]);
  });

  it("finds both 03:00 starts when the clocks go back on 2026-10-25", () => {
    // arrange
    const weekly = { day: "Sunday", hour: 3, timeZone: BUCHAREST };
    const week = {
      from: new Date("2026-10-24T22:00:00Z"),
      until: new Date("2026-10-25T03:00:00Z"),
    };

    // act
    const starts = weeklyStartsBetween(weekly, week);

    // assert
    expect(starts).toEqual([
      new Date("2026-10-25T00:00:00Z"),
      new Date("2026-10-25T01:00:00Z"),
    ]);
  });

  it("finds no 03:00 start when the clocks go forward on 2027-03-28", () => {
    // arrange
    const weekly = { day: "Sunday", hour: 3, timeZone: BUCHAREST };
    const week = {
      from: new Date("2027-03-27T22:00:00Z"),
      until: new Date("2027-03-28T03:00:00Z"),
    };

    // act
    const starts = weeklyStartsBetween(weekly, week);

    // assert
    expect(starts).toEqual([]);
  });

  it("finds the 04:00 start once the clocks have gone forward", () => {
    // arrange
    const weekly = { day: "Sunday", hour: 4, timeZone: BUCHAREST };
    const week = {
      from: new Date("2027-03-27T22:00:00Z"),
      until: new Date("2027-03-28T03:00:00Z"),
    };

    // act
    const starts = weeklyStartsBetween(weekly, week);

    // assert
    expect(starts).toEqual([new Date("2027-03-28T01:00:00Z")]);
  });
});

describe("wholeHoursBefore", () => {
  it.each(BOUNDARY_INSTANTS)(
    "falls on a whole hour, three hours back, at $name",
    ({ at }) => {
      // arrange
      const instant = new Date(at);

      // act
      const passed = wholeHoursBefore(instant, 3);

      // assert
      expect(passed.getTime() % 3_600_000).toBe(0);
      expect(instant.getTime() - passed.getTime()).toBeGreaterThanOrEqual(
        3 * 3_600_000,
      );
      expect(instant.getTime() - passed.getTime()).toBeLessThan(4 * 3_600_000);
    },
  );

  it("steps back over the end of the October 2026 clock change", () => {
    // arrange
    const instant = new Date("2026-10-25T01:30:00Z");

    // act
    const passed = wholeHoursBefore(instant, 3);

    // assert
    expect(passed).toEqual(new Date("2026-10-24T22:00:00Z"));
  });
});

describe("hoursAndHalfBefore", () => {
  it.each(BOUNDARY_INSTANTS)(
    "is three and a half hours back at $name, so it reads as three hours ago for half an hour either way",
    ({ at }) => {
      // arrange
      const instant = new Date(at);

      // act
      const passed = hoursAndHalfBefore(instant, 3);

      // assert
      expect(instant.getTime() - passed.getTime()).toBe(3.5 * 3_600_000);
    },
  );
});
