import { CalendarDay } from "./calendar-day";
import type { ClientGender } from "./client-identity-port";
import { CycleEstimate } from "./cycle-estimate";
import {
  CYCLE_PHASES,
  type CycleDetails,
  type CyclePhase,
} from "./cycle-phase-port";
import { DailyTargetsCalculation } from "./daily-targets";

export type CycleMode = "adapted" | "general";

export type PhaseCalorieChanges = Record<CyclePhase, number>;

export type PublishedCycle = {
  cycleMode: CycleMode;
  lastPeriodStart: string | null;
  cycleLengthDays: number | null;
};

export type CyclePhaseTargets = {
  calorieChanges: PhaseCalorieChanges;
  correctedCycle?: CycleDetails;
  publishedCycle?: PublishedCycle;
};

export type ClientCycle = {
  gender: ClientGender;
  cycleMode: CycleMode | null;
  lastPeriodStart: string | null;
  cycleLengthDays: number | null;
};

export const NO_CALORIE_CHANGES: PhaseCalorieChanges = {
  menstrual: 0,
  follicular: 0,
  ovulatory: 0,
  luteal: 0,
};

export class CyclePhaseTargeting {
  static cycleInUse(
    targets: CyclePhaseTargets | undefined,
    client: ClientCycle,
  ): PublishedCycle {
    if (client.gender === "male" || client.cycleMode !== "adapted") {
      return {
        cycleMode: "general",
        lastPeriodStart: null,
        cycleLengthDays: null,
      };
    }
    const { lastPeriodStart, cycleLengthDays } =
      targets?.correctedCycle ?? client;

    return {
      cycleMode: "adapted",
      lastPeriodStart: CyclePhaseTargeting.isRealDay(lastPeriodStart)
        ? lastPeriodStart
        : null,
      cycleLengthDays: CyclePhaseTargeting.isUsableLength(cycleLengthDays)
        ? cycleLengthDays
        : null,
    };
  }

  static detailsOf({
    cycleMode,
    lastPeriodStart,
    cycleLengthDays,
  }: PublishedCycle): CycleDetails | null {
    if (
      cycleMode === "general" ||
      lastPeriodStart === null ||
      cycleLengthDays === null
    ) {
      return null;
    }

    return { lastPeriodStart, cycleLengthDays };
  }

  static withCalorieChange(
    targets: CyclePhaseTargets | undefined,
    phase: CyclePhase,
    kcal: number,
  ): CyclePhaseTargets {
    return {
      ...targets,
      calorieChanges: {
        ...(targets?.calorieChanges ?? NO_CALORIE_CHANGES),
        [phase]: kcal,
      },
    };
  }

  static withCorrectedCycle(
    targets: CyclePhaseTargets | undefined,
    details: CycleDetails,
  ): CyclePhaseTargets {
    return {
      calorieChanges: NO_CALORIE_CHANGES,
      ...targets,
      correctedCycle: details,
    };
  }

  static caloriesWith(
    dailyCalories: number | null,
    change: number,
  ): number | null {
    if (dailyCalories === null) {
      return null;
    }
    const calories = dailyCalories + change;

    return DailyTargetsCalculation.allowsDailyCalories(calories)
      ? calories
      : null;
  }

  /** The phases whose day differs from the base: a change other than zero that keeps the daily calories allowed. Empty without daily calories. */
  static phasesChangingTargets(
    dailyCalories: number | null,
    changes: PhaseCalorieChanges,
  ): CyclePhase[] {
    return CYCLE_PHASES.filter(
      (phase) =>
        changes[phase] !== 0 &&
        CyclePhaseTargeting.caloriesWith(dailyCalories, changes[phase]) !==
          null,
    );
  }

  /** A phase takes extras when it changes the targets upwards. */
  static takesExtras(dailyCalories: number | null, change: number): boolean {
    return (
      change > 0 &&
      CyclePhaseTargeting.caloriesWith(dailyCalories, change) !== null
    );
  }

  /** With no daily calories yet, a change is allowed when some daily calories could take it. */
  static allowsCalorieChange(
    dailyCalories: number | null,
    change: number,
  ): boolean {
    if (dailyCalories === null) {
      return DailyTargetsCalculation.allowsDailyCalories(1 + Math.abs(change));
    }

    return CyclePhaseTargeting.caloriesWith(dailyCalories, change) !== null;
  }

  static isWellFormed({
    calorieChanges,
    correctedCycle,
    publishedCycle,
  }: CyclePhaseTargets): boolean {
    return (
      publishedCycle === undefined &&
      CYCLE_PHASES.every((phase) =>
        CyclePhaseTargeting.allowsCalorieChange(null, calorieChanges[phase]),
      ) &&
      (correctedCycle === undefined ||
        CyclePhaseTargeting.isCorrectionWellFormed(correctedCycle))
    );
  }

  static asPublished(
    targets: CyclePhaseTargets,
    client: ClientCycle,
  ): CyclePhaseTargets {
    return {
      ...targets,
      publishedCycle: CyclePhaseTargeting.cycleInUse(targets, client),
    };
  }

  static forNextDraft(targets: CyclePhaseTargets): CyclePhaseTargets {
    const { publishedCycle: _publishedCycle, ...kept } = targets;

    return kept;
  }

  private static isCorrectionWellFormed({
    lastPeriodStart,
    cycleLengthDays,
  }: CycleDetails): boolean {
    return (
      CyclePhaseTargeting.isRealDay(lastPeriodStart) &&
      CyclePhaseTargeting.isUsableLength(cycleLengthDays)
    );
  }

  private static isRealDay(isoDay: string | null): boolean {
    return isoDay !== null && CalendarDay.fromIso(isoDay) !== null;
  }

  private static isUsableLength(days: number | null): boolean {
    return days !== null && CycleEstimate.allowsCycleLength(days);
  }
}
