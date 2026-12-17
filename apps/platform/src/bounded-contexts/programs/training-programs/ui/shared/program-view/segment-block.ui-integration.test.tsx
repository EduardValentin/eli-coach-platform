// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type {
  CardioSegment,
  LibraryExercise,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { SegmentBlock, type SegmentExerciseName } from "./segment-block";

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
