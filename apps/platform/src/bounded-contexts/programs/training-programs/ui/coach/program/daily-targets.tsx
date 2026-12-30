import { useRef, useState } from "react";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  DailyTargetsCalculation,
  TargetWarnings,
  type DailyTargets,
  type OwnFormulaNumbers,
  type TargetFacts,
  type TargetWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CaloriesCard } from "./calories-card";
import { useEditorAnnouncer } from "./editor-announcer";
import { copyOf } from "./formula-select";
import { MacrosCard } from "./macros-card";
import { ManageFormulasDialog } from "./manage-formulas-dialog";
import { NewFormulaDialog } from "./new-formula-dialog";
import { TargetWarningList, targetWarningText } from "./target-warning-list";
import type { DraftView } from "./use-builder-state";

type DailyTargetsPageProps = {
  client: DraftView["client"];
  facts: DraftView["nutritionFacts"];
  stored: DailyTargets | undefined;
  ownFormulas: OwnFormulaView[];
  onChange: (targets: DailyTargets) => void;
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

function warningsBeyond(
  known: readonly TargetWarning[],
  warnings: readonly TargetWarning[],
): TargetWarning[] {
  return warnings.filter(
    ({ code }) => !known.some((warning) => warning.code === code),
  );
}

/** The client's daily calories and macros, with the facts the numbers on screen were worked out from. */
export function DailyTargetsPage({
  client,
  facts,
  stored,
  ownFormulas,
  onChange,
}: DailyTargetsPageProps) {
  const [formulaDialog, setFormulaDialog] = useState<FormulaDialog>("none");
  const formulaSelectRef = useRef<HTMLButtonElement>(null);
  const announce = useEditorAnnouncer();
  const calculation = new DailyTargetsCalculation({
    ...facts,
    gender: client.gender,
  });
  const targets = calculation.shown(stored);
  const clientName = `${client.firstName} ${client.lastName}`;
  const warnings = TargetWarnings.of(facts, targets);
  const formulaDialogProps = {
    client: { name: clientName },
    onClose: () => setFormulaDialog("none"),
    previewOf: (numbers: OwnFormulaNumbers) =>
      calculation.ownRestingRateFor(targets, numbers),
    returnFocusTo: formulaSelectRef,
  };

  function change(next: DailyTargets) {
    const nextWarnings = TargetWarnings.of(facts, next);
    const appeared = warningsBeyond(warnings, nextWarnings);

    if (appeared.length > 0) {
      announce(
        appeared
          .map((warning) => targetWarningText(warning, client.firstName))
          .join(" "),
      );
    } else if (warningsBeyond(nextWarnings, warnings).length > 0) {
      announce("Warning cleared.");
    }
    onChange(next);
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
