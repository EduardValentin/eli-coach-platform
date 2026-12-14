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

import { numberedSets } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";

import type { BlockSchedule } from "./block-schedule";
import {
  descriptionOf,
  headerLabels,
  weeklySetsOf,
  legendOf,
  restoredPlanWeeks,
  weekDate,
  weekName,
  weekNoteText,
  weekToggleName,
  type WeeklySets,
  type SetInWeek,
} from "./weekly-sets";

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

type WeeklySetsArrangement = {
  block?: Block;
  exercise?: LibraryExercise;
  row?: ExerciseRow;
  firstDay?: CalendarDay;
};

function weeklySetsFor({
  block = blockOf(),
  exercise = SQUAT,
  row = rowIn(block, exercise),
  firstDay,
}: WeeklySetsArrangement = {}): WeeklySets {
  const schedule: BlockSchedule = {
    block,
    level: "beginner",
    firstPlanWeek: FIRST_PLAN_WEEK,
    firstDay: firstDay ?? null,
  };

  return weeklySetsOf({
    row,
    exercise,
    schedule,
    exerciseName: exercise.name,
    rowResets: 0,
    onChange: () => {},
  });
}

/** What a week's toggle says of its sets, between its name and the facts after them. */
function spokenSetsOf(weeklySets: WeeklySets): string {
  const name = weekToggleName(weeklySets, firstWeekOf(weeklySets));

  return /^Week \d+: (.+?)\.(?= [A-Z]|$)/.exec(name)![1];
}

function firstWeekOf(weeklySets: WeeklySets) {
  return weeklySets.weeks[0];
}

function inWeekOf(
  weeklySets: WeeklySets,
  week: number,
  setId: string,
): SetInWeek {
  const resolved = weeklySets.weeks[week - 1];
  const { set, number } = numberedSets(resolved.sets).find(
    (numbered) => numbered.set.setId === setId,
  )!;

  return { week: resolved, set, number };
}

function warmUpSetId(row: ExerciseRow): string {
  return row.startSets.find((set) => set.kind === "warm-up")!.id;
}

/** A squat row of two working sets, `set-1` and `set-2`, and no warm-up set. */
function twoWorkingSets(block: Block): ExerciseRow {
  const row = rowIn(block, SQUAT);
  const [working] = row.startSets.filter((set) => set.kind === "working");

  return {
    ...row,
    startSets: [
      { ...working, id: "set-1" },
      { ...working, id: "set-2" },
    ],
  };
}

function removedIn(row: ExerciseRow, weeks: readonly number[], setId: string) {
  return weeks.reduce(
    (current, week) => WeekEditing.withSetRemoved(current, { week, setId }),
    row,
  );
}

