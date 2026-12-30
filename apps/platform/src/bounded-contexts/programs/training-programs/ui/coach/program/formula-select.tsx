import { Info, Plus, Settings2 } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";

import {
  InlineProblem,
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "~/shared/design-system/primitives";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  DailyTargetsCalculation,
  OWN_FORMULA_NUMBER_KEYS,
  type DailyTargets,
  type OwnFormulaCopy,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { formatCalories } from "./target-figures";

type FormulaSelectProps = {
  calculation: DailyTargetsCalculation;
  targets: DailyTargets;
  ownFormulas: OwnFormulaView[];
  clientName: string;
  onChange: (targets: DailyTargets) => void;
  onNewFormula: () => void;
  onManageFormulas: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
};

type OwnFormulaStanding = "recommended" | "current" | "changed" | "deleted";

const RECOMMENDED_LABEL = "Mifflin-St Jeor (recommended)";
const RECOMMENDED = "recommended";
/** Matches no item, so the list checks nothing while the draft's copy is not one of her formulas. */
const COPY_ONLY = "copy-only";
const NEW_FORMULA = "new-formula";
const MANAGE_FORMULAS = "manage-formulas";

const STANDING_NOTES: Record<OwnFormulaStanding, string | null> = {
  recommended: null,
  current: null,
  changed: "Changed since you chose it",
  deleted: "Deleted since you chose it",
};

/** How the draft's copy stands against her saved formulas. */
export function ownFormulaStanding(
  copy: OwnFormulaCopy | undefined,
  ownFormulas: OwnFormulaView[],
): OwnFormulaStanding {
  if (!copy) return "recommended";

  const saved = ownFormulas.find(({ id }) => id === copy.formulaId);
  if (!saved) return "deleted";

  const isSame =
    saved.name === copy.name &&
    OWN_FORMULA_NUMBER_KEYS.every((key) => saved[key] === copy[key]);

  return isSame ? "current" : "changed";
}

function selectedValue(
  copy: OwnFormulaCopy | undefined,
  standing: OwnFormulaStanding,
): string {
  if (!copy) return RECOMMENDED;

  return standing === "current" ? copy.formulaId : COPY_ONLY;
}

function copyOf({ id, ...formula }: OwnFormulaView): OwnFormulaCopy {
  return { formulaId: id, ...formula };
}

function isRefused(kcal: number | null): kcal is number {
  return kcal !== null && kcal <= 0;
}

/** The Formula row's label, select, note and reason. */
export function FormulaSelect({
  calculation,
  targets,
  ownFormulas,
  clientName,
  onChange,
  onNewFormula,
  onManageFormulas,
  triggerRef,
}: FormulaSelectProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const problemId = `${id}-problem`;
  const [open, setOpen] = useState(false);
  const [refusedId, setRefusedId] = useState<string | null>(null);
  const actionOnClose = useRef<(() => void) | null>(null);

  const { ownFormula } = targets;
  const standing = ownFormulaStanding(ownFormula, ownFormulas);
  const value = selectedValue(ownFormula, standing);
  const note = STANDING_NOTES[standing];

  const chosenKcal = ownFormula
    ? DailyTargetsCalculation.ownRestingRateOf(targets.facts, ownFormula)
    : null;
  const refused = ownFormulas.find((formula) => formula.id === refusedId);
  const refusedKcal = refused
    ? calculation.ownRestingRateFor(targets, refused)
    : null;
  const problemKcal = isRefused(refusedKcal) ? refusedKcal : chosenKcal;
  const hasProblem = isRefused(problemKcal);

  function choose(next: string) {
    if (next === NEW_FORMULA || next === MANAGE_FORMULAS) {
      // Letters typed on the closed select also land here, and must not open a dialog.
      if (!open) return;
      setRefusedId(null);
      actionOnClose.current =
        next === NEW_FORMULA ? onNewFormula : onManageFormulas;
      return;
    }

    if (next === RECOMMENDED) {
      setRefusedId(null);
      onChange(calculation.withRecommendedFormula(targets));
      return;
    }

    const formula = ownFormulas.find((candidate) => candidate.id === next);
    if (!formula) return;
    if (isRefused(calculation.ownRestingRateFor(targets, formula))) {
      setRefusedId(formula.id);
      return;
    }
    setRefusedId(null);
    onChange(calculation.withOwnFormula(targets, copyOf(formula)));
  }

  function runActionOnClose() {
    const action = actionOnClose.current;
    actionOnClose.current = null;
    action?.();
  }

  /** The select reports no change when she chooses the formula already in use. */
  function choosingAgain(itemValue: string) {
    if (itemValue !== value) return {};

    return {
      onKeyDown: ({ key }: KeyboardEvent) => {
        if (key === "Enter" || key === " ") setRefusedId(null);
      },
      onPointerUp: () => setRefusedId(null),
    };
  }

  return (
    <>
      <label className="text-md text-text-primary" htmlFor={id}>
        Formula
      </label>
      <div className="ml-auto max-w-full min-w-52">
        <Select
          onOpenChange={setOpen}
          onValueChange={choose}
          open={open}
          value={value}
        >
          <SelectTrigger
            aria-describedby={
              [note && noteId, hasProblem && problemId]
                .filter(Boolean)
                .join(" ") || undefined
            }
            aria-invalid={isRefused(chosenKcal) || undefined}
            id={id}
            ref={triggerRef}
          >
            <SelectValue>
              <span className="truncate">
                {ownFormula?.name ?? RECOMMENDED_LABEL}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            className="max-w-(--radix-select-content-available-width) wrap-anywhere"
            onCloseAutoFocus={runActionOnClose}
          >
            <SelectItem value={RECOMMENDED} {...choosingAgain(RECOMMENDED)}>
              {RECOMMENDED_LABEL}
            </SelectItem>
            {ownFormulas.map((formula) => (
              <SelectItem
                key={formula.id}
                value={formula.id}
                {...choosingAgain(formula.id)}
              >
                {formula.name}
              </SelectItem>
            ))}
            <SelectSeparator />
            <SelectItem value={NEW_FORMULA}>
              <Plus aria-hidden="true" className="shrink-0" size={16} />
              New formula
            </SelectItem>
            {ownFormulas.length > 0 && (
              <SelectItem value={MANAGE_FORMULAS}>
                <Settings2 aria-hidden="true" className="shrink-0" size={16} />
                Manage formulas
              </SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      {note && (
        <p
          className="flex basis-full items-start justify-end gap-2 text-sm text-text-primary"
          id={noteId}
        >
          <Info
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-text-secondary"
            size={16}
          />
          {note}
        </p>
      )}
      {hasProblem && (
        <div className="flex basis-full justify-end">
          <InlineProblem id={problemId} role="alert">
            {`This formula gives ${formatCalories(problemKcal)} kcal for ${clientName}. A resting rate must be above zero.`}
          </InlineProblem>
        </div>
      )}
    </>
  );
}
