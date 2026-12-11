import type { LibraryExercise } from "./library-exercise";
import type {
  Block,
  ExerciseRow,
  PlannedSet,
  Range,
  Session,
  SetTarget,
  SetTargets,
  TypedTargets,
} from "./program-content";
import { RowWeeks } from "./row-weeks";
import type { ClientLevel, SetKind } from "./vocabulary";
import { WeightSteps, type WeightStep } from "./weight-steps";

const WEEKLY_CAPACITY_GAIN: Record<ClientLevel, number> = {
  beginner: 0.025,
  intermediate: 0.01,
  advanced: 0.005,
};
const HYPERTROPHY_RIR_FLOOR = 1;
const STRENGTH_RIR_FLOOR = 2;
const FEWEST_WEEKS_FOR_RIR_TAPER = 3;
const TIMED_STEP_SECONDS = 5;
const ADVANCED_TIMED_STEP_EVERY_WEEKS = 2;
const EPLEY_REPS_PER_UNIT = 30;
const CALIBRATION_WEEK = 1;
const FIRST_WEEK = 1;
/** What makes two working sets different kinds of set; RIR steps down across a week's sets by design. */
export const SET_KIND_TARGETS = ["reps", "weightKg"] as const;

export type ProgressionNote =
  "step-too-large" | "progress-the-variation" | "harder-variation-or-add-load";

type SetKindTarget = (typeof SET_KIND_TARGETS)[number];
type TargetSource = "suggested" | "typed";
type ResolvedTarget<Value> = { value: Value; source: TargetSource };

/** One set of one week. `added` marks a set the coach added in this week rather than one that follows the first week. */
export type ResolvedSet = {
  setId: string;
  kind: SetKind;
  added: boolean;
  reps: ResolvedTarget<Range>;
  rir: ResolvedTarget<number>;
  weightKg: ResolvedTarget<number | undefined>;
  note?: ProgressionNote;
};

/** `changed` says the coach typed, added, removed or switched something in this week. */
export type ResolvedWeek = {
  week: number;
  sets: ResolvedSet[];
  changed: boolean;
};

/** Neighbouring working sets of the same kind; their RIR may step down from set to set. */
export type SetRun = { count: number; set: ResolvedSet; rir: Range };

export type ProgressionContext = {
  block: Pick<Block, "type" | "weeks" | "calibrationWeek">;
  level: ClientLevel;
  exercise?: LibraryExercise;
};

type WarmUpSet = { kind: "warm-up"; reps: Range; weightKg?: number };
type WorkingSet = {
  kind: "working";
  reps: Range;
  rir: number;
  weightKg?: number;
};

/** One set as the client reads it in a week. */
export type SetSpec = WarmUpSet | WorkingSet;

/** A row as it reads in one week of its block, with that week's sets in order. */
export type WeekRow = Omit<ExerciseRow, "startSets" | "weekChanges"> & {
  sets: SetSpec[];
};

export type WeekSession = Omit<Session, "rows"> & { rows: WeekRow[] };

export type WeekContext = {
  block: Block;
  level: ClientLevel;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
};

type ProgressionMode = "held" | "load" | "timed" | "bodyweight";

type ProgressionRules = {
  mode: ProgressionMode;
  level: ClientLevel;
  gain: number;
  rirFloor: number;
  flatRir: boolean;
  step: WeightStep;
  weeks: number;
  calibrationWeek: boolean;
};

