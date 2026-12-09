import { LANDSCAPE_SAMPLE_VIDEO_PATH } from "~test-support/sample-videos";

import { expect, test } from "../support/fixtures";
import type { SavedExercise } from "../support/exercise-editor-page";
import type { ExerciseFields } from "../support/exercise-requests";
import { storedExerciseVideoIds } from "../support/exercise-video-files";
import { LibraryPanel } from "../support/library-panel";
import { ProgramBuilderPage } from "../support/program-builder-page";
import { SessionCard } from "../support/session-card";
import { CARDIO_EXERCISE, SESSION_LIBRARY } from "../support/session-library";
import { setPhoneViewport, setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const UNKNOWN_EXERCISE_ID = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";
const NOT_AN_EXERCISE_ID = "not-an-exercise";
const NOT_A_VIDEO_REFUSAL =
  "squat-notes.txt is not an .mp4 or .mov — only .mp4 and .mov videos are supported";
const OVER_THE_CAP_REFUSAL = "deadlift-demo.mp4 is larger than 50 MB";
const NO_VIDEO_INSIDE_REFUSAL =
  "squat-demo.mp4 doesn’t contain an MP4 or MOV video.";
const SEEK_TO_SECONDS = 1.2;
const MOVEMENT_PATTERN_LABELS = [
  "Squat",
  "Lunge",
  "Hinge",
  "Horizontal push",
  "Vertical push",
  "Horizontal pull",
  "Vertical pull",
  "Core",
  "Carry",
  "Isolation",
  "Conditioning",
] as const;
const EXERCISE_ROLE_LABELS = [
  "Main compound",
  "Secondary compound",
  "Isolation",
] as const;

function videoIdOf(videoPath: string): string {
  const videoId = videoPath.split("/").pop();

  if (!videoId) throw new Error(`${videoPath} names no video.`);

  return videoId;
}

function hipThrustNamed(name: string): ExerciseFields {
  return {
    name,
    type: "resistance",
    unit: "reps",
    perSide: false,
    primaryMuscles: ["Glutes"],
    secondaryMuscles: ["Hamstrings"],
    equipment: ["Barbell", "Bench"],
    difficulty: "Beginner",
    pattern: "hinge",
    role: "main-compound",
    tags: ["Hypertrophy"],
    cues: "",
  };
}

type GrownLibrarySeed = Pick<
  ExerciseFields,
  | "name"
  | "type"
  | "unit"
  | "tags"
  | "equipment"
  | "primaryMuscles"
  | "pattern"
  | "role"
> & { difficulty: "Beginner" | "Intermediate" | "Advanced" };

const GROWN_LIBRARY: readonly GrownLibrarySeed[] = [
  {
    name: "Back squat",
    type: "resistance",
    unit: "reps",
    tags: ["Strength"],
    equipment: ["Barbell"],
    primaryMuscles: ["Quadriceps", "Glutes"],
    difficulty: "Intermediate",
    pattern: "squat",
    role: "main-compound",
  },
  {
    name: "Box breathing",
    type: "breathing",
    unit: "breaths",
    tags: ["Recovery"],
    equipment: [],
    primaryMuscles: ["Core"],
    difficulty: "Beginner",
    pattern: null,
    role: null,
  },
  {
    name: "Cat cow",
    type: "mobility",
    unit: "time",
    tags: ["Recovery"],
    equipment: ["Mat"],
    primaryMuscles: ["Lower back"],
    difficulty: "Beginner",
    pattern: null,
    role: null,
  },
  {
    name: "Frog pump",
    type: "resistance",
    unit: "reps",
    tags: ["Hypertrophy"],
    equipment: [],
    primaryMuscles: ["Glutes", "Adductors"],
    difficulty: "Intermediate",
    pattern: "hinge",
    role: "isolation",
  },
  {
    name: "Glute bridge",
    type: "resistance",
    unit: "reps",
    tags: ["Hypertrophy"],
    equipment: [],
    primaryMuscles: ["Glutes"],
    difficulty: "Beginner",
    pattern: "hinge",
    role: "secondary-compound",
  },
  {
    name: "Hip flexor stretch",
    type: "stretching",
    unit: "time",
    tags: ["Recovery"],
    equipment: [],
    primaryMuscles: ["Hip flexors"],
    difficulty: "Beginner",
    pattern: null,
    role: null,
  },
  {
    name: "Hip thrust",
    type: "resistance",
    unit: "reps",
    tags: ["Hypertrophy"],
    equipment: ["Barbell", "Bench"],
    primaryMuscles: ["Glutes"],
    difficulty: "Beginner",
    pattern: "hinge",
    role: "main-compound",
  },
  {
    name: "Jump rope",
    type: "cardio",
    unit: "time",
    tags: [],
    equipment: ["Jump rope"],
    primaryMuscles: ["Calves"],
    difficulty: "Beginner",
    pattern: null,
    role: null,
  },
  {
    name: "Pike push-up",
    type: "resistance",
    unit: "reps",
    tags: ["Hypertrophy"],
    equipment: [],
    primaryMuscles: ["Shoulders", "Triceps"],
    difficulty: "Intermediate",
    pattern: "vertical-push",
    role: "secondary-compound",
  },
  {
    name: "Romanian deadlift",
    type: "resistance",
    unit: "reps",
    tags: ["Strength", "Hypertrophy"],
    equipment: ["Barbell"],
    primaryMuscles: ["Hamstrings", "Glutes"],
    difficulty: "Advanced",
    pattern: "hinge",
    role: "main-compound",
  },
  {
    name: "Rowing intervals",
    type: "cardio",
    unit: "time",
    tags: [],
    equipment: ["Rower"],
    primaryMuscles: ["Full body"],
    difficulty: "Intermediate",
    pattern: null,
    role: null,
  },
  {
    name: "Single-leg glute bridge",
    type: "resistance",
    unit: "reps",
    tags: ["Strength", "Hypertrophy"],
    equipment: [],
    primaryMuscles: ["Glutes", "Hamstrings"],
    difficulty: "Advanced",
    pattern: "hinge",
    role: "isolation",
  },
];

const BY_DIFFICULTY_THEN_NAME = [
  "Box breathing",
  "Cat cow",
  "Glute bridge",
  "Hip flexor stretch",
  "Hip thrust",
  "Jump rope",
  "Back squat",
  "Frog pump",
  "Pike push-up",
  "Rowing intervals",
  "Romanian deadlift",
  "Single-leg glute bridge",
] as const;

const BY_HARDEST_FIRST = [...BY_DIFFICULTY_THEN_NAME].reverse();

function grownLibraryTagged(scenarioTag: string): ExerciseFields[] {
  return GROWN_LIBRARY.map((seed) => ({
    ...seed,
    name: `${seed.name} ${scenarioTag}`,
    perSide: false,
    secondaryMuscles: [],
    cues: "",
  }));
}

function namesTagged(
  scenarioTag: string,
  names: readonly string[],
): readonly string[] {
  return names.map((name) => `${name} ${scenarioTag}`);
}

test(
  "the coach reaches her exercise library from the menu, creates an exercise with a demo video, finds it listed, plays the video and edits it",
  { tag: "@critical" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const created: SavedExercise = {
      name: `Glute bridge ${scenarioTag}`,
      type: "Resistance",
      unit: "Time",
      sides: "One side at a time",
      primaryMuscles: ["Glutes"],
      secondaryMuscles: ["Hamstrings", "Core"],
      equipment: ["Mat"],
      difficulty: "Beginner",
      pattern: "Hinge",
      role: "Secondary compound",
      tags: ["Strength"],
      cues: "Squeeze at the top and hold.",
    };
    const edited: SavedExercise = {
      ...created,
      name: `Weighted glute bridge ${scenarioTag}`,
      equipment: ["Mat", "Barbell"],
      difficulty: "Intermediate",
      tags: ["Strength", "Hypertrophy"],
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();

    // act
    await exerciseLibrary.openFromNavigation();

    // assert
    await exerciseLibrary.expectTrainingRightAfterDashboard();

    // act
    await exerciseLibrary.startNewExercise();

    // assert
    await exerciseEditor.expectNewExercise();

    // act
    await exerciseEditor.enter({
      name: created.name,
      unit: created.unit,
      sides: created.sides,
      primaryMuscles: created.primaryMuscles,
      secondaryMuscles: created.secondaryMuscles,
      equipment: created.equipment,
      pattern: created.pattern,
      role: created.role,
      toggledTags: created.tags,
      cues: created.cues,
    });
    await exerciseEditor.attachVideo(LANDSCAPE_SAMPLE_VIDEO_PATH);

    // assert
    await exerciseEditor.expectVideoPreview();

    // act
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: created.name,
      summary: "Resistance · Hinge · Mat",
      tags: created.tags,
      primaryMuscles: created.primaryMuscles,
      difficulty: created.difficulty,
      video: "Attached",
    });

    // act
    const servedStatus = exerciseEditor.servedVideoStatus();
    await exerciseLibrary.edit(created.name);

    // assert
    await exerciseEditor.expectEditing(created);
    await exerciseEditor.expectServedVideo();
    expect(await servedStatus).toBe(206);

    // act
    await exerciseEditor.playVideo();

    // act
    await exerciseEditor.enter({
      name: edited.name,
      equipment: ["Barbell"],
      difficulty: edited.difficulty,
      toggledTags: ["Hypertrophy"],
    });
    await exerciseEditor.saveChanges();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise updated");
    await exerciseLibrary.expectListed({
      name: edited.name,
      summary: "Resistance · Hinge · Mat, Barbell",
      tags: edited.tags,
      primaryMuscles: edited.primaryMuscles,
      difficulty: edited.difficulty,
      video: "Attached",
    });
    await exerciseLibrary.expectNotListed(created.name);

    // act
    await exerciseLibrary.edit(edited.name);

    // assert
    await exerciseEditor.expectEditing(edited);
  },
);

