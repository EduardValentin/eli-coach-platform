import { CONDITIONING_TAG, type LibraryExercise } from "./library-exercise";
import type {
  CardioSession,
  RoundsItem,
  RoundsSegment,
  SteadySegment,
} from "./program-content";
import type { BlockType, CardioIntensity } from "./vocabulary";

const CARDIO_PRESET_KINDS = [
  "easy",
  "moderate",
  "intervals",
  "finisher",
] as const;
export type CardioPresetKind = (typeof CARDIO_PRESET_KINDS)[number];

type PresetRoundsValues = Partial<
  Pick<RoundsSegment, "easySeconds" | "restBetweenRoundsSeconds" | "rounds">
>;

type ExercisePick =
  | { from: "first-cardio-or-conditioning" }
  | { from: "conditioning"; most: number };

type PresetSegment =
  | { kind: "steady"; minutes: number; intensity: CardioIntensity }
  | { kind: "rounds"; exercises: ExercisePick; changes: PresetRoundsValues };

const PRESETS: Record<
  CardioPresetKind,
  { name: string; segments: PresetSegment[] }
> = {
  easy: {
    name: "Easy cardio",
    segments: [{ kind: "steady", minutes: 30, intensity: "easy" }],
  },
  moderate: {
    name: "Moderate cardio",
    segments: [{ kind: "steady", minutes: 25, intensity: "moderate" }],
  },
  intervals: {
    name: "Intervals",
    segments: [
      { kind: "steady", minutes: 5, intensity: "easy" },
      {
        kind: "rounds",
        exercises: { from: "first-cardio-or-conditioning" },
        changes: { easySeconds: 90, restBetweenRoundsSeconds: 0, rounds: 8 },
      },
      { kind: "steady", minutes: 5, intensity: "easy" },
    ],
  },
  finisher: {
    name: "Finisher",
    segments: [
      {
        kind: "rounds",
        exercises: { from: "conditioning", most: 3 },
        changes: { easySeconds: 0, restBetweenRoundsSeconds: 60, rounds: 3 },
      },
    ],
  },
};

const STEADY_NAME_PATTERN = /walk|bike|cycling|ellip/i;
const NEW_STEADY_MINUTES = 10;
const NEW_TIMED_ITEM_SECONDS = 30;
const NEW_REPS_ITEM_REPS = 12;
const NEW_ROUNDS_REST_SECONDS = 60;
const NEW_ROUNDS = 3;

type CardioPresetsOptions = {
  libraryExercises: readonly LibraryExercise[];
  newId: () => string;
};

/** The four cardio presets, each a new cardio session built from her library, and the new segments and items the cardio editor starts from. */
export class CardioPresets {
  static readonly KINDS: readonly CardioPresetKind[] = CARDIO_PRESET_KINDS;

  static nameOf(kind: CardioPresetKind): string {
    return PRESETS[kind].name;
  }

  constructor(private readonly options: CardioPresetsOptions) {}

  defaultsFor(type: BlockType): CardioSession[] {
    if (type === "deload") return [this.sessionFor("easy")];
    const easy = [this.sessionFor("easy"), this.sessionFor("easy")];

    return type === "foundation"
      ? easy
      : [...easy, this.sessionFor("moderate")];
  }

  sessionFor(kind: CardioPresetKind): CardioSession {
    const id = this.options.newId();

    return {
      id,
      originId: id,
      name: CardioPresets.nameOf(kind),
      segments: PRESETS[kind].segments.map((segment) =>
        this.segmentFor(segment),
      ),
    };
  }

  defaultSteadyExerciseId(): string {
    const cardioExercises = this.activeExercises().filter(
      (exercise) => exercise.type === "cardio",
    );
    const picked =
      cardioExercises.find((exercise) =>
        STEADY_NAME_PATTERN.test(exercise.name),
      ) ?? cardioExercises[0];

    return picked?.id ?? "";
  }

  newSteadySegment(exerciseId: string): SteadySegment {
    return {
      id: this.options.newId(),
      kind: "steady",
      exerciseId,
      minutes: NEW_STEADY_MINUTES,
      intensity: "moderate",
    };
  }

  newRoundsSegment(): RoundsSegment {
    return {
      id: this.options.newId(),
      kind: "rounds",
      items: [],
      easySeconds: 0,
      restBetweenRoundsSeconds: NEW_ROUNDS_REST_SECONDS,
      rounds: NEW_ROUNDS,
      intensity: "hard",
    };
  }

  newRoundsItem(exerciseId: string): RoundsItem {
    const exercise = this.options.libraryExercises.find(
      (other) => other.id === exerciseId,
    );

    return exercise?.unit === "time"
      ? this.timedItem(exerciseId)
      : { id: this.options.newId(), exerciseId, reps: NEW_REPS_ITEM_REPS };
  }

  private segmentFor(segment: PresetSegment): SteadySegment | RoundsSegment {
    if (segment.kind === "steady") {
      return {
        ...this.newSteadySegment(this.defaultSteadyExerciseId()),
        minutes: segment.minutes,
        intensity: segment.intensity,
      };
    }
    const rounds = this.newRoundsSegment();

    return {
      ...rounds,
      ...segment.changes,
      items: this.exercisesFor(segment.exercises).map((exercise) =>
        this.timedItem(exercise.id),
      ),
    };
  }

  private exercisesFor(pick: ExercisePick): LibraryExercise[] {
    const active = this.activeExercises();
    if (pick.from === "conditioning") {
      return active
        .filter((exercise) => exercise.tags.includes(CONDITIONING_TAG))
        .slice(0, pick.most);
    }
    const first = active.find(
      (exercise) =>
        exercise.type === "cardio" || exercise.tags.includes(CONDITIONING_TAG),
    );

    return first ? [first] : [];
  }

  private timedItem(exerciseId: string): RoundsItem {
    return {
      id: this.options.newId(),
      exerciseId,
      workSeconds: NEW_TIMED_ITEM_SECONDS,
    };
  }

  private activeExercises(): LibraryExercise[] {
    return this.options.libraryExercises.filter(
      (exercise) => !exercise.archived,
    );
  }
}