type WeekState = { weightKg: number | undefined; reps: number; rir: number };
type CapacityAnchor = WeekState & {
  index: number;
  capacity: number | undefined;
};
type RirAnchor = { index: number; rir: number };
type SuggestedWeek = WeekState & { note?: ProgressionNote; shownReps?: Range };
type Progress = {
  previous: SuggestedWeek;
  capacity: CapacityAnchor;
  taper: RirAnchor;
};
type WeekInput = {
  range: Range;
  progress: Progress;
  index: number;
  rir: number;
};
type SetChain = { range: Range; weeks: SuggestedWeek[] };
type ChainCursor = {
  week: number;
  range: Range;
  opening: SuggestedWeek;
  progress: Progress | undefined;
};
type ChainStep = { suggested: SuggestedWeek; progress: Progress | undefined };
type ChainedSet = { set: PlannedSet; blockWeeks: number };
type ChainedGroup = { group: readonly PlannedSet[]; blockWeeks: number };
type RowProgression = {
  row: ExerciseRow;
  rules: ProgressionRules;
  firstWeek: PlannedSet[];
  chains: ReadonlyMap<string, SetChain>;
  referenceWeek: number;
};
type Suggestion = { targets: SetTargets; note?: ProgressionNote };
type SetInWeek = { set: PlannedSet; week: number };

/**
 * The read side of a row's weeks: each later week suggested from the first
 * week, the client's level and the block type (Business Rule 34).
 */
export class ProgramProgression {
  static resolvedWeeks(
    row: ExerciseRow,
    context: ProgressionContext,
  ): ResolvedWeek[] {
    const progression = ProgramProgression.rowProgressionOf(row, context);

    return Array.from(
      { length: Math.max(1, context.block.weeks) },
      (_, index) => ProgramProgression.resolvedWeekOf(progression, index + 1),
    );
  }

  static resolvedWeek(
    row: ExerciseRow,
    week: number,
    context: ProgressionContext,
  ): ResolvedWeek {
    const weeks = Math.max(1, context.block.weeks);

    return ProgramProgression.resolvedWeekOf(
      ProgramProgression.rowProgressionOf(row, context),
      Math.min(Math.max(week, 1), weeks),
    );
  }

  static targetsOf({ reps, rir, weightKg }: ResolvedSet): SetTargets {
    return {
      reps: { ...reps.value },
      rir: rir.value,
      ...ProgramProgression.weightOf(weightKg.value),
    };
  }

  static workingSetsOf(week: ResolvedWeek): ResolvedSet[] {
    return week.sets.filter((set) => set.kind === "working");
  }

  static hasDifferentWorkingSets(week: ResolvedWeek): boolean {
    const [first, ...others] = ProgramProgression.workingSetsOf(week).map(
      ProgramProgression.targetsOf,
    );

    return others.some(
      (other) => !ProgramProgression.isSameKindOfSet(first, other),
    );
  }

  /**
   * A week's working sets as runs of neighbouring sets of one kind, in the order the client performs them, so a top set
   * between two runs reads in its place. The progression instead groups sets of one kind wherever they sit, as they share a chain.
   */
  static workingSetRuns(week: ResolvedWeek): SetRun[] {
    const runs = ProgramProgression.workingSetsOf(week).reduce<ResolvedSet[][]>(
      (groups, set) => {
        const last = groups.at(-1);
        if (
          last &&
          ProgramProgression.isSameKindOfSet(
            ProgramProgression.targetsOf(last[0]),
            ProgramProgression.targetsOf(set),
          )
        ) {
          return [...groups.slice(0, -1), [...last, set]];
        }

        return [...groups, [set]];
      },
      [],
    );

    return runs.map((run) => {
      const rirs = run.map((set) => set.rir.value);

      return {
        count: run.length,
        set: run[0],
        rir: { min: Math.min(...rirs), max: Math.max(...rirs) },
      };
    });
  }

  static sessionAtWeek(
    session: Session,
    week: number,
    { block, level, exercisesById }: WeekContext,
  ): WeekSession {
    const rows = session.rows.map((row) =>
      ProgramProgression.rowAtWeek(row, week, {
        block,
        level,
        exercise: exercisesById.get(row.exerciseId),
      }),
    );

    return { ...session, rows };
  }

  static rowAtWeek(
    row: ExerciseRow,
    week: number,
    context: ProgressionContext,
  ): WeekRow {
    const { startSets: _start, weekChanges: _changes, ...rest } = row;
    const { sets } = ProgramProgression.resolvedWeek(row, week, context);

    return { ...rest, sets: sets.map(ProgramProgression.setSpecOf) };
  }

