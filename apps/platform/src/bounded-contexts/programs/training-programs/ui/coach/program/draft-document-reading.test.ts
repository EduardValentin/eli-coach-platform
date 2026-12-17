import { describe, expect, it } from "vitest";

import {
  CalendarDay,
  ProgramSuggestions,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { draftDocumentReadingOf } from "./draft-document-reading";
import type { BuilderDraft } from "./use-autosaved-draft";
import type { DraftView } from "./use-builder-state";

const TIME_ZONE = "Europe/Bucharest";
const SIXTEENTH_DECEMBER = "2026-12-16T12:00:00.000Z";
const FOURTH_DECEMBER = "2026-12-04T12:00:00.000Z";

type ReadView = Pick<
  DraftView,
  "versionNumber" | "dayOne" | "checkInWeekday" | "client" | "libraryExercises"
>;

function beginnerDraft(): BuilderDraft {
  let next = 0;
  const content = new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    splitShape: "full-body",
    trainingDays: 3,
    sessionMinutes: 60,
    dailySteps: 6000,
    language: "en",
    level: "beginner",
  });

  return {
    content: {
      ...content,
      header: { title: "Strong spring", focus: "Legs", personalNote: "Hi" },
    },
    guideTexts: { warmUp: "My warm-up" },
    changeNote: "Fewer sets",
    level: "beginner",
    language: "en",
  };
}

function viewOf(overrides: Partial<ReadView> = {}): ReadView {
  return {
    versionNumber: 1,
    dayOne: null,
    checkInWeekday: null,
    client: {
      clientId: "c1",
      firstName: "Ana",
      lastName: "Popescu",
      gender: "female",
    },
    libraryExercises: [],
    ...overrides,
  };
}

describe("the draft read as the client's document", () => {
  it("dates a version 1 draft with no day 1 from today", () => {
    // arrange
    const draft = beginnerDraft();

    // act
    const reading = draftDocumentReadingOf(
      { draft, now: SIXTEENTH_DECEMBER },
      viewOf(),
      TIME_ZONE,
    );

    // assert
    expect(reading.calendar.blockSpan(0).firstDay).toEqual(
      CalendarDay.of(2026, 12, 16),
    );
    expect(reading.today).toEqual(CalendarDay.of(2026, 12, 16));
  });

  it("dates a version 2 draft on the program's day 1", () => {
    // arrange
    const draft = beginnerDraft();

    // act
    const reading = draftDocumentReadingOf(
      { draft, now: SIXTEENTH_DECEMBER },
      viewOf({ versionNumber: 2, dayOne: FOURTH_DECEMBER }),
      TIME_ZONE,
    );

    // assert
    const foundation = reading.calendar.blockSpan(0);
    expect(foundation.firstDay).toEqual(CalendarDay.of(2026, 12, 4));
    expect(foundation.lastDay).toEqual(CalendarDay.of(2026, 12, 31));
    expect(reading.plan.versionNumber).toBe(2);
  });

  it("marks her check-in weekday, and none when she has none", () => {
    // arrange
    const draft = beginnerDraft();

    // act
    const monday = draftDocumentReadingOf(
      { draft, now: SIXTEENTH_DECEMBER },
      viewOf({ checkInWeekday: "mon" }),
      TIME_ZONE,
    );
    const none = draftDocumentReadingOf(
      { draft, now: SIXTEENTH_DECEMBER },
      viewOf(),
      TIME_ZONE,
    );

    // assert
    expect(monday.plan.checkInWeekday).toBe("mon");
    expect(monday.calendar.formDay(1).weekday()).toBe("mon");
    expect(none.plan.checkInWeekday).toBeNull();
  });

  it("is the draft's issue, with the draft's texts and her names", () => {
    // arrange
    const draft = beginnerDraft();

    // act
    const reading = draftDocumentReadingOf(
      { draft, now: SIXTEENTH_DECEMBER },
      viewOf({ versionNumber: 2, dayOne: FOURTH_DECEMBER }),
      TIME_ZONE,
    );

    // assert
    expect(reading.issue).toBe("draft");
    expect(reading.content).toBe(draft.content);
    expect(reading.guideTexts).toBe(draft.guideTexts);
    expect(reading.changeNote).toBe("Fewer sets");
    expect(reading.level).toBe("beginner");
    expect(reading.language).toBe("en");
    expect(reading.clientName).toBe("Ana Popescu");
    expect(reading.clientFirstName).toBe("Ana");
  });
});
