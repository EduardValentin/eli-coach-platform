// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  CardioSegment,
  LibraryExercise,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

import { DocumentWordingProvider } from "./document-wording";
import { SegmentBlock, type SegmentExerciseName } from "./segment-block";

/** A second sheet that differs from English where a segment reads it, standing in for the Romanian one. */
const OTHER_SHEET: DocumentWording = {
  ...ENGLISH_DOCUMENT_WORDING,
  language: "ro",
  counted: {
    ...ENGLISH_DOCUMENT_WORDING.counted,
    reps: (count) => `${count} other-reps`,
  },
  strengthDay: {
    ...ENGLISH_DOCUMENT_WORDING.strengthDay,
    exerciseRemoved: "Other removed",
  },
};

vi.mock(
  "~/bounded-contexts/programs/training-programs/public/document-wording",
  () => ({
    documentWordingOf: (language: string) =>
      language === "ro" ? OTHER_SHEET : ENGLISH_DOCUMENT_WORDING,
  }),
);

afterEach(cleanup);

const WALK: LibraryExercise = {
  id: "walk",
  name: "Treadmill walk",
  type: "cardio",
  unit: "time",
  perSide: false,
  pattern: null,
  role: null,
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: ["Treadmill"],
  tags: [],
  cues: "",
  videoPath: null,
  archived: false,
};

const ROW: LibraryExercise = { ...WALK, id: "row", name: "Rowing machine" };

const EXERCISES = new Map(
  [WALK, ROW].map((exercise) => [exercise.id, exercise]),
);

const STEADY: CardioSegment = {
  id: "steady-1",
  kind: "steady",
  exerciseId: "walk",
  minutes: 20,
  intensity: "easy",
};

const INTERVALS: CardioSegment = {
  id: "rounds-1",
  kind: "rounds",
  items: [
    { id: "item-1", exerciseId: "walk", workSeconds: 30 },
    { id: "item-2", exerciseId: "row", workSeconds: 45 },
  ],
  easySeconds: 0,
  restBetweenRoundsSeconds: 0,
  rounds: 4,
  intensity: "hard",
};

function plainName(calls: [string, string][] = []): SegmentExerciseName {
  return (exerciseId, reach) => {
    calls.push([exerciseId, reach]);

    return <span>{EXERCISES.get(exerciseId)?.name}</span>;
  };
}

function renderDocumentSegment(
  segment: CardioSegment,
  exerciseName: SegmentExerciseName,
) {
  render(
    <SegmentBlock
      exercisesById={EXERCISES}
      layout={{ size: "document", exerciseName }}
      place={{ number: 1, count: 1 }}
      segment={segment}
    />,
  );
}

describe("SegmentBlock in the document size", () => {
  it("gives a steady segment its exercise name once, through the name the caller renders", () => {
    // arrange
    const calls: [string, string][] = [];

    // act
    renderDocumentSegment(STEADY, plainName(calls));

    // assert
    expect(screen.getAllByText("Treadmill walk")).toHaveLength(1);
    expect(calls).toEqual([["walk", "touch"]]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("names each interval exercise through the caller's name, in the table", () => {
    // arrange
    const calls: [string, string][] = [];

    // act
    renderDocumentSegment(INTERVALS, plainName(calls));

    // assert
    const table = screen.getByRole("table", { name: "Segment 1, Intervals" });
    expect(
      within(table).getByRole("rowheader", { name: "Treadmill walk" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("rowheader", { name: "Rowing machine" }),
    ).toBeInTheDocument();
    expect(calls).toEqual([
      ["walk", "line"],
      ["row", "line"],
    ]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the column heads out of sight, since the printed table never shows them", () => {
    // arrange, act
    renderDocumentSegment(STEADY, plainName());

    // assert
    const table = screen.getByRole("table");
    expect(table.querySelector("thead")).toHaveClass("sr-only");
  });
});

const REP_INTERVALS: CardioSegment = {
  ...INTERVALS,
  items: [{ id: "item-1", exerciseId: "walk", reps: 12 }],
};

const REMOVED_STEADY: CardioSegment = { ...STEADY, exerciseId: "removed" };

function renderSegmentWithin(language: "ro" | null, segment: CardioSegment) {
  const block = (
    <SegmentBlock
      exercisesById={EXERCISES}
      layout={{ size: "document", exerciseName: plainName() }}
      place={{ number: 1, count: 1 }}
      segment={segment}
    />
  );
  render(
    language ? (
      <DocumentWordingProvider language={language}>
        {block}
      </DocumentWordingProvider>
    ) : (
      block
    ),
  );
}

describe("SegmentBlock's wording", () => {
  it("counts an interval step's reps from the document's sheet", () => {
    // arrange
    const segment = REP_INTERVALS;

    // act
    renderSegmentWithin("ro", segment);

    // assert
    expect(
      screen.getByRole("cell", { name: "12 other-reps" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("12 reps")).not.toBeInTheDocument();
  });

  it("counts an interval step's reps in English outside a document", () => {
    // arrange
    const segment = REP_INTERVALS;

    // act
    renderSegmentWithin(null, segment);

    // assert
    expect(screen.getByRole("cell", { name: "12 reps" })).toBeInTheDocument();
  });

  it("names a removed steady exercise in its table's caption from the document's sheet", () => {
    // arrange
    const segment = REMOVED_STEADY;

    // act
    renderSegmentWithin("ro", segment);

    // assert
    expect(
      screen.getByRole("table", { name: "Segment 1, Other removed" }),
    ).toBeInTheDocument();
  });

  it("names a removed steady exercise in English outside a document", () => {
    // arrange
    const segment = REMOVED_STEADY;

    // act
    renderSegmentWithin(null, segment);

    // assert
    expect(
      screen.getByRole("table", { name: "Segment 1, Exercise removed" }),
    ).toBeInTheDocument();
  });
});
