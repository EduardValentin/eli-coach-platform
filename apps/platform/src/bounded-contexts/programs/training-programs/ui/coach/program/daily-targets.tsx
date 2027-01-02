import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  CyclePhaseTargeting,
  DailyTargetsCalculation,
  NO_CALORIE_CHANGES,
  TargetWarnings,
  type CyclePhaseTargets,
  type DailyTargets,
  type NewWeight,
  type OwnFormulaNumbers,
  type TargetFacts,
  type TargetWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CaloriesCard } from "./calories-card";
import { CyclePhasesCard } from "./cycle-phases-card";
import { useEditorAnnouncer } from "./editor-announcer";
import { copyOf } from "./formula-select";
import { MacrosCard } from "./macros-card";
import { ManageFormulasDialog } from "./manage-formulas-dialog";
import { NewFormulaDialog } from "./new-formula-dialog";
import { NewWeightNotice, NoticeStack } from "./nutrition-notices";
import { usePlaceHeading } from "./place-heading";
import { TargetWarningList, targetWarningText } from "./target-warning-list";
import type { DraftView } from "./use-builder-state";

type DailyTargetsPageProps = {
  client: DraftView["client"];
  facts: DraftView["nutritionFacts"];
  cycle: DraftView["cycle"];
  stored: DailyTargets | undefined;
  ownFormulas: OwnFormulaView[];
  cyclePhases: CyclePhaseTargets | undefined;
  newWeight: NewWeight | null;
  /** Stand under the new-weight notice. */
  notices?: ReactNode;
  onChange: (targets: DailyTargets) => void;
  onCyclePhasesChange: (cyclePhases: CyclePhaseTargets) => void;
  onDismissWeight: () => void;
};

type FormulaDialog = "none" | "new" | "manage";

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
  ownFormulas,
  cyclePhases,
  newWeight,
  notices,
  onChange,
  onCyclePhasesChange,
  onDismissWeight,
}: DailyTargetsPageProps) {
  const [formulaDialog, setFormulaDialog] = useState<FormulaDialog>("none");
  const formulaSelectRef = useRef<HTMLButtonElement>(null);
  const noticeStack = useRef<HTMLDivElement>(null);
  const placeHeading = usePlaceHeading();
  const announce = useEditorAnnouncer();
  const calculation = new DailyTargetsCalculation({
    ...facts,
    gender: client.gender,
  });
  const targets = calculation.shown(stored);
  const suggested =
    newWeight && calculation.withWeight(targets, newWeight.weightKg);
  const clientName = `${client.firstName} ${client.lastName}`;
  const formulaDialogProps = {
    client: { name: clientName },
    onClose: () => setFormulaDialog("none"),
    previewOf: (numbers: OwnFormulaNumbers) =>
      calculation.ownRestingRateFor(targets, numbers),
    returnFocusTo: formulaSelectRef,
  };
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

  function warningNewsIn(
    nextWarnings: readonly TargetWarning[],
  ): string | null {
    const appeared = newlyWarned(warnings, nextWarnings);

    if (appeared.length > 0) {
      return appeared
        .map((warning) => targetWarningText(warning, client.firstName))
        .join(" ");
    }

    return anyCleared(warnings, nextWarnings) ? "Warning cleared." : null;
  }

  function announceWarnings(nextWarnings: readonly TargetWarning[]) {
    const news = warningNewsIn(nextWarnings);
    if (news) announce(news);
  }

  function change(next: DailyTargets) {
    announceWarnings(warningsFor(next, cyclePhases));
    onChange(next);
  }

  // One message, because a second announcement would replace the first.
  function takeSuggested(next: DailyTargets) {
    const news = warningNewsIn(warningsFor(next, cyclePhases));
    announce(
      news ? `Suggested targets in use. ${news}` : "Suggested targets in use",
    );
    onChange(next);
  }

  function dismissWeight() {
    flushSync(onDismissWeight);
    const nextControl =
      noticeStack.current?.querySelector<HTMLElement>("button");
    (nextControl ?? placeHeading.current)?.focus();
    announce("Suggested targets dismissed");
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
      {(newWeight || notices) && (
        <NoticeStack ref={noticeStack}>
          {newWeight && suggested && (
            <NewWeightNotice
              current={targets}
              onDismiss={dismissWeight}
              onUse={() => takeSuggested(suggested)}
              suggested={suggested}
              weight={newWeight}
            />
          )}
          {notices}
        </NoticeStack>
      )}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <CaloriesCard
          calculation={calculation}
          formulaChoice={{
            clientName,
            onManageFormulas: () => setFormulaDialog("manage"),
            onNewFormula: () => setFormulaDialog("new"),
            ownFormulas,
            triggerRef: formulaSelectRef,
          }}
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
      <NewFormulaDialog
        {...formulaDialogProps}
        onSavedAndUsed={(formula) =>
          change(calculation.withOwnFormula(targets, copyOf(formula)))
        }
        open={formulaDialog === "new"}
      />
      <ManageFormulasDialog
        {...formulaDialogProps}
        open={formulaDialog === "manage"}
        ownFormulas={ownFormulas}
      />
    </div>
  );
}