describe("the Sets panel's texts", () => {
  it("heads the reps column with a reps example and the seconds column with a seconds example", () => {
    // arrange
    const block = blockOf();
    const squat = weeklySetsFor({ block });
    const plank = weeklySetsFor({ block, exercise: PLANK });
    const repsHeader = (weeklySets: WeeklySets) =>
      headerLabels(weeklySets).find((label) => label.key === "reps");

    // act
    const squatHeader = repsHeader(squat);
    const plankHeader = repsHeader(plank);

    // assert
    expect(squatHeader).toMatchObject({ text: "Reps", suffix: "8 or 8–10" });
    expect(plankHeader).toMatchObject({
      text: "Seconds",
      suffix: "20 or 20–30",
    });
  });

  it("says a week's sets with its RIR in the one run", () => {
    // arrange
    const block = blockOf();
    const plain = weeklySetsFor({ block });
    const weighted = weeklySetsFor({
      block,
      row: withWorkingWeight(rowIn(block, SQUAT), 60),
    });

    // act
    const plainWeek = spokenSetsOf(plain);
    const weightedWeek = spokenSetsOf(weighted);

    // assert
    expect(plainWeek).toBe("2 warm-up sets; 4 sets of 6–10, RIR 2–3");
    expect(weightedWeek.endsWith(", RIR 2–3, 60 kg")).toBe(true);
  });

  it("says an RIR the runs share once, after them", () => {
    // arrange
    const block = blockOf();
    const weeklySets = weeklySetsFor({
      block,
      row: typedInWeekOne(rowIn(block, SQUAT), [
        [1, { weightKg: 60 }],
        [2, { weightKg: 60, rir: 2 }],
        [3, { weightKg: 62.5 }],
        [4, { weightKg: 62.5 }],
      ]),
    });

    // act
    const spoken = spokenSetsOf(weeklySets);

    // assert
    expect(spoken).toBe(
      "2 warm-up sets; 2 sets of 6–10, 60 kg; 2 sets of 6–10, 62.5 kg; RIR 2–3",
    );
  });

  it("says each run's RIR when they differ", () => {
    // arrange
    const block = blockOf();
    const weeklySets = weeklySetsFor({
      block,
      row: typedInWeekOne(rowIn(block, SQUAT), [
        [1, { weightKg: 60 }],
        [2, { weightKg: 60, rir: 2 }],
        [3, { weightKg: 62.5, rir: 1 }],
        [4, { weightKg: 62.5, rir: 1 }],
      ]),
    });

    // act
    const spoken = spokenSetsOf(weeklySets);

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
    const oneWarmUp = weeklySetsFor({
      block,
      row: { ...row, startSets: row.startSets.slice(1) },
    });
    const noWarmUp = weeklySetsFor({
      block,
      row: {
        ...row,
        startSets: row.startSets.filter((set) => set.kind === "working"),
      },
    });

    // act
    const withOne = spokenSetsOf(oneWarmUp);
    const withNone = spokenSetsOf(noWarmUp);

    // assert
    expect(firstWarmUp.kind).toBe("warm-up");
    expect(withOne.startsWith("1 warm-up set; ")).toBe(true);
    expect(withNone.startsWith("4 sets of ")).toBe(true);
  });

  it("says seconds for a timed exercise", () => {
    // arrange
    const weeklySets = weeklySetsFor({ exercise: PLANK });

    // act
    const spoken = spokenSetsOf(weeklySets);

    // assert
    expect(weeklySets.repsSuffix).toBe(" s");
    expect(spoken).toMatch(/sets of \d+(–\d+)? s/);
  });

  it("names a week by its plan week, and by its date once the block has a first day", () => {
    // arrange
    const dated = weeklySetsFor({ firstDay: NEW_YEAR });
    const undated = weeklySetsFor();

    // act
    const thirdWeek = weekDate(dated, 3);
    const undatedWeek = weekDate(undated, 3);

    // assert
    expect(weekName(5)).toBe("Week 5");
    expect(weekToggleName(dated, dated.weeks[2])).toMatch(
      /^Week 7, from 15 January: /,
    );
    expect(thirdWeek?.parts()).toEqual(NEW_YEAR.addDays(14).parts());
    expect(undatedWeek).toBeNull();
  });

  it("builds a week's name from its sets, then calibration, the held reason and her change, in that order", () => {
    // arrange
    const block = blockOf();
    const plain = weeklySetsFor({ block });
    const calibrating = weeklySetsFor({
      block: blockOf({ calibrationWeek: true }),
    });
    const unweighted = weeklySetsFor({
      block: blockOf({ calibrationWeek: true }),
      exercise: PLANK,
    });
    const held = weeklySetsFor({
      block,
      row: withWorkingWeight(rowIn(block, SQUAT), 30),
    });
    const lastWeek = held.weeks[5];
    const heldAndChanged = weeklySetsFor({
      block,
      row: WeekEditing.withTypedTargets(
        withWorkingWeight(rowIn(block, SQUAT), 30),
        { week: 6, setId: workingSetIds(rowIn(block, SQUAT))[0] },
        { rir: 1 },
      ),
    });
    const changed = weeklySetsFor({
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
    expect(heldName.endsWith(" Next step too large · stays at 30 kg.")).toBe(
      true,
    );
    expect(weekNoteText(firstWeekOf(plain))).toBeNull();
    expect(changedName.endsWith(" Changed by you.")).toBe(true);
    expect(heldAndChangedName).toMatch(
      /Next step too large · stays at 30 kg\. Changed by you\.$/,
    );
  });

  it("writes the legend of a one-week block as Set by you. alone", () => {
    // arrange
    const weeklySets = weeklySetsFor({
      block: blockOf({ type: "deload", weeks: 1 }),
    });

    // act
    const legend = legendOf(weeklySets);

    // assert
    expect(legend).toBe("Set by you.");
  });

  it("says later weeks follow week 1, or repeat it under a custom rule", () => {
    // arrange
    const block = blockOf();
    const row = rowIn(block, SQUAT);
    const progressing = weeklySetsFor({ block, row });
    const custom = weeklySetsFor({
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
    const calibrating = weeklySetsFor({
      block: blockOf({ calibrationWeek: true }),
    });
    const plain = weeklySetsFor();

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
    const weightedWarmUp = weeklySetsFor({
      block,
      row: WeekEditing.withTypedTargets(
        row,
        { week: 3, setId: warmUp.id },
        { weightKg: 20 },
      ),
    });
    const plain = weeklySetsFor({ block, row });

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

describe("where a set's value comes from", () => {
  it("says where a value comes from", () => {
    // arrange
    const block = blockOf();
    const row = rowIn(block, SQUAT);
    const [firstWorking] = workingSetIds(row);
    const typed = weeklySetsFor({
      block,
      row: WeekEditing.withTypedTargets(
        row,
        { week: 2, setId: firstWorking },
        { reps: { min: 8, max: 8 } },
      ),
    });
    const plain = weeklySetsFor({ block, row });
    const added = weeklySetsFor({
      block,
      row: new WeekEditing({ newId: () => "added-set" }).withSetAdded(
        row,
        3,
        plain.context,
      ),
    });
    const custom = weeklySetsFor({
      block,
      row: { ...row, progression: { kind: "custom", text: "Add a rep" } },
    });

    // act
    const texts = [
      descriptionOf(typed, inWeekOf(typed, 2, firstWorking), "reps"),
      descriptionOf(added, inWeekOf(added, 3, "added-set"), "reps"),
      descriptionOf(plain, inWeekOf(plain, 1, firstWorking), "reps"),
      descriptionOf(plain, inWeekOf(plain, 2, warmUpSetId(row)), "weightKg"),
      descriptionOf(custom, inWeekOf(custom, 2, firstWorking), "reps"),
      descriptionOf(plain, inWeekOf(plain, 2, warmUpSetId(row)), "reps"),
      descriptionOf(plain, inWeekOf(plain, 2, firstWorking), "rir"),
    ];

    // assert
    expect(texts).toEqual([
      "Set by you.",
      "Copied when added.",
      "Block default.",
      "Follows the working weight. No weight: the client finds it by RIR.",
      "Same as week 5.",
      "Same as week 5.",
      "Suggested.",
    ]);
  });

  it("adds the held reason on the target it holds, and that the client finds an empty weight by RIR", () => {
    // arrange
    const block = blockOf();
    const held = weeklySetsFor({
      block,
      row: withWorkingWeight(rowIn(block, SQUAT), 30),
    });
    const heldWeek = held.weeks.find((week) =>
      week.sets.some((set) => set.note === "step-too-large"),
    )!;
    const heldSet = heldWeek.sets.find((set) => set.note)!;
    const timedBlock = blockOf({ weeks: 12 });
    const timed = weeklySetsFor({ block: timedBlock, exercise: PLANK });
    const timedWeek = timed.weeks.find((week) =>
      week.sets.some((set) => set.note === "progress-the-variation"),
    )!;
    const timedSet = timedWeek.sets.find((set) => set.note)!;
    const unweighted = weeklySetsFor({ block });
    const [firstWorking] = workingSetIds(rowIn(block, SQUAT));

    // act
    const heldWeight = descriptionOf(
      held,
      inWeekOf(held, heldWeek.week, heldSet.setId),
      "weightKg",
    );
    const heldReps = descriptionOf(
      held,
      inWeekOf(held, heldWeek.week, heldSet.setId),
      "reps",
    );
    const timedReps = descriptionOf(
      timed,
      inWeekOf(timed, timedWeek.week, timedSet.setId),
      "reps",
    );
    const emptyWeight = descriptionOf(
      unweighted,
      inWeekOf(unweighted, 1, firstWorking),
      "weightKg",
    );

    // assert
    expect(heldWeight).toMatch(/ Next step too large · stays at 30 kg\.$/);
    expect(heldReps).not.toContain("Next step too large");
    expect(timedReps).toMatch(/ At \d+ s · progress the variation\.$/);
    expect(emptyWeight).toBe(
      "Block default. No weight: the client finds it by RIR.",
    );
  });
});

describe("the weeks a change to the first week takes back", () => {
  it("chooses the restored weeks the block shows, as plan weeks", () => {
    // arrange
    const block = blockOf();
    const row = twoWorkingSets(block);
    const oneWeek = weeklySetsFor({ block, row: removedIn(row, [3], "set-2") });
    const twoWeeks = weeklySetsFor({
      block,
      row: removedIn(row, [3, 5], "set-2"),
    });

    // act
    const one = restoredPlanWeeks(
      oneWeek,
      WeekEditing.withSetRemoved(oneWeek.row, { week: 1, setId: "set-1" }),
    );
    const two = restoredPlanWeeks(
      twoWeeks,
      WeekEditing.withSetRemoved(twoWeeks.row, { week: 1, setId: "set-1" }),
    );

    // assert
    expect(one).toEqual([7]);
    expect(two).toEqual([7, 9]);
  });

  it("leaves out a restored week beyond the block", () => {
    // arrange
    const block = blockOf();
    const row = twoWorkingSets(block);
    const beyond = weeklySetsFor({ block, row: removedIn(row, [8], "set-2") });
    const both = weeklySetsFor({ block, row: removedIn(row, [3, 8], "set-2") });

    // act
    const beyondWeeks = restoredPlanWeeks(
      beyond,
      WeekEditing.withSetRemoved(beyond.row, { week: 1, setId: "set-1" }),
    );
    const bothWeeks = restoredPlanWeeks(
      both,
      WeekEditing.withSetRemoved(both.row, { week: 1, setId: "set-1" }),
    );

    // assert
    expect(beyondWeeks).toEqual([]);
    expect(bothWeeks).toEqual([7]);
  });

  it("chooses no week when none went back", () => {
    // arrange
    const block = blockOf();
    const row = twoWorkingSets(block);
    const weeklySets = weeklySetsFor({
      block,
      row: removedIn(row, [3], "set-2"),
    });

    // act
    const weeks = restoredPlanWeeks(
      weeklySets,
      WeekEditing.withTypedTargets(
        weeklySets.row,
        { week: 1, setId: "set-1" },
        { weightKg: 60 },
      ),
    );

    // assert
    expect(weeks).toEqual([]);
  });
});
