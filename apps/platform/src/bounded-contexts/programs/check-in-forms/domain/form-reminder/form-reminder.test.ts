import { describe, expect, it } from "vitest";

import { CalendarDay } from "../check-in-form";

import { isReminderDayReached } from "./form-reminder";

const DECEMBER_18 = CalendarDay.of(2026, 12, 18);

describe("isReminderDayReached", () => {
  it.each([
    {
      when: "the day after she was told",
      noticedOn: DECEMBER_18,
      today: CalendarDay.of(2026, 12, 19),
      reached: false,
    },
    {
      when: "two days after she was told",
      noticedOn: DECEMBER_18,
      today: CalendarDay.of(2026, 12, 20),
      reached: true,
    },
    {
      when: "a week after she was told",
      noticedOn: DECEMBER_18,
      today: CalendarDay.of(2026, 12, 25),
      reached: true,
    },
    {
      when: "two days after she was told, across the year end",
      noticedOn: CalendarDay.of(2026, 12, 31),
      today: CalendarDay.of(2027, 1, 2),
      reached: true,
    },
  ])("answers $reached $when", ({ noticedOn, today, reached }) => {
    // act
    const answer = isReminderDayReached({ noticedOn, today });

    // assert
    expect(answer).toBe(reached);
  });
});
