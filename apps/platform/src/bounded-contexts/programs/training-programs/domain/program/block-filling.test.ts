import { describe, expect, it } from "vitest";

import { BlockFilling } from "./block-filling";
import { CalendarDay } from "./calendar-day";
import { PlanCalendar } from "./plan-calendar";
import { mapCalendar, type ExerciseRow } from "./program-content";
import { ProgramSuggestions } from "./program-suggestions";

function row(id: string, exerciseId: string): ExerciseRow {
  return {
    id,
    exerciseId,
    slot: "A",
    startSets: [],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function fullBodyBlock() {
  let id = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(id += 1)}`,
  }).newBlock("foundation", 4, {
    setup: {
      splitShape: "full-body",
      trainingDays: 3,
      sessionMinutes: 60,
      dailySteps: 6000,
      language: "en",
      level: "beginner",
    },
  });
}

describe("BlockFilling", () => {
  it("counts the sessions that hold at least one exercise", () => {
    // arrange
    const block = fullBodyBlock();
    const [first, second, third] = block.sessions;
    const filled = {
      ...block,
      sessions: [
        { ...first, rows: [row("row-1", "squat")] },
        { ...second, rows: [row("row-2", "")] },
        third,
      ],
    };

    // act
    const count = BlockFilling.filledSessionCount(filled);

    // assert
    expect(count).toBe(1);
  });
});

describe("BlockFilling scheduled content", () => {
  it("finds a session on the weekly calendar that holds no exercise", () => {
    // arrange
    const block = fullBodyBlock();
    const [first, second] = block.sessions;
    const scheduled = (rows: ExerciseRow[]) => ({
      ...block,
      sessions: [{ ...first, rows }, second],
      calendar: mapCalendar((day) =>
        day === "mon"
          ? { kind: "session", sessionId: first.id }
          : { kind: "rest" },
      ),
    });

    // act
    const found = [
      BlockFilling.hasScheduledSessionWithoutExercise(
        scheduled([row("r1", "")]),
      ),
      BlockFilling.hasScheduledSessionWithoutExercise(
        scheduled([row("r1", "squat")]),
      ),
    ];

    // assert
    expect(found).toEqual([true, false]);
  });

  it("finds a cardio day with no segment or a segment naming no exercise", () => {
    // arrange
    const block = fullBodyBlock();
    const withCardio = (exerciseIds: string[]) => ({
      ...block,
      cardioSessions: [
        {
          id: "c1",
          originId: "oc1",
          name: "Cardio",
          segments: exerciseIds.map((exerciseId, index) => ({
            id: `g${index}`,
            kind: "steady" as const,
            exerciseId,
            minutes: 20,
            intensity: "easy" as const,
          })),
        },
      ],
      calendar: mapCalendar((day) =>
        day === "wed" ? { kind: "cardio", cardioId: "c1" } : { kind: "rest" },
      ),
    });

    // act
    const found = [[], [""], ["bike", ""], ["bike"]].map((exerciseIds) =>
      BlockFilling.hasEmptyCardioDay(withCardio(exerciseIds)),
    );

    // assert
    expect(found).toEqual([true, true, true, false]);
  });

  it("finds a cardio day whose rounds segment holds no exercise", () => {
    // arrange
    const block = fullBodyBlock();
    const withRounds = (exerciseIds: string[]) => ({
      ...block,
      cardioSessions: [
        {
          id: "c1",
          originId: "oc1",
          name: "Intervals",
          segments: [
            {
              id: "g1",
              kind: "rounds" as const,
              items: exerciseIds.map((exerciseId, index) => ({
                id: `i${index}`,
                exerciseId,
                workSeconds: 30,
              })),
              easySeconds: 90,
              restBetweenRoundsSeconds: 0,
              rounds: 8,
              intensity: "hard" as const,
            },
          ],
        },
      ],
      calendar: mapCalendar((day) =>
        day === "wed" ? { kind: "cardio", cardioId: "c1" } : { kind: "rest" },
      ),
    });

    // act
    const found = [[], [""], ["", "burpee"], ["burpee"]].map((exerciseIds) =>
      BlockFilling.hasEmptyCardioDay(withRounds(exerciseIds)),
    );

    // assert
    expect(found).toEqual([true, true, false, false]);
  });
});

describe("BlockFilling.isWritten", () => {
  it("is written once a session the calendar schedules holds an exercise", () => {
    // arrange
    const block = fullBodyBlock();
    const [first, second] = block.sessions;
    const scheduling = (
      filledFirst: boolean,
      filledSecond: boolean,
      scheduledId: string,
    ) => ({
      ...block,
      sessions: [
        { ...first, rows: filledFirst ? [row("r1", "squat")] : [] },
        { ...second, rows: filledSecond ? [row("r2", "squat")] : [] },
      ],
      calendar: mapCalendar((day) =>
        day === "mon"
          ? { kind: "session", sessionId: scheduledId }
          : { kind: "rest" },
      ),
    });

    // act
    const written = [
      BlockFilling.isWritten(scheduling(false, false, first.id)),
      BlockFilling.isWritten(scheduling(true, false, first.id)),
      BlockFilling.isWritten(scheduling(false, true, first.id)),
    ];

    // assert
    expect(written).toEqual([false, true, false]);
  });
});

describe("BlockFilling.isFilled", () => {
  function scheduledBlock(rows: ExerciseRow[], cardioSegments: number) {
    const block = fullBodyBlock();
    const [first] = block.sessions;

    return {
      ...block,
      sessions: [{ ...first, rows }],
      cardioSessions: [
        {
          id: "c1",
          originId: "oc1",
          name: "Cardio",
          segments: Array.from({ length: cardioSegments }, (_, index) => ({
            id: `g${index}`,
            kind: "steady" as const,
            exerciseId: "bike",
            minutes: 20,
            intensity: "easy" as const,
          })),
        },
      ],
      calendar: mapCalendar((day) => {
        if (day === "mon") return { kind: "session", sessionId: first.id };
        if (day === "wed") return { kind: "cardio", cardioId: "c1" };

        return { kind: "rest" };
      }),
    };
  }

  it("is filled when every scheduled session and cardio day holds content", () => {
    // arrange
    const block = scheduledBlock([row("r1", "squat")], 1);

    // act
    const filled = BlockFilling.isFilled(block);

    // assert
    expect(filled).toBe(true);
  });

  it("is not filled with a scheduled session that holds no exercise", () => {
    // arrange
    const block = scheduledBlock([row("r1", "")], 1);

    // act
    const filled = BlockFilling.isFilled(block);

    // assert
    expect(filled).toBe(false);
  });

  it("is not filled with filled sessions and a cardio day without a segment", () => {
    // arrange
    const block = scheduledBlock([row("r1", "squat")], 0);

    // act
    const filled = BlockFilling.isFilled(block);

    // assert
    expect(filled).toBe(false);
  });
});

describe("BlockFilling.unfilledWithin14Days", () => {
  const blocks = [
    { weeks: 4, filled: true },
    { weeks: 6, filled: false },
    { weeks: 1, filled: false },
  ];
  const calendar = PlanCalendar.of(
    CalendarDay.of(2026, 12, 4),
    blocks.map((block) => block.weeks),
    "mon",
  );

  it("names the unfilled blocks that start in 1 to 14 days, after the one she is in", () => {
    // arrange
    const days = [
      CalendarDay.of(2026, 12, 17),
      CalendarDay.of(2026, 12, 18),
      CalendarDay.of(2026, 12, 31),
      CalendarDay.of(2027, 1, 1),
      CalendarDay.of(2027, 1, 29),
    ];

    // act
    const found = days.map((today) =>
      BlockFilling.unfilledWithin14Days(blocks, calendar, today),
    );

    // assert
    expect(found).toEqual([
      [],
      [{ number: 2, days: 14 }],
      [{ number: 2, days: 1 }],
      [],
      [{ number: 3, days: 14 }],
    ]);
  });

  it("names none after the plan's last day", () => {
    // arrange
    const today = calendar.lastDay().addDays(1);

    // act
    const found = BlockFilling.unfilledWithin14Days(blocks, calendar, today);

    // assert
    expect(found).toEqual([]);
  });
});
