import type { LibraryExercise } from "./library-exercise";
import type {
  CardioIntensity,
  CardioSegment,
  CardioSession,
  RoundsItem,
} from "./program-content";
import type { BlockType } from "./vocabulary";

export type CardioPresetKind = "liss" | "moderate" | "hiit" | "finisher";

const STEADY_NAME_PATTERN = /walk|bike|cycling|ellip/i;
const PRESET_WORK_SECONDS = 30;
const FINISHER_EXERCISES = 3;

const NAMES: Record<CardioPresetKind, string> = {
  liss: "Easy cardio",
  moderate: "Moderate cardio",
  hiit: "Intervals",
  finisher: "Finisher",
};

type CardioPresetsOptions = {
  libraryExercises: readonly LibraryExercise[];
  newId: () => string;
};

/** The four cardio presets, each a new cardio session built from her library. */
export class CardioPresets {
  static readonly KINDS: readonly CardioPresetKind[] = [
    "liss",
    "moderate",
    "hiit",
    "finisher",
  ];

  static nameOf(kind: CardioPresetKind): string {
    return NAMES[kind];
  }

  constructor(private readonly options: CardioPresetsOptions) {}

  defaultsFor(type: BlockType): CardioSession[] {
    if (type === "deload") return [this.sessionFor("liss")];
    const easy = [this.sessionFor("liss"), this.sessionFor("liss")];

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
      segments: this.segmentsFor(kind),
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

  private segmentsFor(kind: CardioPresetKind): CardioSegment[] {
    if (kind === "finisher") return [this.finisherRounds()];
    if (kind === "liss") return [this.steady(30, "easy")];
    if (kind === "moderate") return [this.steady(25, "moderate")];

    return [
      this.steady(5, "easy"),
      this.intervalRounds(),
      this.steady(5, "easy"),
    ];
  }

  private steady(minutes: number, intensity: CardioIntensity): CardioSegment {
    return {
      id: this.options.newId(),
      kind: "steady",
      exerciseId: this.defaultSteadyExerciseId(),
      minutes,
      intensity,
    };
  }

  private intervalRounds(): CardioSegment {
    const exercise = this.activeExercises().find(
      (other) => other.type === "cardio" || other.tags.includes("Conditioning"),
    );

    return {
      id: this.options.newId(),
      kind: "rounds",
      items: exercise ? [this.timedItem(exercise.id)] : [],
      easySeconds: 90,
      restBetweenRoundsSeconds: 0,
      rounds: 8,
      intensity: "hard",
    };
  }

  private finisherRounds(): CardioSegment {
    const conditioning = this.activeExercises()
      .filter((exercise) => exercise.tags.includes("Conditioning"))
      .slice(0, FINISHER_EXERCISES);

    return {
      id: this.options.newId(),
      kind: "rounds",
      items: conditioning.map((exercise) => this.timedItem(exercise.id)),
      easySeconds: 0,
      restBetweenRoundsSeconds: 60,
      rounds: 3,
      intensity: "hard",
    };
  }

  private timedItem(exerciseId: string): RoundsItem {
    return {
      id: this.options.newId(),
      exerciseId,
      workSeconds: PRESET_WORK_SECONDS,
    };
  }

  private activeExercises(): LibraryExercise[] {
    return this.options.libraryExercises.filter(
      (exercise) => !exercise.archived,
    );
  }
}
