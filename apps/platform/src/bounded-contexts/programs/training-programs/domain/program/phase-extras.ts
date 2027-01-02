import type { CyclePhase } from "./cycle-phase-port";
import {
  MOST_ITEMS_IN_A_MEAL,
  type MealPlan,
  type PhaseExtra,
  type PlacedItem,
} from "./meal-filling";
import { isMealWellFormed, MEAL_TIMES, minutesOf } from "./meal-rules";

export const MOST_EXTRAS_IN_A_PHASE = 5;

const NEW_EXTRA_NAME = "Extra snack";
const QUARTER_HOURS_AFTER_LATEST = 6;

type PhaseExtrasOptions = { newId: () => string };

/** The food a cycle phase adds to every one of its days, on top of the base week. */
export class PhaseExtras {
  constructor(private readonly options: PhaseExtrasOptions) {}

  withNew(
    plan: MealPlan,
    phase: CyclePhase,
  ): { plan: MealPlan; added: PhaseExtra } | undefined {
    if (PhaseExtras.of(plan, phase).length >= MOST_EXTRAS_IN_A_PHASE) {
      return undefined;
    }

    const added: PhaseExtra = {
      id: this.options.newId(),
      phase,
      name: NEW_EXTRA_NAME,
      time: PhaseExtras.timeForNew(plan, phase),
      items: [],
    };

    return {
      plan: { ...plan, phaseExtras: [...(plan.phaseExtras ?? []), added] },
      added,
    };
  }

  static of(plan: MealPlan, phase: CyclePhase): PhaseExtra[] {
    return (plan.phaseExtras ?? [])
      .filter((extra) => extra.phase === phase)
      .sort(
        (earlier, later) => minutesOf(earlier.time) - minutesOf(later.time),
      );
  }

  static filledOf(plan: MealPlan, phase: CyclePhase): PhaseExtra[] {
    return PhaseExtras.of(plan, phase).filter(({ items }) => items.length > 0);
  }

  static renamed(plan: MealPlan, extraId: string, name: string): MealPlan {
    return PhaseExtras.withExtraChanged(plan, extraId, (extra) => ({
      ...extra,
      name: name.trim(),
    }));
  }

  static retimed(plan: MealPlan, extraId: string, time: string): MealPlan {
    return PhaseExtras.withExtraChanged(plan, extraId, (extra) => ({
      ...extra,
      time,
    }));
  }

  static without(plan: MealPlan, extraId: string): MealPlan {
    const { phaseExtras = [], ...rest } = plan;
    const kept = phaseExtras.filter(({ id }) => id !== extraId);

    return kept.length > 0 ? { ...rest, phaseExtras: kept } : rest;
  }

  static withItem(plan: MealPlan, extraId: string, item: PlacedItem): MealPlan {
    const extra = plan.phaseExtras?.find(({ id }) => id === extraId);
    if (!extra || extra.items.length >= MOST_ITEMS_IN_A_MEAL) return plan;

    return PhaseExtras.withExtraChanged(plan, extraId, () => ({
      ...extra,
      items: [...extra.items, item],
    }));
  }

  /** The other extra of the same phase already at this time. */
  static takenBy(
    plan: MealPlan,
    extra: PhaseExtra,
    time: string,
  ): PhaseExtra | undefined {
    return PhaseExtras.of(plan, extra.phase).find(
      (other) => other.id !== extra.id && other.time === time,
    );
  }

  static isWellFormed(plan: MealPlan): boolean {
    const { phaseExtras = [] } = plan;

    return (
      plan.phaseExtras?.length !== 0 &&
      new Set(phaseExtras.map(({ id }) => id)).size === phaseExtras.length &&
      phaseExtras.every(
        (extra) =>
          isMealWellFormed(extra) &&
          extra.items.length <= MOST_ITEMS_IN_A_MEAL &&
          PhaseExtras.of(plan, extra.phase).length <= MOST_EXTRAS_IN_A_PHASE &&
          PhaseExtras.takenBy(plan, extra, extra.time) === undefined,
      )
    );
  }

  private static withExtraChanged(
    plan: MealPlan,
    extraId: string,
    change: (extra: PhaseExtra) => PhaseExtra,
  ): MealPlan {
    if (plan.phaseExtras === undefined) return plan;

    return {
      ...plan,
      phaseExtras: plan.phaseExtras.map((extra) =>
        extra.id === extraId ? change(extra) : extra,
      ),
    };
  }

  private static timeForNew(plan: MealPlan, phase: CyclePhase): string {
    const taken = [...plan.meals, ...PhaseExtras.of(plan, phase)].map(
      ({ time }) => MEAL_TIMES.indexOf(time),
    );
    const latest = Math.max(...taken);
    const free = [...MEAL_TIMES.keys()].filter(
      (quarter) => !taken.includes(quarter),
    );
    const chosen =
      free.find((quarter) => quarter >= latest + QUARTER_HOURS_AFTER_LATEST) ??
      free.find((quarter) => quarter > latest) ??
      free[0];

    return MEAL_TIMES[chosen];
  }
}
