import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";
import type {
  Block,
  CalendarEntry,
  CardioSession,
  ExerciseRow,
  Session,
} from "./program-content";
import { PublishRefusals } from "./publish-refusals";
import { WEEKDAYS, type BlockType, type Weekday } from "./vocabulary";

function row(exerciseId: string): ExerciseRow {
  return { id: `row-${exerciseId}`, exerciseId } as ExerciseRow;
}

function session(id: string, exerciseId: string): Session {
  return { id, rows: [row(exerciseId)] } as Session;
}

function cardio(id: string, exerciseIds: string[]): CardioSession {
  return {
    id,
    segments: exerciseIds.map((exerciseId, index) => ({
      id: `${id}-${index}`,
      kind: "steady",
      exerciseId,
      minutes: 20,
      intensity: "easy",
    })),
  } as CardioSession;
}

type Spec = {
  type?: BlockType;
  weeks?: number;
  sessions?: Session[];
  cardioSessions?: CardioSession[];
  days?: Partial<Record<Weekday, CalendarEntry>>;
};

function blocks(...specs: Spec[]): Block[] {
  return specs.map((spec, index) => {
    const calendar = Object.fromEntries(
      WEEKDAYS.map((weekday) => [
        weekday,
        spec.days?.[weekday] ?? { kind: "rest" },
      ]),
    );

    return {
      id: `b${index + 1}`,
      originId: `o${index + 1}`,
      type: spec.type ?? "hypertrophy",
      weeks: spec.weeks ?? 4,
      calendar,
      sessions: spec.sessions ?? [session("s1", "squat")],
      cardioSessions: spec.cardioSessions ?? [],
    } as Block;
  });
}

const onMonday: Spec["days"] = { mon: { kind: "session", sessionId: "s1" } };

function codes(refusals: { code: string }[]): string[] {
  return refusals.map((refusal) => refusal.code);
}