  /** A row whose later weeks are suggested from its first week rather than repeating it. */
  static isProgressing(row: ExerciseRow, context: ProgressionContext): boolean {
    return ProgramProgression.modeOf(row, context) !== "held";
  }

  static isCalibrationWeek(
    block: Pick<Block, "calibrationWeek">,
    week: number,
  ): boolean {
    return block.calibrationWeek && week === CALIBRATION_WEEK;
  }

  /** The week whose weight the block's progression starts from: the one after the calibration week when there is one. */
  static firstLoadingWeek(block: Pick<Block, "calibrationWeek">): number {
    return block.calibrationWeek ? CALIBRATION_WEEK + 1 : FIRST_WEEK;
  }

  private static setSpecOf(set: ResolvedSet): SetSpec {
    const { reps, rir, weightKg } = ProgramProgression.targetsOf(set);
    const weight = ProgramProgression.weightOf(weightKg);
    if (set.kind === "warm-up") return { kind: "warm-up", reps, ...weight };

    return { kind: "working", reps, rir, ...weight };
  }

  private static cloned({ reps, rir, weightKg }: SetTargets): SetTargets {
    return { reps: { ...reps }, rir, ...ProgramProgression.weightOf(weightKg) };
  }

  private static weightOf(
    weightKg: number | undefined,
  ): Pick<SetTargets, "weightKg"> {
    return weightKg === undefined ? {} : { weightKg };
  }

  private static modeOf(
    row: ExerciseRow,
    { exercise, block }: ProgressionContext,
  ): ProgressionMode {
    if (row.progression.kind === "custom" || block.type === "deload") {
      return "held";
    }
    const unit = exercise?.unit ?? "reps";
    if (unit === "time") return "timed";
    if (unit !== "reps") return "held";

    return exercise && !WeightSteps.takesLoad(exercise.equipment)
      ? "bodyweight"
      : "load";
  }

  private static rulesOf(
    row: ExerciseRow,
    context: ProgressionContext,
  ): ProgressionRules {
    const { block, level, exercise } = context;
    const weeks = block.calibrationWeek
      ? Math.max(1, block.weeks - 1)
      : block.weeks;
    const mode = ProgramProgression.modeOf(row, context);

    return {
      mode,
      level,
      gain: WEEKLY_CAPACITY_GAIN[level],
      rirFloor:
        block.type === "strength" ? STRENGTH_RIR_FLOOR : HYPERTROPHY_RIR_FLOOR,
      flatRir:
        mode === "timed" ||
        level === "beginner" ||
        block.type === "foundation" ||
        weeks < FEWEST_WEEKS_FOR_RIR_TAPER,
      step: WeightSteps.stepOf(exercise),
      weeks,
      calibrationWeek: block.calibrationWeek,
    };
  }

  private static progressionIndexOf(
    rules: ProgressionRules,
    week: number,
  ): number {
    return rules.calibrationWeek ? week - 1 : week;
  }

  private static epleyCapacity({
    weightKg,
    reps,
    rir,
  }: WeekState): number | undefined {
    if (weightKg === undefined || weightKg <= 0) return undefined;

    return weightKg * (1 + (reps + rir) / EPLEY_REPS_PER_UNIT);
  }

  private static anchorAt(index: number, state: WeekState): CapacityAnchor {
    return {
      weightKg: state.weightKg,
      reps: state.reps,
      rir: state.rir,
      index,
      capacity: ProgramProgression.epleyCapacity(state),
    };
  }

  private static taperedRir(
    rules: ProgressionRules,
    taper: RirAnchor,
    index: number,
  ): number {
    const { rir } = taper;
    if (rules.flatRir || rir <= rules.rirFloor || taper.index >= rules.weeks) {
      return rir;
    }

    return (
      rir -
      Math.floor(
        ((index - taper.index) * (rir - rules.rirFloor)) /
          (rules.weeks - taper.index),
      )
    );
  }