test(
  "the editor shows each problem under its field, announced with the field, and creates nothing until they clear",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const takenName = `Hip thrust ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createAccepted(hipThrustNamed(takenName));

    // act
    await exerciseEditor.openNew();

    // assert
    await exerciseEditor.expectNewExercise();

    // act
    await exerciseEditor.enter({ name: `Lunge ${scenarioTag}` });

    // assert
    await exerciseEditor.expectOnlyProblems({
      "Primary muscles": "Pick at least one primary muscle",
      "Movement pattern": "Choose a movement pattern",
      Role: "Choose a role",
    });

    // act
    await exerciseEditor.enter({ pattern: "Lunge", role: "Main compound" });

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Primary muscles",
      "Pick at least one primary muscle",
    );

    // act
    await exerciseEditor.enter({ type: "Cardio" });

    // assert
    await exerciseEditor.expectNoProblems();
    await exerciseEditor.expectCreateAvailable();

    // act
    await exerciseEditor.enter({ type: "Resistance" });

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Primary muscles",
      "Pick at least one primary muscle",
    );

    // act
    await exerciseEditor.enter({ primaryMuscles: ["Quadriceps"] });

    // assert
    await exerciseEditor.expectNoProblems();
    await exerciseEditor.expectCreateAvailable();

    // act
    await exerciseEditor.enter({ name: "   " });

    // assert
    await exerciseEditor.expectOnlyProblem("Name", "Give the exercise a name");

    // act
    await exerciseEditor.enter({ name: "n".repeat(81) });

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Name",
      "Keep the name to 80 characters",
    );

    // act
    await exerciseEditor.enter({ name: `  ${"n".repeat(80)}  ` });

    // assert
    await exerciseEditor.expectNoProblems();

    // act
    await exerciseEditor.enter({ name: `  ${takenName.toUpperCase()} ` });

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Name",
      "An exercise with this name already exists",
    );

    // act
    await exerciseEditor.enter({
      name: `Lunge ${scenarioTag}`,
      cues: "c".repeat(1_001),
    });

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Form cues",
      "Keep the form cues to 1,000 characters",
    );

    // act
    await exerciseEditor.enter({ cues: "c".repeat(1_000) });

    // assert
    await exerciseEditor.expectNoProblems();
    await exerciseEditor.expectCreateAvailable();
  },
);

test(
  "a name taken while the editor is open is shown on the name field and her entries stay",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const entered: SavedExercise = {
      name: `Bulgarian split squat ${scenarioTag}`,
      type: "Resistance",
      unit: "Reps",
      sides: "One side at a time",
      primaryMuscles: ["Quadriceps", "Glutes"],
      secondaryMuscles: ["Adductors"],
      equipment: ["Dumbbells", "Bench"],
      difficulty: "Advanced",
      pattern: "Lunge",
      role: "Main compound",
      tags: ["Strength"],
      cues: "Front shin stays vertical.",
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      name: entered.name,
      sides: entered.sides,
      primaryMuscles: entered.primaryMuscles,
      secondaryMuscles: entered.secondaryMuscles,
      equipment: entered.equipment,
      pattern: entered.pattern,
      role: entered.role,
      difficulty: entered.difficulty,
      toggledTags: entered.tags,
      cues: entered.cues,
    });
    await exerciseRequests.createAccepted(
      hipThrustNamed(` ${entered.name.toLowerCase()}`),
    );

    // act
    await exerciseEditor.create();

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Name",
      "An exercise with this name already exists",
    );
    await exerciseEditor.expectFocusOn("Name");
    await exerciseEditor.expectStillNew();
    await exerciseEditor.expectEntries(entered);

    // act
    await exerciseEditor.enter({ name: `${entered.name} (heavy)` });
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: `${entered.name} (heavy)`,
      summary: "Resistance · Lunge · Dumbbells, Bench",
      tags: entered.tags,
      primaryMuscles: entered.primaryMuscles,
      difficulty: entered.difficulty,
    });
  },
);

test(
  "the unit offers only what the type allows, keeps a unit she picked and otherwise follows the type's default",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const pickedTime = `Wall sit ${scenarioTag}`;
    const defaultReps = `Squat ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createAccepted({
      ...hipThrustNamed(pickedTime),
      unit: "time",
    });
    await exerciseRequests.createAccepted(hipThrustNamed(defaultReps));
    await exerciseEditor.openNew();

    for (const [type, units] of [
      ["Resistance", ["Reps", "Time", "Distance"]],
      ["Cardio", ["Time", "Distance"]],
      ["Mobility", ["Time", "Reps"]],
      ["Stretching", ["Time"]],
      ["Breathing", ["Breaths", "Time"]],
    ] as const) {
      // act
      await exerciseEditor.enter({ type });

      // assert
      await exerciseEditor.expectUnit(units[0]);
      await exerciseEditor.expectUnitChoices(units);
    }

    // act
    await exerciseEditor.enter({ type: "Resistance" });
    await exerciseEditor.enter({ type: "Mobility" });

    // assert
    await exerciseEditor.expectUnit("Time");

    // act
    await exerciseEditor.enter({ type: "Resistance" });

    // assert
    await exerciseEditor.expectUnit("Reps");

    // act
    await exerciseEditor.enter({ unit: "Time" });
    await exerciseEditor.enter({ type: "Cardio" });

    // assert
    await exerciseEditor.expectUnit("Time");

    // act
    await exerciseEditor.enter({ type: "Breathing" });

    // assert
    await exerciseEditor.expectUnit("Time");

    // act
    await exerciseEditor.enter({ type: "Cardio", unit: "Distance" });
    await exerciseEditor.enter({ type: "Mobility" });

    // assert
    await exerciseEditor.expectUnit("Time");

    // act
    await exerciseLibrary.open();
    await exerciseLibrary.edit(pickedTime);
    await exerciseEditor.enter({ type: "Breathing" });

    // assert
    await exerciseEditor.expectUnit("Time");

    // act
    await exerciseLibrary.open();
    await exerciseLibrary.edit(defaultReps);
    await exerciseEditor.enter({ type: "Mobility" });

    // assert
    await exerciseEditor.expectUnit("Time");
  },
);

test(
  "a resistance exercise asks for a movement pattern and a role right after Equipment, other types ask for neither, and a chosen pattern outlasts a change of type",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    page,
    provisionCoach,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();

    // act
    await exerciseEditor.openNew();

    // assert
    await exerciseEditor.expectPatternAndRole({ pattern: null, role: null });
    await exerciseEditor.expectPatternAndRoleRightAfterEquipment();
    await exerciseEditor.expectPatternChoices(MOVEMENT_PATTERN_LABELS);
    await exerciseEditor.expectRoleChoices(EXERCISE_ROLE_LABELS);

    // act
    await exerciseEditor.enter({ pattern: "Vertical pull" });

    // assert
    await exerciseEditor.expectPatternAndRole({
      pattern: "Vertical pull",
      role: null,
    });

    for (const type of ["Cardio", "Mobility", "Stretching", "Breathing"]) {
      // act
      await exerciseEditor.enter({ type });

      // assert
      await exerciseEditor.expectNoPatternOrRole();
    }

    // act
    await exerciseEditor.enter({ type: "Resistance" });

    // assert
    await exerciseEditor.expectPatternAndRole({
      pattern: "Vertical pull",
      role: null,
    });
    await exerciseEditor.expectPatternAndRoleRightAfterEquipment();
  },
);