describe("PublishRefusals contentOf", () => {
  it("refuses a plan with no blocks, naming no block", () => {
    // act
    const found = PublishRefusals.contentOf([]);

    // assert
    expect(found).toEqual([{ code: "no-blocks" }]);
  });

  it("accepts the beginner plan that needs only its Foundation block", () => {
    // arrange
    const plan = blocks(
      { type: "foundation", weeks: 4, days: onMonday },
      {
        type: "hypertrophy",
        weeks: 6,
        sessions: [session("s1", "")],
        days: onMonday,
      },
      { type: "deload", weeks: 1 },
    );

    // act
    const found = PublishRefusals.contentOf(plan);

    // assert
    expect(found).toEqual([]);
  });

  it("refuses a first block of 2 weeks that is empty and needs the second block too", () => {
    // arrange
    const plan = blocks(
      { type: "foundation", weeks: 2, days: onMonday },
      { weeks: 4, sessions: [session("s1", "")], days: onMonday },
    );

    // act
    const found = PublishRefusals.contentOf(plan);

    // assert
    expect(found).toEqual([
      { code: "sessions-without-exercises", blockId: "b2" },
    ]);
  });

  it("checks a block that begins in week 3 and leaves one that begins in week 4", () => {
    // arrange
    const empty = { sessions: [session("s1", "")], days: onMonday };
    const beginsInWeekThree = blocks(
      { type: "foundation", weeks: 2, days: onMonday },
      { weeks: 1, ...empty },
    );
    const beginsInWeekFour = blocks(
      { type: "foundation", weeks: 3, days: onMonday },
      { weeks: 1, ...empty },
    );

    // act
    const found = [beginsInWeekThree, beginsInWeekFour].map((plan) =>
      codes(PublishRefusals.contentOf(plan)),
    );

    // assert
    expect(found).toEqual([["sessions-without-exercises"], []]);
  });

  it("refuses a session on the weekly calendar that has no exercise, and not one off it", () => {
    // arrange
    const named = blocks({
      type: "foundation",
      sessions: [session("s1", "")],
      days: onMonday,
    });
    const unnamed = blocks({
      type: "foundation",
      sessions: [session("s1", "")],
    });

    // act
    const found = [named, unnamed].map((plan) =>
      PublishRefusals.contentOf(plan),
    );

    // assert
    expect(found).toEqual([
      [{ code: "sessions-without-exercises", blockId: "b1" }],
      [],
    ]);
  });

  it("refuses a cardio day with no segment and one whose segment names no exercise", () => {
    // arrange
    const cardioDay: Spec["days"] = {
      ...onMonday,
      wed: { kind: "cardio", cardioId: "c1" },
    };
    const noSegment = blocks({
      type: "foundation",
      days: cardioDay,
      cardioSessions: [cardio("c1", [])],
    });
    const noExercise = blocks({
      type: "foundation",
      days: cardioDay,
      cardioSessions: [cardio("c1", [""])],
    });
    const named = blocks({
      type: "foundation",
      days: cardioDay,
      cardioSessions: [cardio("c1", ["bike"])],
    });

    // act
    const found = [noSegment, noExercise, named].map((plan) =>
      PublishRefusals.contentOf(plan),
    );

    // assert
    expect(found).toEqual([
      [{ code: "empty-cardio-day", blockId: "b1" }],
      [{ code: "empty-cardio-day", blockId: "b1" }],
      [],
    ]);
  });

  it("gives a block with an empty session and an empty cardio day both refusals, sessions first", () => {
    // arrange
    const plan = blocks({
      type: "foundation",
      sessions: [session("s1", "")],
      days: { ...onMonday, wed: { kind: "cardio", cardioId: "c1" } },
      cardioSessions: [cardio("c1", [])],
    });

    // act
    const found = PublishRefusals.contentOf(plan);

    // assert
    expect(codes(found)).toEqual([
      "sessions-without-exercises",
      "empty-cardio-day",
    ]);
  });

  it("lists the sequence problems first, then the blocks in plan order", () => {
    // arrange
    const empty = { sessions: [session("s1", "")], days: onMonday };
    const plan = blocks(
      { type: "hypertrophy", weeks: 1, ...empty },
      { type: "foundation", weeks: 1, ...empty },
    );

    // act
    const found = PublishRefusals.contentOf(plan);

    // assert
    expect(found).toEqual([
      { code: "foundation-not-first", blockId: "b2" },
      { code: "sessions-without-exercises", blockId: "b1" },
      { code: "sessions-without-exercises", blockId: "b2" },
    ]);
  });

  it("reports the three sequence problems of the plan", () => {
    // arrange
    const plan = blocks(
      { type: "deload", weeks: 1, days: onMonday },
      { type: "deload", weeks: 1, days: onMonday },
      { type: "foundation", weeks: 1, days: onMonday },
    );

    // act
    const found = PublishRefusals.contentOf(plan);

    // assert
    expect(codes(found)).toEqual([
      "starts-with-deload",
      "consecutive-deloads",
      "foundation-not-first",
    ]);
  });

  it("does not refuse a plan without any Foundation block", () => {
    // arrange
    const plan = blocks({ type: "hypertrophy", days: onMonday });

    // act
    const found = PublishRefusals.contentOf(plan);

    // assert
    expect(found).toEqual([]);
  });

  it("gives the same answer whatever weekday she prefers for her check-in forms", () => {
    // arrange
    const plan = blocks(
      { type: "foundation", weeks: 2, days: onMonday },
      { weeks: 2, sessions: [session("s1", "")], days: onMonday },
    );

    // act
    const found = WEEKDAYS.map(() => PublishRefusals.contentOf(plan));

    // assert
    expect(new Set(found.map((each) => JSON.stringify(each))).size).toBe(1);
    expect(found[0]).toEqual([
      { code: "sessions-without-exercises", blockId: "b2" },
    ]);
  });
});

describe("PublishRefusals startDateOf", () => {
  const day = (month: number, date: number) =>
    CalendarDay.of(2026, month, date);

  it("refuses the day before her start day, across a month end", () => {
    // act
    const found = PublishRefusals.startDateOf(day(11, 30), day(12, 1));

    // assert
    expect(found).toEqual({ code: "start-date-not-reached" });
  });

  it("does not refuse on her start day or the day after", () => {
    // act
    const found = [
      PublishRefusals.startDateOf(day(12, 1), day(12, 1)),
      PublishRefusals.startDateOf(day(12, 2), day(12, 1)),
    ];

    // assert
    expect(found).toEqual([null, null]);
  });

  it("never refuses when she has no start day", () => {
    // act
    const found = PublishRefusals.startDateOf(day(12, 1), null);

    // assert
    expect(found).toBeNull();
  });
});