  private static capacityAt(
    rules: ProgressionRules,
    anchor: CapacityAnchor,
    index: number,
  ): number | undefined {
    if (anchor.capacity === undefined) return undefined;

    return anchor.capacity * (1 + rules.gain * (index - anchor.index));
  }

  private static repsAtLoad(
    capacity: number,
    weightKg: number,
    rir: number,
  ): number {
    return Math.round(EPLEY_REPS_PER_UNIT * (capacity / weightKg - 1)) - rir;
  }

  private static repsWithoutLoad(
    rules: ProgressionRules,
    {
      anchor,
      index,
      rir,
    }: { anchor: CapacityAnchor; index: number; rir: number },
  ): number {
    const growth = Math.round(
      rules.gain *
        (index - anchor.index) *
        (EPLEY_REPS_PER_UNIT + anchor.reps + anchor.rir),
    );

    return anchor.reps + growth + (anchor.rir - rir);
  }

  private static clamp(value: number, { min, max }: Range): number {
    return Math.min(max, Math.max(min, value));
  }

  private static steppedLoad(
    rules: ProgressionRules,
    input: WeekInput,
    capacity: number,
  ): SuggestedWeek {
    const { range, progress, rir } = input;
    const weightKg = progress.previous.weightKg as number;
    const reps = ProgramProgression.repsAtLoad(capacity, weightKg, rir);
    if (reps <= range.max) {
      return {
        weightKg,
        rir,
        reps: ProgramProgression.clamp(
          Math.max(reps, progress.previous.reps),
          range,
        ),
      };
    }
    let heavier = WeightSteps.nextLoadUp(weightKg, rules.step);
    while (ProgramProgression.repsAtLoad(capacity, heavier, rir) > range.max) {
      heavier = WeightSteps.nextLoadUp(heavier, rules.step);
    }
    const repsAtHeavier = ProgramProgression.repsAtLoad(capacity, heavier, rir);
    if (repsAtHeavier >= range.min) {
      return { weightKg: heavier, rir, reps: repsAtHeavier };
    }

    return { weightKg, rir, reps: range.max, note: "step-too-large" };
  }

  private static cappedReps(
    range: Range,
    reps: number,
    note: ProgressionNote | undefined,
  ): Pick<SuggestedWeek, "reps" | "note"> {
    if (reps <= range.max) {
      return { reps: ProgramProgression.clamp(reps, range) };
    }

    return { reps: range.max, ...(note ? { note } : {}) };
  }

  private static timedSeconds(
    rules: ProgressionRules,
    input: WeekInput,
  ): number {
    const weeksSince = input.index - input.progress.capacity.index;
    const steps =
      rules.level === "advanced"
        ? Math.floor(weeksSince / ADVANCED_TIMED_STEP_EVERY_WEEKS)
        : weeksSince;

    return input.progress.capacity.reps + steps * TIMED_STEP_SECONDS;
  }

  private static suggestedWeek(
    rules: ProgressionRules,
    input: WeekInput,
  ): SuggestedWeek {
    const { range, progress, index, rir } = input;
    const { previous, capacity: anchor } = progress;
    const held = { weightKg: previous.weightKg, rir };
    if (rules.mode === "timed") {
      return {
        ...held,
        ...ProgramProgression.cappedReps(
          range,
          ProgramProgression.timedSeconds(rules, input),
          "progress-the-variation",
        ),
      };
    }
    const unloadedReps = Math.max(
      ProgramProgression.repsWithoutLoad(rules, { anchor, index, rir }),
      previous.reps,
    );
    if (rules.mode === "bodyweight") {
      return {
        ...held,
        ...ProgramProgression.cappedReps(
          range,
          unloadedReps,
          "harder-variation-or-add-load",
        ),
      };
    }
    const capacity = ProgramProgression.capacityAt(rules, anchor, index);
    if (capacity === undefined || previous.weightKg === undefined) {
      return {
        ...held,
        ...ProgramProgression.cappedReps(range, unloadedReps, undefined),
      };
    }

    return ProgramProgression.steppedLoad(rules, input, capacity);
  }

