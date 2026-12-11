import { describe, expect, it } from "vitest";

import {
  CalendarDay,
  ProgramSuggestions,
  SessionEditing,
  WeekEditing,
  type Block,
  type BlockType,
  type ExerciseRow,
  type LibraryExercise,
  type TypedTargets,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { BlockSchedule } from "./block-schedule";
import {
  frameOf,
  legendOf,
  noteText,
  spokenWeek,
  weekDate,
  weekName,
  weekNoteText,
  weekToggleName,
  type Frame,
} from "./set-grid-frame";

const FIRST_PLAN_WEEK = 5;
const NEW_YEAR = CalendarDay.of(2027, 1, 1);

function libraryExercise(
  overrides: Partial<LibraryExercise> & Pick<LibraryExercise, "id" | "name">,
): LibraryExercise {
  return {
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: "",
    videoPath: null,
    archived: false,
    ...overrides,
  };
}

const SQUAT = libraryExercise({
  id: "squat",
  name: "Back Squat",
  pattern: "squat",
  role: "main-compound",
  equipment: ["Barbell"],
});
const PLANK = libraryExercise({
  id: "plank",
  name: "Plank",
  pattern: "core",
  unit: "time",
});

type BlockShape = { type?: BlockType; weeks?: number; calibrationWeek?: true };

function blockOf({
  type = "hypertrophy",
  weeks = 6,
  calibrationWeek,
}: BlockShape = {}): Block {
  let next = 0;
  const block = new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `block-id-${(next += 1)}`,
  }).newBlock(type, weeks, {
    setup: {
      splitShape: "full-body",
      trainingDays: 3,
      sessionMinutes: 60,
      dailySteps: 6000,
      language: "en",
      level: "beginner",
    },
  });

  return { ...block, calibrationWeek: calibrationWeek ?? false };
}

function rowIn(block: Block, exercise: LibraryExercise): ExerciseRow {
  let next = 0;
  const editing = new SessionEditing({
    newId: () => `row-id-${(next += 1)}`,
    blockType: block.type,
    libraryExercises: [exercise],
    libraryEquipment: ["Barbell"],
  });

  return editing.add(block.sessions[0], exercise, { slot: "A" }).rows[0];
}

function withWorkingWeight(row: ExerciseRow, weightKg: number): ExerciseRow {
  return {
    ...row,
    startSets: row.startSets.map((set) =>
      set.kind === "working"
        ? { ...set, start: { ...set.start, weightKg } }
        : set,
    ),
  };
}

function workingSetIds(row: ExerciseRow): string[] {
  return row.startSets
    .filter((set) => set.kind === "working")
    .map((set) => set.id);
}

function typedInWeekOne(
  row: ExerciseRow,
  typed: readonly [setNumber: number, targets: TypedTargets][],
): ExerciseRow {
  const ids = workingSetIds(row);

  return typed.reduce(
    (current, [setNumber, targets]) =>
      WeekEditing.withTypedTargets(
        current,
        { week: 1, setId: ids[setNumber - 1] },
        targets,
      ),
    row,
  );
}

type FrameArrangement = {
  block?: Block;
  exercise?: LibraryExercise;
  row?: ExerciseRow;
  firstDay?: CalendarDay;
};

function frameFor({
  block = blockOf(),
  exercise = SQUAT,
  row = rowIn(block, exercise),
  firstDay,
}: FrameArrangement = {}): Frame {
  const schedule: BlockSchedule = {
    block,
    level: "beginner",
    firstPlanWeek: FIRST_PLAN_WEEK,
    firstDay: firstDay ?? null,
  };

  return frameOf({
    row,
    exercise,
    schedule,
    exerciseName: exercise.name,
    onChange: () => {},
  });
}

function firstWeekOf(frame: Frame) {
  return frame.weeks[0];
}

