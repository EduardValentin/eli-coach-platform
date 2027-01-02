import {
  CyclePhaseTargeting,
  type ClientCycle,
  type CyclePhase,
  type CyclePhaseTargets,
  type DailyTargets,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  CYCLE_PHASE_LABELS,
  formatCalories,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

export type PhaseWeek = {
  phase: CyclePhase;
  change: number;
  /** The base targets with the phase's daily calories; macro shares unchanged. */
  targets: DailyTargets;
  takesExtras: boolean;
};

type PhaseWeekFacts = {
  dailyTargets: DailyTargets | undefined;
  cyclePhases: CyclePhaseTargets | undefined;
  client: ClientCycle;
};

/** The phases the coach can choose, in cycle order. Empty when the client has one target every day. */
export function phaseWeeksOf({
  dailyTargets,
  cyclePhases,
  client,
}: PhaseWeekFacts): PhaseWeek[] {
  const cycle = CyclePhaseTargeting.cycleInUse(cyclePhases, client);
  if (
    !dailyTargets ||
    !cyclePhases ||
    CyclePhaseTargeting.detailsOf(cycle) === null
  ) {
    return [];
  }
  const { dailyCalories } = dailyTargets;
  const { calorieChanges } = cyclePhases;

  return CyclePhaseTargeting.phasesChangingTargets(
    dailyCalories,
    calorieChanges,
  ).map((phase) => {
    const change = calorieChanges[phase];

    return {
      phase,
      change,
      targets: {
        ...dailyTargets,
        dailyCalories: CyclePhaseTargeting.caloriesWith(dailyCalories, change),
      },
      takesExtras: CyclePhaseTargeting.takesExtras(dailyCalories, change),
    };
  });
}

export function phaseWeekLabel({ phase, change }: PhaseWeek): string {
  const sign = change > 0 ? "+" : "\u2212";

  return `${CYCLE_PHASE_LABELS[phase]} ${sign}${formatCalories(Math.abs(change))} kcal`;
}

export function extrasTitle(phase: CyclePhase): string {
  return `${CYCLE_PHASE_LABELS[phase]} extras`;
}