  /** One week of a chain: the calibration week without weight, the first loading week as the chain opens, then each week suggested from the one before. */
  private static nextChainWeek(
    rules: ProgressionRules,
    { week, range, opening, progress }: ChainCursor,
  ): ChainStep {
    const index = ProgramProgression.progressionIndexOf(rules, week);
    if (ProgramProgression.isCalibrationWeek(rules, week)) {
      return { suggested: { ...opening, weightKg: undefined }, progress };
    }
    if (!progress) {
      return {
        suggested: opening,
        progress: {
          previous: opening,
          capacity: ProgramProgression.anchorAt(index, opening),
          taper: { index, rir: opening.rir },
        },
      };
    }
    if (rules.mode === "held") {
      return { suggested: { ...progress.previous }, progress };
    }
    const suggested = ProgramProgression.suggestedWeek(rules, {
      range,
      progress,
      index,
      rir: ProgramProgression.taperedRir(rules, progress.taper, index),
    });

    return { suggested, progress: { ...progress, previous: suggested } };
  }

  /** A working set of the first week, suggested week by week from what its chain starts from. */
  private static chainOf(
    rules: ProgressionRules,
    { set, blockWeeks }: ChainedSet,
  ): SetChain {
    const range = set.start.reps;
    const opening: SuggestedWeek = {
      reps: range.min,
      rir: set.start.rir,
      weightKg: set.start.weightKg,
      shownReps: range,
    };
    const weeks: SuggestedWeek[] = [];
    let progress: Progress | undefined;
    for (let week = FIRST_WEEK; week <= blockWeeks; week += 1) {
      const step = ProgramProgression.nextChainWeek(rules, {
        week,
        range,
        opening,
        progress,
      });
      weeks.push(step.suggested);
      progress = step.progress;
    }

    return { range, weeks };
  }

  /** A working set's RIR week by week: its own first-week RIR, tapered from the first loading week as its chain would. */
  private static rirWeeks(
    rules: ProgressionRules,
    rir: number,
    blockWeeks: number,
  ): number[] {
    const weeks = Array.from(
      { length: blockWeeks },
      (_, offset) => FIRST_WEEK + offset,
    );
    const anchorWeek = Math.min(
      ProgramProgression.firstLoadingWeek(rules),
      blockWeeks,
    );
    const taper = {
      index: ProgramProgression.progressionIndexOf(rules, anchorWeek),
      rir,
    };

    return weeks.map((week) =>
      week <= anchorWeek || rules.mode === "held"
        ? rir
        : ProgramProgression.taperedRir(
            rules,
            taper,
            ProgramProgression.progressionIndexOf(rules, week),
          ),
    );
  }

  /**
   * The first week's sets as their later weeks start: as typed in the first week, with the weight a calibration
   * block takes from its second week, typed there or else the set's own.
   */
  private static calibratedSetsOf(
    rules: ProgressionRules,
    row: ExerciseRow,
    sets: readonly PlannedSet[],
  ): PlannedSet[] {
    const loadingWeek = ProgramProgression.firstLoadingWeek(rules);
    if (loadingWeek === FIRST_WEEK) return [...sets];
    const planned = new Map(
      RowWeeks.plannedSetsAt(row, FIRST_WEEK).map((set) => [set.id, set]),
    );

    return sets.map(({ start: { weightKg: _typed, ...start }, ...set }) => {
      const weightKg =
        RowWeeks.typedAt(row, { week: loadingWeek, setId: set.id }).weightKg ??
        planned.get(set.id)?.start.weightKg;

      return {
        ...set,
        start: { ...start, ...ProgramProgression.weightOf(weightKg) },
      };
    });
  }

  static hasSameTarget(
    target: SetKindTarget,
    left: SetTargets,
    right: SetTargets,
  ): boolean {
    if (target === "reps") {
      return (
        left.reps.min === right.reps.min && left.reps.max === right.reps.max
      );
    }

    return left[target] === right[target];
  }

