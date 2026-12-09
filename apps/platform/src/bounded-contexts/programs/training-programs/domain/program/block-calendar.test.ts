import { describe, expect, it } from "vitest";

import { BlockCalendar } from "./block-calendar";
import type { Block, CardioSession, Session } from "./program-content";
import { WEEKDAYS } from "./vocabulary";

const SESSION: Session = {
  id: "s1",
  originId: "s1",
  name: "Upper A",
  rows: [],
} as unknown as Session;

const CARDIO: CardioSession = {
  id: "c1",
  originId: "c1",
  name: "Easy cardio",
  segments: [],
};

function blockWith(days: Partial<Block["calendar"]>): Block {
  const rest = { kind: "rest" } as const;

  return {
    id: "b1",
    originId: "o1",
    type: "hypertrophy",
    weeks: 4,
    calibrationWeek: false,
    targetMinutes: 60,
    calendar: Object.fromEntries(
      WEEKDAYS.map((weekday) => [weekday, days[weekday] ?? rest]),
    ),
    sessions: [SESSION],
    cardioSessions: [CARDIO],
  } as Block;
}

describe("BlockCalendar planOn", () => {
  it("answers the session a day names", () => {
    // arrange
    const block = blockWith({ mon: { kind: "session", sessionId: "s1" } });

    // act
    const plan = BlockCalendar.planOn(block, "mon");

    // assert
    expect(plan).toEqual({ kind: "session", session: SESSION });
  });

  it("answers the cardio session a day names", () => {
    // arrange
    const block = blockWith({ tue: { kind: "cardio", cardioId: "c1" } });

    // act
    const plan = BlockCalendar.planOn(block, "tue");

    // assert
    expect(plan).toEqual({ kind: "cardio", cardio: CARDIO });
  });

  it("answers nothing for a rest day", () => {
    // arrange
    const block = blockWith({});

    // act
    const plan = BlockCalendar.planOn(block, "wed");

    // assert
    expect(plan).toBeUndefined();
  });

  it.each([
    ["a session", { kind: "session", sessionId: "gone" }],
    ["a cardio session", { kind: "cardio", cardioId: "gone" }],
  ] as const)(
    "answers nothing for a day naming %s the block does not hold",
    (_case, entry) => {
      // arrange
      const block = blockWith({ thu: entry });

      // act
      const plan = BlockCalendar.planOn(block, "thu");

      // assert
      expect(plan).toBeUndefined();
    },
  );
});

describe("BlockCalendar idOf", () => {
  it("answers the id of the session or the cardio session", () => {
    // arrange
    const plans = [
      { kind: "session", session: SESSION },
      { kind: "cardio", cardio: CARDIO },
    ] as const;

    // act
    const ids = plans.map((plan) => BlockCalendar.idOf(plan));

    // assert
    expect(ids).toEqual(["s1", "c1"]);
  });
});
