import {
  CyclePhaseTargeting,
  DailyTargetsCalculation,
  NO_CALORIE_CHANGES,
  TargetWarnings,
  type CyclePhaseTargets,
  type DailyTargets,
  type TargetFacts,
  type TargetWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CaloriesCard } from "./calories-card";
import { CyclePhasesCard } from "./cycle-phases-card";
import { useEditorAnnouncer } from "./editor-announcer";
import { MacrosCard } from "./macros-card";
import { TargetWarningList, targetWarningText } from "./target-warning-list";
import type { DraftView } from "./use-builder-state";

type DailyTargetsPageProps = {
  client: DraftView["client"];
  facts: DraftView["nutritionFacts"];
  cycle: DraftView["cycle"];
  stored: DailyTargets | undefined;
  cyclePhases: CyclePhaseTargets | undefined;
  onChange: (targets: DailyTargets) => void;
  onCyclePhasesChange: (cyclePhases: CyclePhaseTargets) => void;
};

type Fact = { name: string; amount: number | null; unit: string };

function factsShown({ ageYears, heightCm, weightKg }: TargetFacts): Fact[] {
  return [
    { name: "Age", amount: ageYears, unit: "years" },
    { name: "Height", amount: heightCm, unit: "cm" },
    { name: "Weight", amount: weightKg, unit: "kg" },
  ];
}

function FactText({ fact: { name, amount, unit } }: { fact: Fact }) {
  if (amount !== null) return <span>{`${amount} ${unit}`}</span>;

  return (
    <>
      <span aria-hidden="true">{`— ${unit}`}</span>
      <span className="sr-only">{`${name} not known`}</span>
    </>
  );
}

function FactsLine({ facts }: { facts: TargetFacts }) {
  return (
    <ul className="flex flex-wrap gap-x-3 text-md tabular-nums text-text-primary">
      {factsShown(facts).map((fact, index) => (
        <li className="flex gap-x-3" key={fact.name}>
          {index > 0 && <span aria-hidden="true">·</span>}
          <FactText fact={fact} />
        </li>
      ))}
    </ul>
  );
}

function warnsOfNothingNew(
  warning: TargetWarning,
  known: TargetWarning | undefined,
): boolean {
  if (
    warning.code === "phases-below-resting-rate" &&
    known?.code === "phases-below-resting-rate"
  ) {
    return warning.phases.every((phase) => known.phases.includes(phase));
  }

  return known !== undefined;
}

function newlyWarned(
  known: readonly TargetWarning[],
  warnings: readonly TargetWarning[],
): TargetWarning[] {
  return warnings.filter(
    (warning) =>
      !warnsOfNothingNew(
        warning,
        known.find(({ code }) => code === warning.code),
      ),
  );
}

function anyCleared(
  known: readonly TargetWarning[],
  warnings: readonly TargetWarning[],
): boolean {
  return known.some(
    ({ code }) => !warnings.some((warning) => warning.code === code),
  );
}

/** The client's daily calories, macros and calories by cycle phase, with the facts the numbers on screen were worked out from. */
export function DailyTargetsPage({
  client,
  facts,
  cycle,
  stored,
  cyclePhases,
  onChange,
  onCyclePhasesChange,
}: DailyTargetsPageProps) {
  const announce = useEditorAnnouncer();
  const calculation = new DailyTargetsCalculation({
    ...facts,
    gender: client.gender,
  });
  const targets = calculation.shown(stored);
  const cycleInUse = cycleInUseWith(cyclePhases);
  const warnings = warningsFor(targets, cyclePhases);

  function cycleInUseWith(phases: CyclePhaseTargets | undefined) {
    return CyclePhaseTargeting.cycleInUse(phases, {
      ...cycle,
      gender: client.gender,
    });
  }

  function warningsFor(
    daily: DailyTargets,
    phases: CyclePhaseTargets | undefined,
  ): TargetWarning[] {
    const phasesInUse = CyclePhaseTargeting.detailsOf(cycleInUseWith(phases))
      ? (phases?.calorieChanges ?? NO_CALORIE_CHANGES)
      : null;

    return TargetWarnings.of(facts, daily, phasesInUse);
  }

  function announceWarnings(nextWarnings: readonly TargetWarning[]) {
    const appeared = newlyWarned(warnings, nextWarnings);

    if (appeared.length > 0) {
      announce(
        appeared
          .map((warning) => targetWarningText(warning, client.firstName))
          .join(" "),
      );
    } else if (anyCleared(warnings, nextWarnings)) {
      announce("Warning cleared.");
    }
  }

  function change(next: DailyTargets) {
    announceWarnings(warningsFor(next, cyclePhases));
    onChange(next);
  }

  function changeCyclePhases(next: CyclePhaseTargets) {
    announceWarnings(warningsFor(targets, next));
    onCyclePhasesChange(next);
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-heading text-display-md font-semibold tracking-tight text-text-primary">
          Daily targets
        </h2>
        <FactsLine facts={targets.facts} />
      </div>
      <TargetWarningList firstName={client.firstName} warnings={warnings} />
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <CaloriesCard
          calculation={calculation}
          gender={client.gender}
          onChange={change}
          targets={targets}
        />
        <MacrosCard onChange={change} targets={targets} />
      </div>
      {cycleInUse.cycleMode === "adapted" && (
        <CyclePhasesCard
          cycle={cycleInUse}
          cyclePhases={cyclePhases}
          dailyCalories={targets.dailyCalories}
          onChange={changeCyclePhases}
          today={cycle.today}
        />
      )}
    </div>
  );
}