test(
  "a resistance exercise shows the movement pattern and role problems at their fields, is created only once both are chosen, and is listed with its pattern",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const name = `Farmer carry ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();

    // act
    await exerciseEditor.enter({
      name,
      primaryMuscles: ["Forearms"],
      equipment: ["Kettlebell"],
    });

    // assert
    await exerciseEditor.expectOnlyProblems({
      "Movement pattern": "Choose a movement pattern",
      Role: "Choose a role",
    });

    // act
    await exerciseEditor.enter({ pattern: "Carry" });

    // assert
    await exerciseEditor.expectOnlyProblem("Role", "Choose a role");

    // act
    await exerciseEditor.enter({ role: "Main compound" });

    // assert
    await exerciseEditor.expectNoProblems();
    await exerciseEditor.expectCreateAvailable();

    // act
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name,
      summary: "Resistance · Carry · Kettlebell",
      tags: [],
      primaryMuscles: ["Forearms"],
      difficulty: "Beginner",
    });
  },
);

test(
  "a resistance exercise created by keyboard keeps its movement pattern and role through a reload, and saved as another type it drops them",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const created: SavedExercise = {
      name: `Single-arm row ${scenarioTag}`,
      type: "Resistance",
      unit: "Reps",
      sides: "One side at a time",
      primaryMuscles: ["Lats"],
      secondaryMuscles: [],
      equipment: ["Dumbbells", "Bench"],
      difficulty: "Intermediate",
      pattern: "Horizontal pull",
      role: "Secondary compound",
      tags: ["Hypertrophy"],
      cues: "Pull the elbow to the hip.",
    };
    const retyped: SavedExercise = {
      ...created,
      type: "Mobility",
      pattern: null,
      role: null,
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();

    // act
    await exerciseEditor.createWithKeyboard(created);

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: created.name,
      summary: "Resistance · Horizontal pull · Dumbbells, Bench",
      tags: created.tags,
      primaryMuscles: created.primaryMuscles,
      difficulty: created.difficulty,
    });

    // act
    await exerciseLibrary.edit(created.name);
    await exerciseEditor.reload();

    // assert
    await exerciseEditor.expectEditing(created);

    // act
    await exerciseEditor.enter({ type: retyped.type, unit: retyped.unit });
    await exerciseEditor.saveChanges();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise updated");
    await exerciseLibrary.expectListed({
      name: created.name,
      summary: "Mobility · Dumbbells, Bench",
      tags: created.tags,
      primaryMuscles: created.primaryMuscles,
      difficulty: created.difficulty,
    });

    // act
    await exerciseLibrary.edit(created.name);

    // assert
    await exerciseEditor.expectEditing(retyped);

    // act
    await exerciseEditor.enter({ type: "Resistance" });

    // assert
    await exerciseEditor.expectPatternAndRole({ pattern: null, role: null });
  },
);

test(
  "on a phone the coach changes a resistance exercise's movement pattern and role by keyboard from its row menu, and they outlast a reload",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const saved = hipThrustNamed(`Good morning ${scenarioTag}`);
    const changed: SavedExercise = {
      name: saved.name,
      type: "Resistance",
      unit: "Reps",
      sides: "Both sides together",
      primaryMuscles: saved.primaryMuscles,
      secondaryMuscles: saved.secondaryMuscles,
      equipment: saved.equipment,
      difficulty: saved.difficulty,
      pattern: "Core",
      role: "Isolation",
      tags: saved.tags,
      cues: saved.cues,
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createAccepted(saved);
    await setPhoneViewport(page);
    await exerciseLibrary.open();
    await exerciseLibrary.edit(saved.name);

    // act
    await exerciseEditor.choosePatternAndRoleWithKeyboard(changed);

    // assert
    await exerciseEditor.expectEntries(changed);
    await exerciseEditor.expectFits();

    // act
    await exerciseEditor.saveChanges();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise updated");
    await exerciseLibrary.expectListed({
      name: changed.name,
      summary: "Resistance · Core · Barbell, Bench",
      tags: changed.tags,
      primaryMuscles: changed.primaryMuscles,
      difficulty: changed.difficulty,
    });

    // act
    await exerciseLibrary.edit(changed.name);
    await exerciseEditor.reload();

    // assert
    await exerciseEditor.expectEditing(changed);
  },
);

test(
  "the coach tags an exercise Conditioning and the library's Tags filter narrows to it",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const swing: SavedExercise = {
      name: `Kettlebell swing ${scenarioTag}`,
      type: "Resistance",
      unit: "Reps",
      sides: "Both sides together",
      primaryMuscles: ["Glutes"],
      secondaryMuscles: ["Hamstrings"],
      equipment: ["Kettlebell"],
      difficulty: "Intermediate",
      pattern: "Conditioning",
      role: "Main compound",
      tags: ["Conditioning"],
      cues: "Snap the hips, let the bell float.",
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createAccepted(
      hipThrustNamed(`Hip thrust ${scenarioTag}`),
    );
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      name: swing.name,
      primaryMuscles: swing.primaryMuscles,
      secondaryMuscles: swing.secondaryMuscles,
      equipment: swing.equipment,
      pattern: swing.pattern,
      role: swing.role,
      difficulty: swing.difficulty,
      toggledTags: swing.tags,
      cues: swing.cues,
    });

    // act
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: swing.name,
      summary: "Resistance · Conditioning · Kettlebell",
      tags: swing.tags,
      primaryMuscles: swing.primaryMuscles,
      difficulty: swing.difficulty,
    });
    await exerciseLibrary.expectOptionCounts("Tags", {
      Strength: 0,
      Hypertrophy: 1,
      Recovery: 0,
      Conditioning: 1,
    });

    // act
    await exerciseLibrary.toggleTag("Conditioning");

    // assert
    await exerciseLibrary.expectAddressParams({ tags: "Conditioning" });
    await exerciseLibrary.expectListedNamesExactly([swing.name]);

    // act
    await exerciseLibrary.edit(swing.name);

    // assert
    await exerciseEditor.expectEditing(swing);
  },
);

test(
  "a muscle made primary leaves the secondary muscles, which offer only muscles that aren't primary",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    page,
    provisionCoach,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      primaryMuscles: ["Glutes"],
      secondaryMuscles: ["Hamstrings", "Core"],
    });

    // assert
    await exerciseEditor.expectSecondaryChoicesWithout(["Glutes"]);

    // act
    await exerciseEditor.enter({ primaryMuscles: ["Hamstrings"] });

    // assert
    await exerciseEditor.expectEntries({
      name: "",
      type: "Resistance",
      unit: "Reps",
      sides: "Both sides together",
      primaryMuscles: ["Glutes", "Hamstrings"],
      secondaryMuscles: ["Core"],
      equipment: [],
      difficulty: "Beginner",
      pattern: null,
      role: null,
      tags: [],
      cues: "",
    });
    await exerciseEditor.expectSecondaryChoicesWithout([
      "Glutes",
      "Hamstrings",
    ]);
  },
);

test(
  "the coach creates an exercise by keyboard alone and finds it listed A to Z",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const later = `Calf raise ${scenarioTag}`;
    const created: SavedExercise = {
      name: `ab wheel ${scenarioTag}`,
      type: "Mobility",
      unit: "Reps",
      sides: "One side at a time",
      primaryMuscles: ["Core"],
      secondaryMuscles: ["Lats"],
      equipment: ["Mat"],
      difficulty: "Intermediate",
      pattern: null,
      role: null,
      tags: ["Strength", "Recovery"],
      cues: "Ribs down, roll out slowly.",
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createAccepted(hipThrustNamed(later));
    await exerciseLibrary.open();

    // act
    await exerciseLibrary.startNewExerciseWithKeyboard();

    // assert
    await exerciseEditor.expectNewExercise();

    // act
    await exerciseEditor.createWithKeyboard(created);

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: created.name,
      summary: "Mobility · Mat",
      tags: created.tags,
      primaryMuscles: created.primaryMuscles,
      difficulty: created.difficulty,
    });
    await exerciseLibrary.expectListedInOrder([created.name, later]);
  },
);

test(
  "Training sits right after Dashboard in the coach's phone menu and opens the library",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseLibrary,
    page,
    provisionCoach,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await setPhoneViewport(page);

    // act
    await exerciseLibrary.openPhoneMenu();

    // assert
    await exerciseLibrary.expectPhoneMenuTrainingRightAfterDashboard();

    // act
    await exerciseLibrary.openFromPhoneMenu();

    // assert
    await exerciseLibrary.expectOpen();
  },
);

test(
  "an unknown exercise returns the coach to the library",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    page,
    provisionCoach,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();

    for (const exerciseId of [UNKNOWN_EXERCISE_ID, NOT_AN_EXERCISE_ID]) {
      // act
      await exerciseEditor.open(exerciseId);

      // assert
      await exerciseLibrary.expectOpen();
    }
  },
);

test(
  "Cancel and the back link return to the library without saving",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const saved = `Step up ${scenarioTag}`;
    const discarded = `Box step up ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createAccepted(hipThrustNamed(saved));
    await exerciseLibrary.open();
    await exerciseLibrary.edit(saved);
    await exerciseEditor.enter({ name: discarded, difficulty: "Advanced" });

    // act
    await exerciseEditor.cancel();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectNotListed(discarded);

    // act
    await exerciseLibrary.edit(saved);
    await exerciseEditor.enter({ name: discarded, difficulty: "Advanced" });
    await exerciseEditor.goBack();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectNotListed(discarded);
    await exerciseLibrary.expectListed({
      name: saved,
      summary: "Resistance · Hinge · Barbell, Bench",
      tags: ["Hypertrophy"],
      primaryMuscles: ["Glutes"],
      difficulty: "Beginner",
    });

    // act
    await exerciseLibrary.startNewExercise();
    await exerciseEditor.enter({ name: discarded, primaryMuscles: ["Glutes"] });
    await exerciseEditor.cancel();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectNotListed(discarded);
  },
);

test(
  "a signed-out visitor and a signed-in client are refused the library, the editor and every exercise endpoint",
  { tag: "@completeness" },
  async ({
    slotStorage,
    accountPortal,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionAccount,
    provisionCoach,
    publicNav,
    scenarioTag,
    signIn,
    signInAsCoach,
    visitorExerciseRequests,
  }) => {
    // arrange
    const kept = hipThrustNamed(`Good morning ${scenarioTag}`);
    await provisionCoach();
    await provisionAccount("CLIENT");
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createAccepted(kept);
    await exerciseLibrary.open();
    await exerciseLibrary.edit(kept.name);
    const exerciseId = await exerciseEditor.exerciseId();
    await page.goto("/");
    await publicNav.signOut();

    // act
    const visitorStatuses = [
      (
        await visitorExerciseRequests.create(
          hipThrustNamed(`Visitor ${scenarioTag}`),
        )
      ).status,
      (
        await visitorExerciseRequests.edit(
          exerciseId,
          hipThrustNamed("Visitor"),
        )
      ).status,
      (await visitorExerciseRequests.archive(exerciseId)).status,
      (await visitorExerciseRequests.restore(exerciseId)).status,
      (await visitorExerciseRequests.remove(exerciseId)).status,
    ];

    // assert
    expect(visitorStatuses).toEqual([401, 401, 401, 401, 401]);

    for (const open of [
      () => exerciseLibrary.open(),
      () => exerciseEditor.openNew(),
      () => exerciseEditor.open(exerciseId),
    ]) {
      // act
      await open();

      // assert
      await accountPortal.expectEmailStepVisible();
    }

    // arrange
    await page.goto("/store");
    await signIn();

    for (const open of [
      () => exerciseLibrary.open(),
      () => exerciseEditor.openNew(),
      () => exerciseEditor.open(exerciseId),
    ]) {
      // act
      await open();

      // assert
      await exerciseLibrary.expectRefused();
    }

    // act
    const clientStatuses = [
      (await exerciseRequests.create(hipThrustNamed(`Client ${scenarioTag}`)))
        .status,
      (await exerciseRequests.edit(exerciseId, hipThrustNamed("Client")))
        .status,
      (await exerciseRequests.archive(exerciseId)).status,
      (await exerciseRequests.restore(exerciseId)).status,
      (await exerciseRequests.remove(exerciseId)).status,
    ];

    // assert
    expect(clientStatuses).toEqual([403, 403, 403, 403, 403]);
  },
);