  private static isSameKindOfSet(left: SetTargets, right: SetTargets): boolean {
    return SET_KIND_TARGETS.every((target) =>
      ProgramProgression.hasSameTarget(target, left, right),
    );
  }

  /** The first week's working sets of one kind, the first of them leading the group's reps and weight. */
  private static setGroupsOf(working: readonly PlannedSet[]): PlannedSet[][] {
    return working.reduce<PlannedSet[][]>((groups, set) => {
      const group = groups.find(([leader]) =>
        ProgramProgression.isSameKindOfSet(leader.start, set.start),
      );
      if (!group) return [...groups, [set]];
      group.push(set);

      return groups;
    }, []);
  }

  /** Sets of one kind share their leader's reps and weight every week, so only RIR tells them apart; each set's RIR tapers on its own. */
  private static groupChains(
    rules: ProgressionRules,
    { group, blockWeeks }: ChainedGroup,
  ): [string, SetChain][] {
    const [leader, ...followers] = group;
    const chain = ProgramProgression.chainOf(rules, {
      set: leader,
      blockWeeks,
    });

    return [
      [leader.id, chain],
      ...followers.map((set): [string, SetChain] => {
        const rirs = ProgramProgression.rirWeeks(
          rules,
          set.start.rir,
          blockWeeks,
        );

        return [
          set.id,
          {
            range: chain.range,
            weeks: chain.weeks.map((state, index) => ({
              ...state,
              rir: rirs[index],
            })),
          },
        ];
      }),
    ];
  }

  private static rowProgressionOf(
    row: ExerciseRow,
    context: ProgressionContext,
  ): RowProgression {
    const rules = ProgramProgression.rulesOf(row, context);
    const blockWeeks = Math.max(1, context.block.weeks);
    const firstWeek = RowWeeks.firstWeekSets(row);
    const chained = ProgramProgression.calibratedSetsOf(
      rules,
      row,
      firstWeek.filter((set) => set.kind === "working"),
    );
    const chains = new Map(
      ProgramProgression.setGroupsOf(chained).flatMap((group) =>
        ProgramProgression.groupChains(rules, { group, blockWeeks }),
      ),
    );

    return {
      row,
      rules,
      firstWeek,
      chains,
      referenceWeek: Math.min(
        ProgramProgression.firstLoadingWeek(rules),
        blockWeeks,
      ),
    };
  }

  private static chainSuggestion(
    { range, weeks }: SetChain,
    week: number,
  ): Suggestion {
    const state = weeks[week - 1];
    const reps = state.shownReps ?? {
      min: state.reps,
      max: Math.max(state.reps, range.max),
    };

    return {
      targets: {
        reps: { ...reps },
        rir: state.rir,
        ...ProgramProgression.weightOf(state.weightKg),
      },
      ...(state.note ? { note: state.note } : {}),
    };
  }

  private static firstWeekSetOf(
    progression: RowProgression,
    set: PlannedSet,
  ): PlannedSet | undefined {
    return progression.firstWeek.find((first) => first.id === set.id);
  }

  private static followsWarmUp(
    progression: RowProgression,
    set: PlannedSet,
  ): boolean {
    return (
      ProgramProgression.firstWeekSetOf(progression, set) !== undefined &&
      !progression.chains.has(set.id)
    );
  }

  /** What a set reads before the coach types in this week: its own start when added here, its chain when a working set of week 1. */
  private static directSuggestion(
    progression: RowProgression,
    { set, week }: SetInWeek,
  ): Suggestion {
    const chain = progression.chains.get(set.id);
    if (chain) return ProgramProgression.chainSuggestion(chain, week);

    return { targets: ProgramProgression.cloned(set.start) };
  }

  /** The calibration week has no weight, so a weight typed in it is not read. */
  private static typedInWeek(
    progression: RowProgression,
    { set, week }: SetInWeek,
  ): TypedTargets {
    const typed = RowWeeks.typedAt(progression.row, { week, setId: set.id });
    if (!ProgramProgression.isCalibrationWeek(progression.rules, week)) {
      return typed;
    }
    const { weightKg: _none, ...rest } = typed;

    return rest;
  }

