import type { CyclePhaseTargets } from "./cycle-phase-targets";
import type { DailyTargets } from "./daily-targets";
import type { MealPlan } from "./meal-plan";
import {
  WEEKDAYS,
  type BlockType,
  type CardioIntensity,
  type LastSetTechnique,
  type RowField,
  type SetKind,
  type Slot,
  type SplitShape,
  type TrainingDays,
  type Weekday,
} from "./vocabulary";

export const SINGLE_UNIT_SLOTS: readonly Slot[] = ["A", "B"];
export const MAX_SUBSTITUTIONS = 2;
export const MAX_WARM_UP_ITEMS = 4;
export const MOST_RIR = 10;

export type Range = { min: number; max: number };

export type WarmUpItem = {
  id: string;
  exerciseId: string;
  sets: number;
  reps?: Range;
  seconds?: number;
};

export type CoolDownItem = { id: string; exerciseId: string; seconds: number };

export type CoolDown = { enabled: boolean; items: CoolDownItem[] };

export type SetTargets = { reps: Range; rir: number; weightKg?: number };

export type SetTarget = keyof SetTargets;

export type TypedTargets = Partial<SetTargets>;

export type PlannedSet = { id: string; kind: SetKind; start: SetTargets };

export type WeekChanges = {
  typed?: Partial<Record<string, TypedTargets>>;
  added?: PlannedSet[];
  removed?: string[];
  /** In the order she switched them, which places them at the end of the warm-up sets or the start of the working sets. */
  switched?: string[];
};

type Progression = { kind: "double" } | { kind: "custom"; text: string };

export type ExerciseRow = {
  id: string;
  exerciseId: string;
  slot: Slot;
  supersetGroup?: string;
  startSets: PlannedSet[];
  /** Sparse, by week of the block from 1, so a week she never changed follows the first week. */
  weekChanges?: Partial<Record<number, WeekChanges>>;
  restSeconds: number;
  tempo?: string;
  lastSetTechnique: LastSetTechnique;
  substitutions: string[];
  progression: Progression;
  cues: string;
  touched: RowField[];
};

export type Session = {
  id: string;
  originId: string;
  name: string;
  warmUp: { items: WarmUpItem[] };
  coolDown: CoolDown;
  rows: ExerciseRow[];
};

export type SteadySegment = {
  id: string;
  kind: "steady";
  exerciseId: string;
  minutes: number;
  intensity: CardioIntensity;
};

/** Measured in seconds when `workSeconds` is set, otherwise in reps. */
export type RoundsItem = {
  id: string;
  exerciseId: string;
  workSeconds?: number;
  reps?: number;
};

export type RoundsSegment = {
  id: string;
  kind: "rounds";
  items: RoundsItem[];
  easySeconds: number;
  restBetweenRoundsSeconds: number;
  rounds: number;
  intensity: CardioIntensity;
};

export type CardioSegment = SteadySegment | RoundsSegment;

export type CardioSession = {
  id: string;
  originId: string;
  name: string;
  segments: CardioSegment[];
};

export type CalendarEntry =
  | { kind: "session"; sessionId: string }
  | { kind: "cardio"; cardioId: string }
  | { kind: "rest" };

export type WeeklyCalendar = Record<Weekday, CalendarEntry>;

export type Block = {
  id: string;
  originId: string;
  type: BlockType;
  weeks: number;
  trainingDays: TrainingDays;
  calibrationWeek: boolean;
  introText: string;
  clientNote: string;
  split: { shape: SplitShape; name: string; text: string };
  targetMinutes: number;
  calendar: WeeklyCalendar;
  sessions: Session[];
  cardioSessions: CardioSession[];
  dailySteps: number;
  missedDayNote: string;
};

/** Measurement entries are never edited or deleted, so a weight and its date name one entry. */
export type DismissedWeight = { weightKg: number; recordedAt: string };

export type Nutrition = {
  dailyTargets?: DailyTargets;
  mealPlan?: MealPlan;
  cyclePhases?: CyclePhaseTargets;
  dismissedWeight?: DismissedWeight;
  /** The daily calories the week's portions were last fitted to. */
  refitFromCalories?: number;
};

export type ProgramContent = {
  header: { title: string; focus: string; personalNote: string };
  plan: { blocks: Block[] };
  nutritionNotes: string;
  lifestyleNotes: string;
  nutrition?: Nutrition;
};

/** The nutrition part is the coach's alone until the client is given it. */
export function contentForClient(content: ProgramContent): ProgramContent {
  const { nutrition: _nutrition, ...forClient } = content;

  return forClient;
}

export function mapCalendar(
  entryOn: (day: Weekday) => CalendarEntry,
): WeeklyCalendar {
  return Object.fromEntries(
    WEEKDAYS.map((day) => [day, entryOn(day)]),
  ) as WeeklyCalendar;
}