test(
  "the demo video field takes a video by drop or browse and refuses a non-video or one over 50 MB on the spot, keeping what was there",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseVideoSamples,
    page,
    provisionCoach,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();

    // assert
    await exerciseEditor.expectVideoGuidance();
    await exerciseEditor.expectNoVideo();

    // act
    await exerciseEditor.chooseVideo(exerciseVideoSamples.notAVideo());

    // assert
    await exerciseEditor.expectVideoRefused(NOT_A_VIDEO_REFUSAL);
    await exerciseEditor.expectNoVideo();

    // act
    await exerciseEditor.chooseVideo(exerciseVideoSamples.overTheCap());

    // assert
    await exerciseEditor.expectVideoRefused(OVER_THE_CAP_REFUSAL);
    await exerciseEditor.expectNoVideo();

    // act
    await exerciseEditor.dropVideo(exerciseVideoSamples.notAVideo());

    // assert
    await exerciseEditor.expectVideoRefused(NOT_A_VIDEO_REFUSAL);
    await exerciseEditor.expectNoVideo();

    // act
    await exerciseEditor.dropVideo(exerciseVideoSamples.landscape);

    // assert
    await exerciseEditor.expectChosenVideoPreview();
    await exerciseEditor.expectNoVideoProblem();

    // act
    await exerciseEditor.replaceVideo(exerciseVideoSamples.notAVideo());

    // assert
    await exerciseEditor.expectVideoRefused(NOT_A_VIDEO_REFUSAL);
    await exerciseEditor.expectChosenVideoPreview();

    // act
    await exerciseEditor.replaceVideo(exerciseVideoSamples.overTheCap());

    // assert
    await exerciseEditor.expectVideoRefused(OVER_THE_CAP_REFUSAL);
    await exerciseEditor.expectChosenVideoPreview();

    // act
    await exerciseEditor.replaceVideo(exerciseVideoSamples.portrait);

    // assert
    await exerciseEditor.expectChosenVideoPreview();
    await exerciseEditor.expectNoVideoProblem();

    // act
    await exerciseEditor.removeVideo();

    // assert
    await exerciseEditor.expectNoVideo();
    await exerciseEditor.expectNoVideoProblem();
  },
);

test(
  "Cancel and the back link discard a chosen, replaced or removed video",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const saved = hipThrustNamed(`Kickback ${scenarioTag}`);
    const discarded = `Cable kickback ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createWithVideo(
      saved,
      exerciseVideoSamples.landscape,
    );
    await exerciseLibrary.open();
    await exerciseLibrary.edit(saved.name);
    const savedVideo = await exerciseEditor.servedVideoPath();
    await exerciseEditor.replaceVideo(exerciseVideoSamples.portrait);
    await exerciseEditor.expectChosenVideoPreview();

    // act
    await exerciseEditor.cancel();
    await exerciseLibrary.edit(saved.name);

    // assert
    expect(await exerciseEditor.servedVideoPath()).toBe(savedVideo);

    // act
    await exerciseEditor.removeVideo();
    await exerciseEditor.expectNoVideo();
    await exerciseEditor.goBack();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectListed({
      name: saved.name,
      summary: "Resistance · Hinge · Barbell, Bench",
      tags: saved.tags,
      primaryMuscles: saved.primaryMuscles,
      difficulty: saved.difficulty,
      video: "Attached",
    });

    // act
    await exerciseLibrary.edit(saved.name);

    // assert
    expect(await exerciseEditor.servedVideoPath()).toBe(savedVideo);

    // arrange
    const storedBefore = storedExerciseVideoIds(slotStorage.exerciseVideos);
    await exerciseLibrary.open();
    await exerciseLibrary.startNewExercise();
    await exerciseEditor.enter({ name: discarded, primaryMuscles: ["Glutes"] });
    await exerciseEditor.chooseVideo(exerciseVideoSamples.landscape);
    await exerciseEditor.expectChosenVideoPreview();

    // act
    await exerciseEditor.cancel();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectNotListed(discarded);
    expect(storedExerciseVideoIds(slotStorage.exerciseVideos)).toEqual(
      storedBefore,
    );
  },
);

test(
  "a file that only looks like a video is refused on save on the video field and her entries and choice stay",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const entered: SavedExercise = {
      name: `Goblet squat ${scenarioTag}`,
      type: "Resistance",
      unit: "Reps",
      sides: "Both sides together",
      primaryMuscles: ["Quadriceps"],
      secondaryMuscles: ["Glutes"],
      equipment: ["Dumbbells"],
      difficulty: "Intermediate",
      pattern: "Squat",
      role: "Secondary compound",
      tags: ["Strength"],
      cues: "Elbows inside the knees.",
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      name: entered.name,
      primaryMuscles: entered.primaryMuscles,
      secondaryMuscles: entered.secondaryMuscles,
      equipment: entered.equipment,
      pattern: entered.pattern,
      role: entered.role,
      difficulty: entered.difficulty,
      toggledTags: entered.tags,
      cues: entered.cues,
    });
    await exerciseEditor.chooseVideo(exerciseVideoSamples.textNamedAsVideo());
    await exerciseEditor.expectNoVideoProblem();
    const storedBefore = storedExerciseVideoIds(slotStorage.exerciseVideos);

    // act
    await exerciseEditor.create();

    // assert
    await exerciseEditor.expectVideoRefused(NO_VIDEO_INSIDE_REFUSAL);
    await exerciseEditor.expectChosenVideoPreview();
    await exerciseEditor.expectFocusOnReplaceVideo();
    await exerciseEditor.expectStillNew();
    await exerciseEditor.expectEntries(entered);
    expect(storedExerciseVideoIds(slotStorage.exerciseVideos)).toEqual(
      storedBefore,
    );

    // act
    await exerciseEditor.replaceVideo(exerciseVideoSamples.landscape);
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: entered.name,
      summary: "Resistance · Squat · Dumbbells",
      tags: entered.tags,
      primaryMuscles: entered.primaryMuscles,
      difficulty: entered.difficulty,
      video: "Attached",
    });
  },
);

test(
  "a name taken on a save with a video is shown on the name field and keeps the chosen video",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const name = `Single-leg deadlift ${scenarioTag}`;
    const renamed = `Banded single-leg deadlift ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      name,
      primaryMuscles: ["Hamstrings"],
      pattern: "Hinge",
      role: "Main compound",
    });
    await exerciseEditor.chooseVideo(exerciseVideoSamples.landscape);
    await exerciseRequests.createAccepted(hipThrustNamed(name));
    const storedBefore = storedExerciseVideoIds(slotStorage.exerciseVideos);

    // act
    await exerciseEditor.create();

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Name",
      "An exercise with this name already exists",
    );
    await exerciseEditor.expectStillNew();
    await exerciseEditor.expectChosenVideoPreview();
    await exerciseEditor.expectNoVideoProblem();
    expect(storedExerciseVideoIds(slotStorage.exerciseVideos)).toEqual(
      storedBefore,
    );

    // act
    await exerciseEditor.enter({ name: renamed });
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectListed({
      name: renamed,
      summary: "Resistance · Hinge · No equipment",
      tags: [],
      primaryMuscles: ["Hamstrings"],
      difficulty: "Beginner",
      video: "Attached",
    });
  },
);

