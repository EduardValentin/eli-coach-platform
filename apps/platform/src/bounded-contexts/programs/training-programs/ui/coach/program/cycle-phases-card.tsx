import { Pencil, Plus } from "lucide-react";
import { useId, useRef, useState } from "react";

import { cn } from "~/shared/design-system/lib";
import { Button, cardVariants } from "~/shared/design-system/primitives";

import {
  CYCLE_PHASES,
  CyclePhaseTargeting,
  NO_CALORIE_CHANGES,
  type CyclePhase,
  type CyclePhaseTargets,
  type PublishedCycle,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  calendarDayOf,
  dayMonthText,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";

import { CycleDetailsDialog } from "./cycle-details-dialog";
import { CYCLE_PHASE_LABELS } from "./cycle-phase-labels";
import { useRowTextField } from "./row-text-field";
import {
  formatCalorieChange,
  formatCalories,
  parseCalorieChange,
} from "./target-figures";
import { UnknownFigure } from "./unknown-figure";

type CyclePhasesCardProps = {
  cycle: PublishedCycle;
  today: string;
  dailyCalories: number | null;
  cyclePhases: CyclePhaseTargets | undefined;
  onChange: (cyclePhases: CyclePhaseTargets) => void;
};

const WHOLE_PROBLEM =
  "Enter whole calories to add or remove, such as 150 or -150.";
const RANGE_PROBLEM = "Enter a number that gives this phase 1 to 9,999 kcal.";

const PHASE_FILL_CLASS: Record<CyclePhase, string> = {
  menstrual: "bg-cycle-menstrual",
  follicular: "bg-cycle-follicular",
  ovulatory: "bg-cycle-ovulatory",
  luteal: "bg-cycle-luteal",
};

function lastPeriodText(lastPeriodStart: string): string {
  const day = calendarDayOf(lastPeriodStart, "UTC");

  return `Last period · ${dayMonthText(day)} ${day.parts().year}`;
}

function CycleActionContent({
  lastPeriodStart,
  cycleLengthDays,
}: PublishedCycle) {
  if (lastPeriodStart === null || cycleLengthDays === null) {
    return (
      <>
        <Plus aria-hidden="true" />
        {lastPeriodStart === null ? "Add last period" : "Add cycle length"}
      </>
    );
  }

  return (
    <>
      <span>
        {lastPeriodText(lastPeriodStart)}{" "}
        <span className="sr-only">edit cycle details</span>
      </span>
      <Pencil aria-hidden="true" />
    </>
  );
}

type PhaseTargetProps = {
  phase: CyclePhase;
  change: number;
  dailyCalories: number | null;
  onChange: (kcal: number) => void;
};

function PhaseTarget({
  phase,
  change,
  dailyCalories,
  onChange,
}: PhaseTargetProps) {
  const label = CYCLE_PHASE_LABELS[phase];
  const calories = CyclePhaseTargeting.caloriesWith(dailyCalories, change);
  const outOfRange = dailyCalories !== null && calories === null;

  /** The saved number stays valid text even when the daily calories have moved away from it. */
  function parse(text: string): number | null {
    const kcal = parseCalorieChange(text);
    if (kcal === null || kcal === change) return kcal;

    return CyclePhaseTargeting.allowsCalorieChange(dailyCalories, kcal)
      ? kcal
      : null;
  }

  const { field, problem } = useRowTextField<number>({
    className: "w-32 md:w-30",
    commitOn: "blur",
    format: formatCalorieChange,
    label: `${label}, calories to add or remove`,
    onCommit: onChange,
    parse,
    problem: (text) =>
      parseCalorieChange(text) === null ? WHOLE_PROBLEM : RANGE_PROBLEM,
    problemRole: "alert",
    standingProblem: outOfRange ? RANGE_PROBLEM : undefined,
    suffix: "kcal",
    suffixPlacement: "inside",
    value: change,
  });

  return (
    <li className="group/phase relative @max-[36rem]:py-4 @max-[36rem]:not-last:border-b @max-[36rem]:not-last:border-border-default @max-[36rem]:first:pt-0 @max-[36rem]:last:pb-0">
      <span
        aria-hidden="true"
        className="absolute inset-y-0 -left-6 hidden border-l border-border-default @min-[36rem]:group-even/phase:block @min-[60rem]:group-not-first/phase:block"
      />
      <p className="flex items-center gap-2 text-base font-semibold text-text-primary">
        <span
          aria-hidden="true"
          className={cn(
            "size-2.5 shrink-0 rounded-full",
            PHASE_FILL_CLASS[phase],
          )}
        />
        {label}
      </p>
      <div className="mt-4 flex items-center justify-between gap-2">
        {field}
        <p className="text-md font-semibold whitespace-nowrap text-text-primary tabular-nums">
          <span className="sr-only">{`${label} calories: `}</span>
          {calories === null ? (
            <UnknownFigure />
          ) : (
            `${formatCalories(calories)} kcal`
          )}
        </p>
      </div>
      {problem && <div className="mt-2">{problem}</div>}
    </li>
  );
}

/** Calories added to or removed from the daily calories in each phase of her cycle. */
export function CyclePhasesCard({
  cycle,
  today,
  dailyCalories,
  cyclePhases,
  onChange,
}: CyclePhasesCardProps) {
  const headingId = useId();
  const action = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const { lastPeriodStart, cycleLengthDays } = cycle;
  const changes = cyclePhases?.calorieChanges ?? NO_CALORIE_CHANGES;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(cardVariants({ variant: "panel" }), "mt-6 p-4 sm:p-6")}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3
          className="font-heading text-display-sm font-semibold tracking-tight text-text-primary"
          id={headingId}
        >
          Cycle phases
        </h3>
        <Button
          onClick={() => setEditing(true)}
          ref={action}
          size="inline"
          variant="ghost-brand"
          weight="semibold"
        >
          <CycleActionContent {...cycle} />
        </Button>
      </div>
      {CyclePhaseTargeting.detailsOf(cycle) && (
        <div className="@container mt-6">
          <ul className="grid grid-cols-1 @min-[36rem]:grid-cols-2 @min-[36rem]:gap-x-12 @min-[36rem]:gap-y-6 @min-[60rem]:grid-cols-4">
            {CYCLE_PHASES.map((phase) => (
              <PhaseTarget
                change={changes[phase]}
                dailyCalories={dailyCalories}
                key={phase}
                onChange={(kcal) =>
                  onChange(
                    CyclePhaseTargeting.withCalorieChange(
                      cyclePhases,
                      phase,
                      kcal,
                    ),
                  )
                }
                phase={phase}
              />
            ))}
          </ul>
        </div>
      )}
      <CycleDetailsDialog
        cycleLengthDays={cycleLengthDays}
        lastPeriodStart={lastPeriodStart}
        onOpenChange={setEditing}
        onSave={(details) =>
          onChange(CyclePhaseTargeting.withCorrectedCycle(cyclePhases, details))
        }
        open={editing}
        returnFocusTo={action}
        today={today}
      />
    </section>
  );
}