  /** The heaviest working weight of a week, typed or suggested, from the sets that do not themselves follow it. */
  private static heaviestLoad(
    progression: RowProgression,
    week: number,
  ): number | undefined {
    if (ProgramProgression.isCalibrationWeek(progression.rules, week)) {
      return undefined;
    }
    const loads = RowWeeks.plannedSetsAt(progression.row, week)
      .filter(
        (set) =>
          set.kind === "working" &&
          !ProgramProgression.followsWarmUp(progression, set),
      )
      .flatMap((set) => {
        const inWeek = { set, week };
        const weightKg =
          ProgramProgression.typedInWeek(progression, inWeek).weightKg ??
          ProgramProgression.directSuggestion(progression, inWeek).targets
            .weightKg;

        return weightKg === undefined ? [] : [weightKg];
      });

    return loads.length === 0 ? undefined : Math.max(...loads);
  }

  /** A warm-up set's weight follows the week's heaviest working set, rounded to the step. */
  private static warmUpSuggestion(
    progression: RowProgression,
    { set, week }: SetInWeek,
  ): Suggestion {
    const [calibrated] = ProgramProgression.calibratedSetsOf(
      progression.rules,
      progression.row,
      [ProgramProgression.firstWeekSetOf(progression, set) ?? set],
    );
    const first = ProgramProgression.cloned(calibrated.start);
    if (ProgramProgression.isCalibrationWeek(progression.rules, week)) {
      return { targets: { reps: first.reps, rir: first.rir } };
    }
    const load = ProgramProgression.heaviestLoad(progression, week);
    const reference = ProgramProgression.heaviestLoad(
      progression,
      progression.referenceWeek,
    );
    if (
      first.weightKg === undefined ||
      load === undefined ||
      reference === undefined ||
      reference <= 0 ||
      load === reference
    ) {
      return { targets: first };
    }

    return {
      targets: {
        ...first,
        weightKg: WeightSteps.nearestLoad(
          (first.weightKg * load) / reference,
          progression.rules.step,
        ),
      },
    };
  }

  private static isAdded(
    progression: RowProgression,
    { set, week }: SetInWeek,
  ): boolean {
    const earlier =
      week === FIRST_WEEK ? progression.row.startSets : progression.firstWeek;

    return !earlier.some((other) => other.id === set.id);
  }

  private static resolvedSetOf(
    progression: RowProgression,
    inWeek: SetInWeek,
  ): ResolvedSet {
    const { set } = inWeek;
    const typed = ProgramProgression.typedInWeek(progression, inWeek);
    const { targets, note } = ProgramProgression.followsWarmUp(progression, set)
      ? ProgramProgression.warmUpSuggestion(progression, inWeek)
      : ProgramProgression.directSuggestion(progression, inWeek);
    const sourceOf = (target: SetTarget): TargetSource =>
      typed[target] === undefined ? "suggested" : "typed";
    const keepsNote =
      note !== undefined &&
      typed.reps === undefined &&
      typed.weightKg === undefined &&
      set.kind === "working";

    return {
      setId: set.id,
      kind: set.kind,
      added: ProgramProgression.isAdded(progression, inWeek),
      reps: {
        value: { ...(typed.reps ?? targets.reps) },
        source: sourceOf("reps"),
      },
      rir: { value: typed.rir ?? targets.rir, source: sourceOf("rir") },
      weightKg: {
        value: typed.weightKg ?? targets.weightKg,
        source: sourceOf("weightKg"),
      },
      ...(keepsNote ? { note } : {}),
    };
  }

  private static resolvedWeekOf(
    progression: RowProgression,
    week: number,
  ): ResolvedWeek {
    const sets = RowWeeks.plannedSetsAt(progression.row, week).map((set) =>
      ProgramProgression.resolvedSetOf(progression, { set, week }),
    );

    return {
      week,
      sets,
      changed: progression.row.weekChanges?.[week] !== undefined,
    };
  }
}