test(
  "the save uploads the video with its progress announced, refuses a second submit and finishes up before it lands",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const name = `Hip thrust hold ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      name,
      primaryMuscles: ["Glutes"],
      pattern: "Hinge",
      role: "Isolation",
    });
    await exerciseEditor.chooseVideo(exerciseVideoSamples.slowToUpload());
    const saves = exerciseEditor.countSaves();
    await exerciseEditor.recordUploadMessages();
    const restoreUploads = await exerciseEditor.slowUploadsDown();

    // act
    await exerciseEditor.create();

    // assert
    await exerciseEditor.expectUploading();
    await exerciseEditor.expectUploadAdvancing();

    // act
    await exerciseEditor.submitAgainWhileSaving();
    await exerciseEditor.waitForUploadToLand();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    expect(saves()).toBe(1);
    await exerciseEditor.expectUploadAnnouncedThenFinishedUp();
    await restoreUploads();
  },
);

test(
  "a failed upload tells her so, keeps her entries and the video, and Try again saves them",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const entered: SavedExercise = {
      name: `Reverse lunge ${scenarioTag}`,
      type: "Resistance",
      unit: "Reps",
      sides: "One side at a time",
      primaryMuscles: ["Glutes"],
      secondaryMuscles: ["Quadriceps"],
      equipment: ["Dumbbells"],
      difficulty: "Beginner",
      pattern: "Lunge",
      role: "Secondary compound",
      tags: ["Hypertrophy"],
      cues: "Step long, knee kisses the floor.",
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      name: entered.name,
      sides: entered.sides,
      primaryMuscles: entered.primaryMuscles,
      secondaryMuscles: entered.secondaryMuscles,
      equipment: entered.equipment,
      pattern: entered.pattern,
      role: entered.role,
      toggledTags: entered.tags,
      cues: entered.cues,
    });
    await exerciseEditor.chooseVideo(exerciseVideoSamples.landscape);
    await exerciseEditor.failNextSave();

    // act
    await exerciseEditor.create();

    // assert
    await exerciseEditor.expectUploadFailed();
    await exerciseEditor.expectStillNew();
    await exerciseEditor.expectEntries(entered);

    // act
    await exerciseEditor.retryUpload();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: entered.name,
      summary: "Resistance · Lunge · Dumbbells",
      tags: entered.tags,
      primaryMuscles: entered.primaryMuscles,
      difficulty: entered.difficulty,
      video: "Attached",
    });
  },
);

test(
  "replacing or removing a saved video keeps only what she saved and deletes the file it replaced",
  { tag: "@completeness" },
  async ({
    slotStorage,
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const saved = hipThrustNamed(`Frog pump ${scenarioTag}`);
    const listed = {
      name: saved.name,
      summary: "Resistance · Hinge · Barbell, Bench",
      tags: saved.tags,
      primaryMuscles: saved.primaryMuscles,
      difficulty: saved.difficulty,
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createWithVideo(
      saved,
      exerciseVideoSamples.landscape,
    );
    await exerciseLibrary.open();
    await exerciseLibrary.edit(saved.name);
    const firstVideo = await exerciseEditor.servedVideoPath();

    // act
    await exerciseEditor.replaceVideo(exerciseVideoSamples.portrait);
    await exerciseEditor.saveChanges();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectListed({ ...listed, video: "Attached" });

    // act
    await exerciseLibrary.edit(saved.name);
    const secondVideo = await exerciseEditor.servedVideoPath();

    // assert
    expect(secondVideo).not.toBe(firstVideo);
    await exerciseEditor.expectVideoShownWhole();
    expect(storedExerciseVideoIds(slotStorage.exerciseVideos)).toContain(
      videoIdOf(secondVideo),
    );
    expect(storedExerciseVideoIds(slotStorage.exerciseVideos)).not.toContain(
      videoIdOf(firstVideo),
    );
    expect((await exerciseRequests.openVideo(firstVideo)).status).toBe(404);

    // act
    await exerciseEditor.removeVideo();
    await exerciseEditor.saveChanges();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectListed({ ...listed, video: "—" });

    // act
    await exerciseLibrary.edit(saved.name);

    // assert
    await exerciseEditor.expectNoVideo();
    expect(storedExerciseVideoIds(slotStorage.exerciseVideos)).not.toContain(
      videoIdOf(secondVideo),
    );
    expect((await exerciseRequests.openVideo(secondVideo)).status).toBe(404);
  },
);

test(
  "a saved video plays from the server with seeking, and Replace and Remove leave the player's controls clear on desktop and phone",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const saved = hipThrustNamed(`Banded walk ${scenarioTag}`);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createWithVideo(
      saved,
      exerciseVideoSamples.portrait,
    );
    await exerciseLibrary.open();

    // act
    await exerciseLibrary.edit(saved.name);

    // assert
    await exerciseEditor.expectServedVideo();
    await exerciseEditor.expectVideoShownWhole();
    await exerciseEditor.expectPlayerControlsUncovered();

    // act
    await exerciseEditor.seekVideoTo(SEEK_TO_SECONDS);
    await exerciseEditor.playVideoFromControls();

    // act
    await setPhoneViewport(page);

    // assert
    await exerciseEditor.expectVideoShownWhole();
    await exerciseEditor.expectPlayerControlsUncovered();
  },
);

test(
  "the save endpoint judges an uploaded video by its content and size, and the served video answers byte ranges",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const saved = hipThrustNamed(`Sumo deadlift ${scenarioTag}`);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();

    // act
    const refusals = [
      await exerciseRequests.createWithVideo(
        hipThrustNamed(`Disguised ${scenarioTag}`),
        exerciseVideoSamples.textNamedAsVideo(),
      ),
      await exerciseRequests.createWithVideo(
        hipThrustNamed(`Over the cap ${scenarioTag}`),
        exerciseVideoSamples.overTheCap(),
      ),
      await exerciseRequests.createWithVideo(
        hipThrustNamed(`Over the request cap ${scenarioTag}`),
        exerciseVideoSamples.overTheRequestCap(),
      ),
    ];

    // assert
    expect(refusals).toEqual([
      { status: 422, body: { problems: { video: "unsupported" } } },
      { status: 422, body: { problems: { video: "too-large" } } },
      { status: 413, body: { problems: { video: "too-large" } } },
    ]);

    // act
    const created = await exerciseRequests.createWithVideoUnder(
      "Multipart/Form-Data",
      { fields: saved, video: exerciseVideoSamples.landscape },
    );

    // assert
    expect(created.status).toBe(200);

    // act
    await exerciseLibrary.open();
    await exerciseLibrary.edit(saved.name);
    const videoPath = await exerciseEditor.servedVideoPath();
    const [whole, head, tail, beyond] = [
      await exerciseRequests.openVideo(videoPath),
      await exerciseRequests.openVideo(videoPath, "bytes=0-99"),
      await exerciseRequests.openVideo(videoPath, "bytes=-100"),
      await exerciseRequests.openVideo(videoPath, "bytes=99999999-"),
    ];
    const size = whole.byteCount;

    // assert
    expect(whole).toMatchObject({
      status: 200,
      headers: {
        "accept-ranges": "bytes",
        "content-type": "video/mp4",
        "x-content-type-options": "nosniff",
      },
    });
    expect(head).toMatchObject({
      status: 206,
      byteCount: 100,
      headers: { "content-range": `bytes 0-99/${size}` },
    });
    expect(tail).toMatchObject({
      status: 206,
      byteCount: 100,
      headers: { "content-range": `bytes ${size - 100}-${size - 1}/${size}` },
    });
    expect(beyond).toMatchObject({
      status: 416,
      headers: { "content-range": `bytes */${size}` },
    });
  },
);

test(
  "a signed-out visitor and a signed-in client can neither play an exercise's demo video nor upload one",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    exerciseVideoSamples,
    page,
    provisionAccount,
    provisionCoach,
    publicNav,
    scenarioTag,
    signIn,
    signInAsCoach,
    visitorExerciseRequests,
  }) => {
    // arrange
    const kept = hipThrustNamed(`Nordic curl ${scenarioTag}`);
    const video = exerciseVideoSamples.landscape;
    await provisionCoach();
    await provisionAccount("CLIENT");
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createWithVideo(kept, video);
    await exerciseLibrary.open();
    await exerciseLibrary.edit(kept.name);
    const exerciseId = await exerciseEditor.exerciseId();
    const videoPath = await exerciseEditor.servedVideoPath();
    expect((await exerciseRequests.openVideo(videoPath)).status).toBe(200);
    await page.goto("/");
    await publicNav.signOut();

    // act
    const visitorStatuses = [
      (await visitorExerciseRequests.openVideo(videoPath)).status,
      (await visitorExerciseRequests.openVideo(videoPath, "bytes=0-99")).status,
      (
        await visitorExerciseRequests.createWithVideo(
          hipThrustNamed(`Visitor ${scenarioTag}`),
          video,
        )
      ).status,
      (
        await visitorExerciseRequests.editWithVideo(exerciseId, {
          fields: kept,
          video,
        })
      ).status,
    ];

    // assert
    expect(visitorStatuses).toEqual([404, 404, 401, 401]);

    // arrange
    await page.goto("/store");
    await signIn();

    // act
    const clientStatuses = [
      (await exerciseRequests.openVideo(videoPath)).status,
      (await exerciseRequests.openVideo(videoPath, "bytes=0-99")).status,
      (
        await exerciseRequests.createWithVideo(
          hipThrustNamed(`Client ${scenarioTag}`),
          video,
        )
      ).status,
      (
        await exerciseRequests.editWithVideo(exerciseId, {
          fields: kept,
          video,
        })
      ).status,
    ];

    // assert
    expect(clientStatuses).toEqual([404, 404, 403, 403]);
  },
);

test(
  "the coach chooses, replaces, removes and plays a demo video by keyboard alone, with every refusal announced on the field",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseVideoSamples,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const created: SavedExercise = {
      name: `Dead bug ${scenarioTag}`,
      type: "Mobility",
      unit: "Reps",
      sides: "One side at a time",
      primaryMuscles: ["Core"],
      secondaryMuscles: [],
      equipment: ["Mat"],
      difficulty: "Beginner",
      pattern: null,
      role: null,
      tags: ["Recovery"],
      cues: "Low back stays on the mat.",
    };
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseEditor.openNew();

    // act
    await exerciseEditor.chooseVideoWithKeyboard(
      exerciseVideoSamples.notAVideo(),
    );

    // assert
    await exerciseEditor.expectVideoRefused(NOT_A_VIDEO_REFUSAL);

    // act
    await exerciseEditor.chooseVideoWithKeyboard(
      exerciseVideoSamples.landscape,
    );

    // assert
    await exerciseEditor.expectChosenVideoPreview();
    await exerciseEditor.expectFocusOnReplaceVideo();
    await exerciseEditor.expectNoVideoProblem();

    // act
    await exerciseEditor.playVideoWithKeyboard();
    await exerciseEditor.replaceVideoWithKeyboard(
      exerciseVideoSamples.notAVideo(),
    );

    // assert
    await exerciseEditor.expectVideoRefused(NOT_A_VIDEO_REFUSAL);
    await exerciseEditor.expectChosenVideoPreview();

    // act
    await exerciseEditor.replaceVideoWithKeyboard(
      exerciseVideoSamples.portrait,
    );

    // assert
    await exerciseEditor.expectChosenVideoPreview();
    await exerciseEditor.expectNoVideoProblem();

    // act
    await exerciseEditor.removeVideoWithKeyboard();

    // assert
    await exerciseEditor.expectNoVideo();
    await exerciseEditor.expectFocusOnVideoDropzone();

    // act
    await exerciseEditor.chooseVideoWithKeyboard(
      exerciseVideoSamples.landscape,
    );
    await exerciseEditor.createWithKeyboard(created);

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListed({
      name: created.name,
      summary: "Mobility · Mat",
      tags: created.tags,
      primaryMuscles: created.primaryMuscles,
      difficulty: created.difficulty,
      video: "Attached",
    });
  },
);

test(
  "the coach narrows, searches, sorts and pages through a grown library and comes back from the editor to the same view",
  { tag: "@critical" },
  async ({
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const tagged = (names: readonly string[]) =>
      namesTagged(scenarioTag, names);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));

    // act
    await exerciseLibrary.open();

    // assert
    await exerciseLibrary.expectOptionCounts("Type", {
      "Any type": 12,
      Resistance: 7,
      Cardio: 2,
      Mobility: 1,
      Stretching: 1,
      Breathing: 1,
    });

    // act
    await exerciseLibrary.chooseType("Resistance");

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged([
        "Back squat",
        "Frog pump",
        "Glute bridge",
        "Hip thrust",
        "Pike push-up",
        "Romanian deadlift",
        "Single-leg glute bridge",
      ]),
    );
    await exerciseLibrary.expectOptionCounts("Tags", {
      Strength: 3,
      Hypertrophy: 6,
      Recovery: 0,
      Conditioning: 0,
    });

    // act
    await exerciseLibrary.toggleTag("Hypertrophy");

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged([
        "Frog pump",
        "Glute bridge",
        "Hip thrust",
        "Pike push-up",
        "Romanian deadlift",
        "Single-leg glute bridge",
      ]),
    );
    await exerciseLibrary.expectOptionCounts("Equipment", {
      "Any equipment": 6,
      "No equipment": 4,
    });

    // act
    await exerciseLibrary.chooseEquipment("No equipment");

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged([
        "Frog pump",
        "Glute bridge",
        "Pike push-up",
        "Single-leg glute bridge",
      ]),
    );

    // act
    await exerciseLibrary.search("glutes");

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged(["Frog pump", "Glute bridge", "Single-leg glute bridge"]),
    );

    // act
    await exerciseLibrary.sortBy("Difficulty");

    // assert
    await exerciseLibrary.expectSortedBy("Difficulty", "ascending");
    await exerciseLibrary.expectListedNamesExactly(
      tagged(["Glute bridge", "Frog pump", "Single-leg glute bridge"]),
    );

    // act
    await exerciseLibrary.sortBy("Difficulty");

    // assert
    await exerciseLibrary.expectSortedBy("Difficulty", "descending");
    await exerciseLibrary.expectListedNamesExactly(
      tagged(["Single-leg glute bridge", "Frog pump", "Glute bridge"]),
    );
    await exerciseLibrary.expectAddressParams({
      type: "resistance",
      tags: "Hypertrophy",
      equipment: "none",
      q: "glutes",
      sort: "difficulty",
      dir: "desc",
    });

    // act
    await exerciseLibrary.chooseType("Any type");
    await exerciseLibrary.toggleTag("Hypertrophy");
    await exerciseLibrary.chooseEquipment("Any equipment");
    await exerciseLibrary.search("");

    // assert
    await exerciseLibrary.expectAddressParams({
      sort: "difficulty",
      dir: "desc",
    });
    await exerciseLibrary.expectListedNamesExactly(
      tagged(BY_HARDEST_FIRST.slice(0, 10)),
    );
    await exerciseLibrary.expectShowing("Showing 1–10 of 12");

    // act
    await exerciseLibrary.goToPage(2);

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged(BY_HARDEST_FIRST.slice(10)),
    );
    await exerciseLibrary.expectShowing("Showing 11–12 of 12");

    // act
    await exerciseLibrary.edit(`Cat cow ${scenarioTag}`);
    await exerciseEditor.enter({ cues: "Move with the breath." });
    await exerciseEditor.saveChanges();

    // assert
    await exerciseLibrary.expectOpen("?sort=difficulty&dir=desc&page=2");
    await exerciseLibrary.expectToast("Exercise updated");
    await exerciseLibrary.expectSortedBy("Difficulty", "descending");
    await exerciseLibrary.expectListedNamesExactly(
      tagged(BY_HARDEST_FIRST.slice(10)),
    );
    await exerciseLibrary.expectShowing("Showing 11–12 of 12");
  },
);

test(
  "nothing matches: the page says so and Clear filters keeps the sort",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();
    await exerciseLibrary.sortBy("Difficulty");
    await exerciseLibrary.chooseType("Breathing");

    // act
    await exerciseLibrary.search("squat");

    // assert
    await exerciseLibrary.expectNoMatch();
    await exerciseLibrary.expectNoPager();

    // act
    await exerciseLibrary.clearFilters();

    // assert
    await exerciseLibrary.expectAddressParams({ sort: "difficulty" });
    await exerciseLibrary.expectChosen("Type", "Any type");
    await exerciseLibrary.expectSearch("");
    await exerciseLibrary.expectSortedBy("Difficulty", "ascending");
    await exerciseLibrary.expectListedNamesExactly(
      namesTagged(scenarioTag, BY_DIFFICULTY_THEN_NAME.slice(0, 10)),
    );
    await exerciseLibrary.expectShowing("Showing 1–10 of 12");
  },
);

test(
  "the view survives a reload and the back button, and an unknown address value falls back to the default",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const hardestLast = namesTagged(scenarioTag, BY_HARDEST_FIRST.slice(10));
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await coachDashboard.open();
    await exerciseLibrary.openFromNavigation();
    await exerciseLibrary.sortBy("Difficulty");
    await exerciseLibrary.sortBy("Difficulty");
    await exerciseLibrary.goToPage(2);

    // act
    await page.reload();

    // assert
    await exerciseLibrary.expectAddressParams({
      sort: "difficulty",
      dir: "desc",
      page: "2",
    });
    await exerciseLibrary.expectSortedBy("Difficulty", "descending");
    await exerciseLibrary.expectListedNamesExactly(hardestLast);
    await exerciseLibrary.expectShowing("Showing 11–12 of 12");

    // act
    await exerciseLibrary.edit(`Cat cow ${scenarioTag}`);
    await page.goBack();

    // assert
    await exerciseLibrary.expectOpen("?sort=difficulty&dir=desc&page=2");
    await exerciseLibrary.expectSortedBy("Difficulty", "descending");
    await exerciseLibrary.expectListedNamesExactly(hardestLast);

    // act
    await page.goBack();

    // assert
    await coachDashboard.expectOpen();

    // act
    await page.goto(
      "/coach/training?type=yoga&tags=Strength,Bogus&equipment=some&sort=popularity&dir=sideways&page=many",
    );

    // assert
    await exerciseLibrary.expectChosen("Type", "Any type");
    await exerciseLibrary.expectChosen("Equipment", "Any equipment");
    await exerciseLibrary.expectTagsChosen(["Strength"]);
    await exerciseLibrary.expectSortedBy("Exercise", "ascending");
    await exerciseLibrary.expectListedNamesExactly(
      namesTagged(scenarioTag, [
        "Back squat",
        "Romanian deadlift",
        "Single-leg glute bridge",
      ]),
    );
    await exerciseLibrary.expectNoPager();
  },
);

test(
  "the toolbar, the sortable heads and the pager work by keyboard",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const tagged = (names: readonly string[]) =>
      namesTagged(scenarioTag, names);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();

    // act
    await exerciseLibrary.sortByWithKeyboard("Difficulty");
    await exerciseLibrary.sortByWithKeyboard("Difficulty");

    // assert
    await exerciseLibrary.expectSortedBy("Difficulty", "descending");

    // act
    await exerciseLibrary.goToPageWithKeyboard(2);

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged(BY_HARDEST_FIRST.slice(10)),
    );

    // act
    await exerciseLibrary.chooseTypeWithKeyboard("Resistance");
    await exerciseLibrary.toggleTagWithKeyboard("Hypertrophy");
    await exerciseLibrary.chooseEquipmentWithKeyboard("No equipment");
    await exerciseLibrary.searchWithKeyboard("glutes");

    // assert
    await exerciseLibrary.expectAddressParams({
      type: "resistance",
      tags: "Hypertrophy",
      equipment: "none",
      q: "glutes",
      sort: "difficulty",
      dir: "desc",
    });
    await exerciseLibrary.expectListedNamesExactly(
      tagged(["Single-leg glute bridge", "Frog pump", "Glute bridge"]),
    );

    // act
    await exerciseLibrary.sortByWithKeyboard("Exercise");

    // assert
    await exerciseLibrary.expectSortedBy("Exercise", "ascending");
    await exerciseLibrary.expectListedNamesExactly(
      tagged(["Frog pump", "Glute bridge", "Single-leg glute bridge"]),
    );
  },
);

test(
  "the tags filter matches any chosen tag and every count follows the search and the other filters",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const tagged = (names: readonly string[]) =>
      namesTagged(scenarioTag, names);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();

    // act
    await exerciseLibrary.toggleTag("Strength");
    await exerciseLibrary.toggleTag("Recovery");

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged([
        "Back squat",
        "Box breathing",
        "Cat cow",
        "Hip flexor stretch",
        "Romanian deadlift",
        "Single-leg glute bridge",
      ]),
    );
    await exerciseLibrary.expectOptionCounts("Tags", {
      Strength: 3,
      Hypertrophy: 6,
      Recovery: 3,
      Conditioning: 0,
    });
    await exerciseLibrary.expectOptionCounts("Type", {
      "Any type": 6,
      Resistance: 3,
      Cardio: 0,
      Mobility: 1,
      Stretching: 1,
      Breathing: 1,
    });

    // act
    await exerciseLibrary.toggleTag("Strength");
    await exerciseLibrary.toggleTag("Recovery");
    await exerciseLibrary.search("glutes");

    // assert
    await exerciseLibrary.expectOptionCounts("Type", {
      "Any type": 6,
      Resistance: 6,
      Cardio: 0,
      Mobility: 0,
      Stretching: 0,
      Breathing: 0,
    });
    await exerciseLibrary.expectOptionCounts("Tags", {
      Strength: 3,
      Hypertrophy: 5,
      Recovery: 0,
      Conditioning: 0,
    });
    await exerciseLibrary.expectOptionCounts("Equipment", {
      "Any equipment": 6,
      "No equipment": 3,
    });
  },
);

test(
  "a search matches part of a name or a primary muscle in any case",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const tagged = (names: readonly string[]) =>
      namesTagged(scenarioTag, names);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();

    // act
    await exerciseLibrary.search("GLUTE BR");

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged(["Glute bridge", "Single-leg glute bridge"]),
    );

    // act
    await exerciseLibrary.search("hamSTRINGS");

    // assert
    await exerciseLibrary.expectListedNamesExactly(
      tagged(["Romanian deadlift", "Single-leg glute bridge"]),
    );

    // act
    await exerciseLibrary.search("lower BACK");

    // assert
    await exerciseLibrary.expectListedNamesExactly(tagged(["Cat cow"]));
  },
);

test(
  "a filter, search or sort change from a later page returns to the first page",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();
    await exerciseLibrary.goToPage(2);

    // act
    await exerciseLibrary.sortBy("Difficulty");

    // assert
    await exerciseLibrary.expectAddressParams({ sort: "difficulty" });
    await exerciseLibrary.expectShowing("Showing 1–10 of 12");

    // act
    await exerciseLibrary.goToPage(2);
    await exerciseLibrary.search("a");

    // assert
    await exerciseLibrary.expectAddressParams({ sort: "difficulty", q: "a" });

    // act
    await exerciseLibrary.search("");
    await exerciseLibrary.goToPage(2);
    await exerciseLibrary.toggleTag("Recovery");

    // assert
    await exerciseLibrary.expectAddressParams({
      sort: "difficulty",
      tags: "Recovery",
    });

    // act
    await exerciseLibrary.toggleTag("Recovery");
    await exerciseLibrary.goToPage(2);
    await exerciseLibrary.chooseEquipment("No equipment");

    // assert
    await exerciseLibrary.expectAddressParams({
      sort: "difficulty",
      equipment: "none",
    });

    // act
    await exerciseLibrary.chooseEquipment("Any equipment");
    await exerciseLibrary.goToPage(2);
    await exerciseLibrary.chooseType("Cardio");

    // assert
    await exerciseLibrary.expectAddressParams({
      sort: "difficulty",
      type: "cardio",
    });
  },
);

test(
  "New exercise, the back link and Cancel return to the same view, and an editor opened by its address returns to the plain library",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const view = "?sort=difficulty&dir=desc&page=2";
    const added = `Air squat ${scenarioTag}`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();
    await exerciseLibrary.sortBy("Difficulty");
    await exerciseLibrary.sortBy("Difficulty");
    await exerciseLibrary.goToPage(2);

    // act
    await exerciseLibrary.edit(`Cat cow ${scenarioTag}`);
    await exerciseEditor.goBack();

    // assert
    await exerciseLibrary.expectOpen(view);

    // act
    await exerciseLibrary.startNewExercise();
    await exerciseEditor.expectNewExercise();
    await exerciseEditor.goBack();

    // assert
    await exerciseLibrary.expectOpen(view);

    // act
    await exerciseLibrary.startNewExercise();
    await exerciseEditor.cancel();

    // assert
    await exerciseLibrary.expectOpen(view);

    // act
    await exerciseLibrary.startNewExercise();
    await exerciseEditor.enter({
      name: added,
      type: "Resistance",
      primaryMuscles: ["Quadriceps"],
      pattern: "Squat",
      role: "Main compound",
      difficulty: "Beginner",
    });
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen(view);
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListedNamesExactly(
      namesTagged(scenarioTag, ["Cat cow", "Box breathing", "Air squat"]),
    );
    await exerciseLibrary.expectShowing("Showing 11–13 of 13");

    // act
    await exerciseLibrary.edit(`Cat cow ${scenarioTag}`);
    const catCowId = await exerciseEditor.exerciseId();
    await coachDashboard.open();
    await exerciseEditor.open(catCowId);
    await exerciseEditor.goBack();

    // assert
    await exerciseLibrary.expectOpen();
  },
);

test(
  "a reloaded editor goes back to the plain library",
  { tag: "@completeness" },
  async ({
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();
    await exerciseLibrary.sortBy("Difficulty");
    await exerciseLibrary.sortBy("Difficulty");
    await exerciseLibrary.goToPage(2);
    await exerciseLibrary.edit(`Cat cow ${scenarioTag}`);

    // act
    await exerciseEditor.reload();

    // assert
    await exerciseEditor.expectWayBackTo("/coach/training");

    // act
    await exerciseEditor.goBack();

    // assert
    await exerciseLibrary.expectOpen();
  },
);

test(
  "an empty library keeps its own empty state, even with filters in the address",
  { tag: "@completeness" },
  async ({ exerciseLibrary, page, provisionCoach, signInAsCoach }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();

    // act
    await exerciseLibrary.open();

    // assert
    await exerciseLibrary.expectNoExercisesYet();
    await exerciseLibrary.expectNoPager();

    // act
    await page.goto("/coach/training?type=cardio&q=squat&sort=difficulty");

    // assert
    await exerciseLibrary.expectNoExercisesYet();
  },
);

test(
  "a search typed at human speed keeps every character",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();
    await exerciseLibrary.sortBy("Difficulty");

    // act
    await exerciseLibrary.typeSearch("single-leg glute");

    // assert
    await exerciseLibrary.expectSearch("single-leg glute");
    await exerciseLibrary.expectAddressParams({
      sort: "difficulty",
      q: "single-leg glute",
    });
    await exerciseLibrary.expectListedNamesExactly(
      namesTagged(scenarioTag, ["Single-leg glute bridge"]),
    );
  },
);

test(
  "the coach archives an exercise, finds it under Archived, restores it and deletes one after confirming",
  { tag: "@critical" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const squat = hipThrustNamed(`Back squat ${scenarioTag}`);
    const lunge = hipThrustNamed(`Walking lunge ${scenarioTag}`);
    const plank = hipThrustNamed(`Side plank ${scenarioTag}`);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([squat, lunge, plank]);
    await exerciseLibrary.open();

    // assert
    await exerciseLibrary.expectStatusCounts({ Active: 3, Archived: 0 });
    await exerciseLibrary.expectRowActions(lunge.name, [
      "Edit",
      "Archive",
      "Delete",
    ]);

    // act
    await exerciseLibrary.archive(lunge.name);

    // assert
    await exerciseLibrary.expectToast(`"${lunge.name}" archived`);
    await exerciseLibrary.expectListedNamesExactly([squat.name, plank.name]);
    await exerciseLibrary.expectHeadingFocused();

    // act
    await exerciseLibrary.chooseStatus("Archived");

    // assert
    await exerciseLibrary.expectAddressParams({ status: "archived" });
    await exerciseLibrary.expectListedNamesExactly([lunge.name]);
    await exerciseLibrary.expectStatusCounts({ Active: 2, Archived: 1 });
    await exerciseLibrary.expectRowActions(lunge.name, ["Restore", "Delete"]);

    // act
    await exerciseLibrary.restore(lunge.name);

    // assert
    await exerciseLibrary.expectToast(`"${lunge.name}" restored`);
    await exerciseLibrary.expectArchivedEmpty();
    await exerciseLibrary.expectHeadingFocused();

    // act
    await exerciseLibrary.chooseStatus("Active");

    // assert
    await exerciseLibrary.expectAddressParams({});
    await exerciseLibrary.expectListedNamesExactly([
      squat.name,
      plank.name,
      lunge.name,
    ]);

    // act
    await exerciseLibrary.requestDelete(plank.name);
    await exerciseLibrary.confirmDelete();

    // assert
    await exerciseLibrary.expectToast(`"${plank.name}" deleted`);
    await exerciseLibrary.expectListedNamesExactly([squat.name, lunge.name]);
    await exerciseLibrary.expectHeadingFocused();

    // act
    await page.reload();

    // assert
    await exerciseLibrary.expectListedNamesExactly([squat.name, lunge.name]);
    await exerciseLibrary.expectStatusCounts({ Active: 2, Archived: 0 });
  },
);

test(
  "a restore under a taken name comes back numbered and says so",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const hipThrust = hipThrustNamed(`Hip thrust ${scenarioTag}`);
    const numbered = `${hipThrust.name} (2)`;
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createAccepted(hipThrust);
    await exerciseLibrary.open();
    await exerciseLibrary.archive(hipThrust.name);
    await exerciseLibrary.expectToast(`"${hipThrust.name}" archived`);
    await exerciseRequests.createAccepted(hipThrust);
    await exerciseLibrary.open();
    await exerciseLibrary.chooseStatus("Archived");

    // act
    await exerciseLibrary.restore(hipThrust.name);

    // assert
    await exerciseLibrary.expectToast(
      `"${hipThrust.name}" restored as "${numbered}"`,
    );
    await exerciseLibrary.expectArchivedEmpty();

    // act
    await exerciseLibrary.chooseStatus("Active");

    // assert
    await exerciseLibrary.expectListedNamesExactly([hipThrust.name, numbered]);
  },
);

test(
  "archive, restore and delete work by keyboard and the confirmation returns focus to the row's menu",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const squat = hipThrustNamed(`Back squat ${scenarioTag}`);
    const lunge = hipThrustNamed(`Walking lunge ${scenarioTag}`);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([squat, lunge]);
    await exerciseLibrary.open();

    // act
    await exerciseLibrary.archiveWithKeyboard(lunge.name);

    // assert
    await exerciseLibrary.expectToast(`"${lunge.name}" archived`);
    await exerciseLibrary.expectListedNamesExactly([squat.name]);
    await exerciseLibrary.expectHeadingFocused();

    // act
    await exerciseLibrary.chooseStatusWithKeyboard("Archived");
    await exerciseLibrary.restoreWithKeyboard(lunge.name);

    // assert
    await exerciseLibrary.expectToast(`"${lunge.name}" restored`);
    await exerciseLibrary.expectArchivedEmpty();
    await exerciseLibrary.expectHeadingFocused();

    // act
    await exerciseLibrary.chooseStatusWithKeyboard("Active");
    await exerciseLibrary.requestDeleteWithKeyboard(squat.name);
    await exerciseLibrary.cancelDeleteWithKeyboard();

    // assert
    await exerciseLibrary.expectRowMenuButtonFocused(squat.name);
    await exerciseLibrary.expectListedNamesExactly([squat.name, lunge.name]);

    // act
    await exerciseLibrary.requestDeleteWithKeyboard(squat.name);
    await exerciseLibrary.confirmDeleteWithKeyboard();

    // assert
    await exerciseLibrary.expectToast(`"${squat.name}" deleted`);
    await exerciseLibrary.expectListedNamesExactly([lunge.name]);
    await exerciseLibrary.expectHeadingFocused();
  },
);

test(
  "the delete confirmation keeps the exercise on Cancel, Escape and a click outside, and returns focus to the row's menu",
  { tag: "@completeness" },
  async ({
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const squat = hipThrustNamed(`Back squat ${scenarioTag}`);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createAccepted(squat);
    await exerciseLibrary.open();

    for (const keep of [
      () => exerciseLibrary.cancelDelete(),
      () => exerciseLibrary.dismissDeleteWithEscape(),
      () => exerciseLibrary.dismissDeleteFromOutside(),
    ]) {
      // act
      await exerciseLibrary.requestDelete(squat.name);
      await keep();

      // assert
      await exerciseLibrary.expectRowMenuButtonFocused(squat.name);
      await exerciseLibrary.expectListedNamesExactly([squat.name]);
    }

    // act
    await page.reload();

    // assert
    await exerciseLibrary.expectListedNamesExactly([squat.name]);
  },
);

test(
  "an archive, restore or delete of an exercise that is already gone says it failed and leaves the list as it was",
  { tag: "@completeness" },
  async ({
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const squat = hipThrustNamed(`Back squat ${scenarioTag}`);
    const lunge = hipThrustNamed(`Walking lunge ${scenarioTag}`);
    const plank = hipThrustNamed(`Side plank ${scenarioTag}`);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([squat, lunge, plank]);
    const idOf = async (name: string) => {
      await exerciseLibrary.open();
      await exerciseLibrary.edit(name);
      return exerciseEditor.exerciseId();
    };
    const squatId = await idOf(squat.name);
    const lungeId = await idOf(lunge.name);
    const plankId = await idOf(plank.name);
    await exerciseRequests.archive(lungeId);
    await exerciseLibrary.open();
    await exerciseRequests.remove(squatId);

    // act
    await exerciseLibrary.archive(squat.name);

    // assert
    await exerciseLibrary.expectToast(
      `"${squat.name}" wasn’t archived. Try again.`,
    );
    await exerciseLibrary.expectListedNamesExactly([squat.name, plank.name]);

    // act
    await exerciseRequests.remove(plankId);
    await exerciseLibrary.requestDelete(plank.name);
    await exerciseLibrary.confirmDelete();

    // assert
    await exerciseLibrary.expectToast(
      `"${plank.name}" wasn’t deleted. Try again.`,
    );
    await exerciseLibrary.expectListedNamesExactly([squat.name, plank.name]);

    // act
    await exerciseLibrary.open();
    await exerciseLibrary.chooseStatus("Archived");
    await exerciseRequests.remove(lungeId);
    await exerciseLibrary.restore(lunge.name);

    // assert
    await exerciseLibrary.expectToast(
      `"${lunge.name}" wasn’t restored. Try again.`,
    );
    await exerciseLibrary.expectListedNamesExactly([lunge.name]);
  },
);

test(
  "the Status filter sits after Equipment, counts under the other filters and the search, lives in the address through a reload and the back button, and outlasts Clear filters",
  { tag: "@completeness" },
  async ({
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const [jumpRope] = namesTagged(scenarioTag, ["Jump rope"]);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(grownLibraryTagged(scenarioTag));
    await exerciseLibrary.open();
    await exerciseLibrary.archive(jumpRope);
    await exerciseLibrary.expectToast(`"${jumpRope}" archived`);

    // assert
    await exerciseLibrary.expectStatusAfterEquipmentBeforeSearch();
    await exerciseLibrary.expectStatusCounts({ Active: 11, Archived: 1 });

    // act
    await exerciseLibrary.chooseType("Cardio");

    // assert
    await exerciseLibrary.expectStatusCounts({ Active: 1, Archived: 1 });

    // act
    await exerciseLibrary.search("rope");

    // assert
    await exerciseLibrary.expectStatusCounts({ Active: 0, Archived: 1 });

    // act
    await exerciseLibrary.open();
    await exerciseLibrary.goToPage(2);
    await exerciseLibrary.chooseStatus("Archived");

    // assert
    await exerciseLibrary.expectAddressParams({ status: "archived" });
    await exerciseLibrary.expectListedNamesExactly([jumpRope]);

    // act
    await page.reload();

    // assert
    await exerciseLibrary.expectAddressParams({ status: "archived" });
    await exerciseLibrary.expectListedNamesExactly([jumpRope]);

    // act
    await exerciseLibrary.startNewExercise();
    await exerciseEditor.expectStillNew();
    await page.goBack();

    // assert
    await exerciseLibrary.expectAddressParams({ status: "archived" });
    await exerciseLibrary.expectListedNamesExactly([jumpRope]);

    // act
    await exerciseLibrary.search("squat");

    // assert
    await exerciseLibrary.expectNoMatch();

    // act
    await exerciseLibrary.clearFilters();

    // assert
    await exerciseLibrary.expectAddressParams({ status: "archived" });
    await exerciseLibrary.expectListedNamesExactly([jumpRope]);
  },
);

test(
  "an archived exercise frees its name for the editor and its own editor address returns to the library",
  { tag: "@completeness" },
  async ({
    coachDashboard,
    exerciseEditor,
    exerciseLibrary,
    exerciseRequests,
    page,
    provisionCoach,
    scenarioTag,
    signInAsCoach,
  }) => {
    // arrange
    const hipThrust = hipThrustNamed(`Hip thrust ${scenarioTag}`);
    const bridge = hipThrustNamed(`Glute bridge ${scenarioTag}`);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();
    await exerciseRequests.createManyAccepted([hipThrust, bridge]);
    await exerciseLibrary.open();
    await exerciseLibrary.edit(hipThrust.name);
    const archivedId = await exerciseEditor.exerciseId();
    await exerciseLibrary.open();
    await exerciseLibrary.archive(hipThrust.name);
    await exerciseLibrary.expectToast(`"${hipThrust.name}" archived`);

    // act
    await exerciseEditor.open(archivedId);

    // assert
    await exerciseLibrary.expectOpen();

    // act
    await exerciseEditor.openNew();
    await exerciseEditor.enter({
      name: ` ${bridge.name.toUpperCase()} `,
      primaryMuscles: ["Glutes"],
      pattern: "Hinge",
      role: "Main compound",
    });

    // assert
    await exerciseEditor.expectOnlyProblem(
      "Name",
      "An exercise with this name already exists",
    );

    // act
    await exerciseEditor.enter({ name: hipThrust.name });

    // assert
    await exerciseEditor.expectNoProblems();

    // act
    await exerciseEditor.create();

    // assert
    await exerciseLibrary.expectOpen();
    await exerciseLibrary.expectToast("Exercise created");
    await exerciseLibrary.expectListedNamesExactly([
      bridge.name,
      hipThrust.name,
    ]);
    await exerciseLibrary.expectStatusCounts({ Active: 2, Archived: 1 });
  },
);

test(
  "an exercise a program uses is held back from Delete with the number of programs, can still be archived, and is deletable once the draft no longer holds it",
  { tag: "@completeness" },
  async ({
    coachClient,
    exerciseLibrary,
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    sessionCard,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionClientInState("approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      CARDIO_EXERCISE,
    ]);
    await exerciseLibrary.open();

    // assert
    await exerciseLibrary.expectDeleteAllowed(CARDIO_EXERCISE.name);

    // act
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.openBlockFromSections(2, "Hypertrophy");
    await sessionCard.openFirstStrengthDay();
    await sessionCard.openLibraryFor("A · Main lift");
    await libraryPanel.add("Back squat");
    await programBuilder.expectSaved();
    await exerciseLibrary.open();

    // assert
    await exerciseLibrary.expectDeleteHeldBack(
      CARDIO_EXERCISE.name,
      "Used in 1 program",
    );
    await exerciseLibrary.expectDeleteHeldBack(
      "Back squat",
      "Used in 1 program",
    );
    await exerciseLibrary.expectDeleteAllowed("Calf raise");

    // act
    await exerciseLibrary.archive("Back squat");

    // assert
    await exerciseLibrary.expectToast('"Back squat" archived');

    // act
    await exerciseLibrary.chooseStatus("Archived");

    // assert
    await exerciseLibrary.expectDeleteHeldBack(
      "Back squat",
      "Used in 1 program",
    );

    // act
    await exerciseLibrary.restore("Back squat");
    await exerciseLibrary.expectToast('"Back squat" restored');
    await programBuilder.open(client.clientId);
    await programBuilder.openBlockFromSections(2, "Hypertrophy");
    await sessionCard.openFirstStrengthDay();
    await sessionCard.chooseFromActions("Back squat", "Remove");
    await programBuilder.expectSaved();
    await exerciseLibrary.open();

    // assert
    await exerciseLibrary.expectDeleteAllowed("Back squat");

    // act
    await exerciseLibrary.requestDelete("Back squat");
    await exerciseLibrary.confirmDelete();

    // assert
    await exerciseLibrary.expectToast('"Back squat" deleted');
  },
);

test(
  "a delete the server refuses because a program began using the exercise meanwhile says it is in use and keeps the exercise",
  { tag: "@completeness" },
  async ({
    coachClient,
    exerciseLibrary,
    exerciseRequests,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionClientInState("approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(SESSION_LIBRARY);
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await exerciseLibrary.open();
    await exerciseLibrary.expectDeleteAllowed("Back squat");
    const builderTab = await page.context().newPage();
    const builderInTab = new ProgramBuilderPage(builderTab);
    const sessionInTab = new SessionCard(builderTab);
    await setTallDesktopViewport(builderTab);
    await builderInTab.open(client.clientId);
    await builderInTab.openBlockFromSections(2, "Hypertrophy");
    await sessionInTab.openFirstStrengthDay();
    await sessionInTab.openLibraryFor("A · Main lift");
    await new LibraryPanel(builderTab).add("Back squat");
    await builderInTab.expectSaved();
    await builderTab.close();

    // act
    await exerciseLibrary.requestDelete("Back squat");
    await exerciseLibrary.confirmDelete();

    // assert
    await exerciseLibrary.expectToast(
      '"Back squat" is in use, so it was not deleted',
    );
    await exerciseLibrary.expectListedInOrder(["Back squat"]);
  },
);

test(
  "a held-back Delete takes the menu's own focus fill by keyboard, stays held back on Enter and click, and a deletable one keeps its red focus",
  { tag: "@completeness" },
  async ({
    coachClient,
    exerciseLibrary,
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    sessionCard,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionClientInState("approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted(SESSION_LIBRARY);
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.openBlockFromSections(2, "Hypertrophy");
    await sessionCard.openFirstStrengthDay();
    await sessionCard.openLibraryFor("A · Main lift");
    await libraryPanel.add("Back squat");
    await programBuilder.expectSaved();
    await exerciseLibrary.open();
    await exerciseLibrary.focusRowActionByKeyboard("Back squat", "Edit");
    const normalFill = await exerciseLibrary.focusedActionFill();
    await exerciseLibrary.closeRowMenuAndHint();

    // act
    await exerciseLibrary.focusRowActionByKeyboard("Back squat", "Delete");
    const heldBackFill = await exerciseLibrary.focusedActionFill();

    // assert
    expect(heldBackFill).toBe(normalFill);
    await exerciseLibrary.expectHintShown("Used in 1 program");

    // act
    await exerciseLibrary.pressEnterOnFocusedAction();

    // assert
    await exerciseLibrary.expectHeldBackDeleteDidNothing();

    // act
    await exerciseLibrary.clickHeldBackDelete();

    // assert
    await exerciseLibrary.expectHeldBackDeleteDidNothing();

    // act
    await exerciseLibrary.closeRowMenuAndHint();
    await exerciseLibrary.focusRowActionByKeyboard("Calf raise", "Delete");
    const deletableFill = await exerciseLibrary.focusedActionFill();

    // assert
    expect(deletableFill).not.toBe(normalFill);

    // act
    await exerciseLibrary.pressEnterOnFocusedAction();

    // assert
    await exerciseLibrary.expectDeleteAsked("Calf raise");

    // act
    await exerciseLibrary.confirmDelete();

    // assert
    await exerciseLibrary.expectToast('"Calf raise" deleted');
  },
);
