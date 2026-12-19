import {
  BlockFilling,
  type Block,
  type BlockType,
  type CardioSession,
  type ExerciseRow,
  type GuideTexts,
  type LibraryExercise,
  type Session,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  presentNextVersion,
  type ProgramPageView,
  type ProgramReadingView,
  type PublishedPlanView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";

export type PublishedProgramPage = Extract<
  ProgramPageView,
  { state: "published" }
>;

const EXAMPLE_PUBLISHED_AT = "2026-12-04T12:00:00.000Z";

const REST = { kind: "rest" } as const;

const SQUAT: LibraryExercise = {
  id: "squat",
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  pattern: "squat",
  role: "main-compound",
  primaryMuscles: ["Quadriceps"],
  secondaryMuscles: [],
  equipment: ["Barbell"],
  tags: [],
  cues: "",
  videoPath: null,
  archived: false,
};

const WALK: LibraryExercise = {
  ...SQUAT,
  id: "walk",
  name: "Treadmill walk",
  type: "cardio",
  unit: "time",
  pattern: null,
  role: null,
  primaryMuscles: [],
  equipment: ["Treadmill"],
};

function squatRow(id: string): ExerciseRow {
  return {
    id,
    exerciseId: SQUAT.id,
    slot: "A",
    startSets: [
      {
        id: `${id}-set-1`,
        kind: "working",
        start: { reps: { min: 8, max: 10 }, rir: 2 },
      },
      {
        id: `${id}-set-2`,
        kind: "working",
        start: { reps: { min: 8, max: 10 }, rir: 2 },
      },
    ],
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function session(id: string, name: string, rows: ExerciseRow[]): Session {
  return {
    id,
    originId: id,
    name,
    warmUp: { items: [] },
    coolDown: { enabled: false, items: [] },
    rows,
  };
}

function walk(id: string): CardioSession {
  return {
    id,
    originId: id,
    name: "Easy walk",
    segments: [
      {
        id: `${id}-segment`,
        kind: "steady",
        exerciseId: WALK.id,
        minutes: 30,
        intensity: "easy",
      },
    ],
  };
}

type BlockPlan = {
  id: string;
  type: BlockType;
  weeks: number;
};

/** Full Body A on Mondays, an easy walk on Wednesdays and Full Body B on Fridays; `rowsOf` gives a session's rows from its letter. */
function blockWithRows(
  { id, type, weeks }: BlockPlan,
  rowsOf: (blockId: string, sessionLetter: string) => ExerciseRow[],
): Block {
  const calendar: Record<Weekday, Block["calendar"][Weekday]> = {
    mon: { kind: "session", sessionId: `${id}-a` },
    tue: REST,
    wed: { kind: "cardio", cardioId: `${id}-walk` },
    thu: REST,
    fri: { kind: "session", sessionId: `${id}-b` },
    sat: REST,
    sun: REST,
  };

  return {
    id,
    originId: id,
    type,
    weeks,
    trainingDays: 2,
    calibrationWeek: false,
    introText: "",
    clientNote: "",
    split: { shape: "full-body", name: "", text: "" },
    targetMinutes: 45,
    calendar,
    sessions: [
      session(`${id}-a`, "Full Body A", rowsOf(id, "a")),
      session(`${id}-b`, "Full Body B", rowsOf(id, "b")),
    ],
    cardioSessions: [walk(`${id}-walk`)],
    dailySteps: 8000,
    missedDayNote: "",
  };
}

function writtenBlock(plan: BlockPlan): Block {
  return blockWithRows(plan, (blockId, letter) => [
    squatRow(`${blockId}-${letter}`),
  ]);
}

function unwrittenBlock(plan: BlockPlan): Block {
  return blockWithRows(plan, () => []);
}

type ExampleChanges = {
  now?: string;
  coachingEnded?: boolean;
  foundation?: Partial<Block>;
  hypertrophy?: Partial<Block>;
  guideTexts?: GuideTexts;
};

/**
 * The beginner plan of the program page's examples: Foundation for 4 weeks,
 * Hypertrophy for 6 and an unwritten one-week Deload, published at 12:00 UTC
 * on Friday 4 December 2026, with Monday as her check-in day.
 */
export function examplePublishedPage(
  changes: ExampleChanges = {},
): PublishedProgramPage {
  const blocks = [
    {
      ...writtenBlock({ id: "block-1", type: "foundation", weeks: 4 }),
      ...changes.foundation,
    },
    {
      ...writtenBlock({ id: "block-2", type: "hypertrophy", weeks: 6 }),
      ...changes.hypertrophy,
    },
    unwrittenBlock({ id: "block-3", type: "deload", weeks: 1 }),
  ];

  const coachingEnded = changes.coachingEnded ?? false;

  return {
    state: "published",
    client: {
      clientId: "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
      firstName: "Jane",
      lastName: "Doe",
      gender: "female",
    },
    coachingEnded,
    plan: {
      versionNumber: 1,
      publishedAt: EXAMPLE_PUBLISHED_AT,
      dayOne: EXAMPLE_PUBLISHED_AT,
      blocks: blocks.map((block) => ({
        id: block.id,
        type: block.type,
        weeks: block.weeks,
        written: BlockFilling.isWritten(block),
        filled: BlockFilling.isFilled(block),
      })),
      checkInWeekday: "mon",
      now: changes.now ?? EXAMPLE_PUBLISHED_AT,
    },
    reading: {
      content: {
        header: { title: "", focus: "", personalNote: "" },
        plan: { blocks },
        nutritionNotes: "",
        lifestyleNotes: "",
      },
      guideTexts: changes.guideTexts ?? {},
      level: "beginner",
      language: "en",
      libraryExercises: [SQUAT, WALK],
    },
    versions: [
      {
        number: 1,
        status: "published",
        publishedAt: EXAMPLE_PUBLISHED_AT,
        changeNote: "",
      },
    ],
    nextVersion: presentNextVersion({
      draftVersionNumber: null,
      coachingEnded,
    }),
  };
}

/** The example as a version's document holds it: its plan has no now. */
export function exampleDocumentPlan(changes: ExampleChanges = {}): {
  plan: PublishedPlanView;
  reading: ProgramReadingView;
} {
  const {
    plan: { now: _now, ...plan },
    reading,
  } = examplePublishedPage(changes);

  return { plan, reading };
}