describe("the Sets panel's texts", () => {
  it("says a week's sets with its RIR in the one run", () => {
    // arrange
    const block = blockOf();
    const plain = frameFor({ block });
    const weighted = frameFor({
      block,
      row: withWorkingWeight(rowIn(block, SQUAT), 60),
    });

    // act
    const plainWeek = spokenWeek(plain, firstWeekOf(plain));
    const weightedWeek = spokenWeek(weighted, firstWeekOf(weighted));

    // assert
    expect(plainWeek).toBe("2 warm-up sets; 4 sets of 6–10, RIR 2–3");
    expect(weightedWeek.endsWith(", RIR 2–3, 60 kg")).toBe(true);
  });

  it("says an RIR the runs share once, after them", () => {
    // arrange
    const block = blockOf();
    const frame = frameFor({
      block,
      row: typedInWeekOne(rowIn(block, SQUAT), [
        [1, { weightKg: 60 }],
        [2, { weightKg: 60, rir: 2 }],
        [3, { weightKg: 62.5 }],
        [4, { weightKg: 62.5 }],
      ]),
    });

    // act
    const spoken = spokenWeek(frame, firstWeekOf(frame));

    // assert
    expect(spoken).toBe(
      "2 warm-up sets; 2 sets of 6–10, 60 kg; 2 sets of 6–10, 62.5 kg; RIR 2–3",
    );
  });

  it("says each run's RIR when they differ", () => {
    // arrange
    const block = blockOf();
    const frame = frameFor({
      block,
      row: typedInWeekOne(rowIn(block, SQUAT), [
        [1, { weightKg: 60 }],
        [2, { weightKg: 60, rir: 2 }],
        [3, { weightKg: 62.5, rir: 1 }],
        [4, { weightKg: 62.5, rir: 1 }],
      ]),
    });

    // act
    const spoken = spokenWeek(frame, firstWeekOf(frame));

    // assert
    expect(spoken).toBe(
      "2 warm-up sets; 2 sets of 6–10, RIR 2–3, 60 kg; 2 sets of 6–10, RIR 1, 62.5 kg",
    );
  });

  it("counts the warm-up sets and leaves them out when there are none", () => {
    // arrange
    const block = blockOf();
    const row = rowIn(block, SQUAT);
    const [firstWarmUp] = row.startSets;
    const oneWarmUp = frameFor({
      block,
      row: { ...row, startSets: row.startSets.slice(1) },
    });
    const noWarmUp = frameFor({
      block,
      row: {
        ...row,
        startSets: row.startSets.filter((set) => set.kind === "working"),
      },
    });

    // act
    const withOne = spokenWeek(oneWarmUp, firstWeekOf(oneWarmUp));
    const withNone = spokenWeek(noWarmUp, firstWeekOf(noWarmUp));

    // assert
    expect(firstWarmUp.kind).toBe("warm-up");
    expect(withOne.startsWith("1 warm-up set; ")).toBe(true);
    expect(withNone.startsWith("4 sets of ")).toBe(true);
  });

  it("says seconds for a timed exercise", () => {
    // arrange
    const frame = frameFor({ exercise: PLANK });

    // act
    const spoken = spokenWeek(frame, firstWeekOf(frame));

    // assert
    expect(frame.repsSuffix).toBe(" s");
    expect(spoken).toMatch(/sets of \d+(–\d+)? s/);
  });

  it("names a week by its plan week, and by its date once the block has a first day", () => {
    // arrange
    const dated = frameFor({ firstDay: NEW_YEAR });
    const undated = frameFor();

    // act
    const thirdWeek = weekDate(dated, 3);
    const undatedWeek = weekDate(undated, 3);

    // assert
    expect(weekName(5, null)).toBe("Week 5");
    expect(weekName(5, NEW_YEAR)).toBe("Week 5, from 1 January");
    expect(thirdWeek?.parts()).toEqual(NEW_YEAR.addDays(14).parts());
    expect(undatedWeek).toBeNull();
  });

  it("builds a week's name from its sets, then calibration, the held reason and her change, in that order", () => {
    // arrange
    const block = blockOf();
    const plain = frameFor({ block });
    const calibrating = frameFor({ block: blockOf({ calibrationWeek: true }) });
    const unweighted = frameFor({
      block: blockOf({ calibrationWeek: true }),
      exercise: PLANK,
    });
    const held = frameFor({
      block,
      row: withWorkingWeight(rowIn(block, SQUAT), 30),
    });
    const lastWeek = held.weeks[5];
    const heldSet = lastWeek.sets.find((set) => set.note)!;
    const heldAndChanged = frameFor({
      block,
      row: WeekEditing.withTypedTargets(
        withWorkingWeight(rowIn(block, SQUAT), 30),
        { week: 6, setId: workingSetIds(rowIn(block, SQUAT))[0] },
        { rir: 1 },
      ),
    });
    const changed = frameFor({
      block,
      row: WeekEditing.withTypedTargets(
        rowIn(block, SQUAT),
        { week: 2, setId: workingSetIds(rowIn(block, SQUAT))[0] },
        { rir: 1 },
      ),
    });

    // act
    const plainName = weekToggleName(plain, firstWeekOf(plain));
    const calibratingName = weekToggleName(
      calibrating,
      firstWeekOf(calibrating),
    );
    const unweightedName = weekToggleName(unweighted, firstWeekOf(unweighted));
    const heldName = weekToggleName(held, lastWeek);
    const changedName = weekToggleName(changed, changed.weeks[1]);
    const heldAndChangedName = weekToggleName(
      heldAndChanged,
      heldAndChanged.weeks[5],
    );

    // assert
    expect(plainName).toBe("Week 5: 2 warm-up sets; 4 sets of 6–10, RIR 2–3.");
    expect(calibratingName.endsWith(" Calibration week.")).toBe(true);
    expect(unweightedName).not.toContain("Calibration week.");
    expect(heldName.endsWith(` ${noteText(heldSet.note!, heldSet)}.`)).toBe(
      true,
    );
    expect(noteText(heldSet.note!, heldSet)).toBe(
      "Next step too large · stays at 30 kg",
    );
    expect(weekNoteText(firstWeekOf(plain))).toBeNull();
    expect(changedName.endsWith(" Changed by you.")).toBe(true);
    expect(heldAndChangedName).toMatch(
      /Next step too large · stays at 30 kg\. Changed by you\.$/,
    );
  });

  it("writes the legend of a one-week block as Set by you. alone", () => {
    // arrange
    const frame = frameFor({ block: blockOf({ type: "deload", weeks: 1 }) });

    // act
    const legend = legendOf(frame);

    // assert
    expect(legend).toBe("Set by you.");
  });

  it("says later weeks follow week 1, or repeat it under a custom rule", () => {
    // arrange
    const block = blockOf();
    const row = rowIn(block, SQUAT);
    const progressing = frameFor({ block, row });
    const custom = frameFor({
      block,
      row: { ...row, progression: { kind: "custom", text: "Add a rep" } },
    });

    // act
    const progressingLegend = legendOf(progressing);
    const customLegend = legendOf(custom);

    // assert
    expect(progressingLegend).toBe(
      "Set by you. Later weeks follow week 5 and keep their own changes.",
    );
    expect(customLegend).toBe(
      "Set by you. Later weeks repeat week 5 and keep their own changes.",
    );
  });

  it("names the week weights come from only with a calibration week", () => {
    // arrange
    const calibrating = frameFor({ block: blockOf({ calibrationWeek: true }) });
    const plain = frameFor();

    // act
    const calibratingLegend = legendOf(calibrating);
    const plainLegend = legendOf(plain);

    // assert
    expect(calibratingLegend).toContain(
      "week 5 (weights: week 6) and keep their own changes.",
    );
    expect(plainLegend).not.toContain("(");
  });

  it("adds the warm-up sentence only when a warm-up set has a weight", () => {
    // arrange
    const block = blockOf();
    const row = rowIn(block, SQUAT);
    const [warmUp] = row.startSets;
    const weightedWarmUp = frameFor({
      block,
      row: WeekEditing.withTypedTargets(
        row,
        { week: 3, setId: warmUp.id },
        { weightKg: 20 },
      ),
    });
    const plain = frameFor({ block, row });

    // act
    const weightedLegend = legendOf(weightedWarmUp);
    const plainLegend = legendOf(plain);

    // assert
    expect(
      weightedLegend.endsWith(" Warm-up weights follow the heaviest set."),
    ).toBe(true);
    expect(plainLegend.endsWith("and keep their own changes.")).toBe(true);
  });
});
