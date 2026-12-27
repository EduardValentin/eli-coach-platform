import { Info } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { ABSENT_VALUE, cn } from "~/shared/design-system/lib";
import {
  cardVariants,
  RadioGroup,
  RadioGroupItem,
} from "~/shared/design-system/primitives";

import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  ACTIVITY_FACTORS,
  ACTIVITY_LEVELS,
  DailyTargetsCalculation,
  FORMULA_VERSIONS,
  type DailyTargets,
  type FormulaVersion,
  type MissingFact,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { OptionSelect } from "./option-select";
import { useRowTextField } from "./row-text-field";
import {
  formatCalories,
  formatPercent,
  parseAdjustment,
  parseCalories,
  type Figure,
} from "./target-figures";

type CaloriesCardProps = {
  calculation: DailyTargetsCalculation;
  gender: ProgramDraftView["client"]["gender"];
  targets: DailyTargets;
  onChange: (targets: DailyTargets) => void;
};

type TargetProps = Omit<CaloriesCardProps, "gender">;

type Direction = "below" | "above";

const CALORIES_PROBLEM = "Enter whole calories from 1 to 9,999.";
const LIMITS_PROBLEM = "Enter a percentage that gives 1 to 9,999 kcal.";
const PERCENT_PROBLEM =
  "Enter a percentage of 0 or more, with at most 2 decimals.";

const ROW_CLASS =
  "flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border-default py-2.5";
const ROW_LABEL_CLASS = "text-md text-text-primary";

const ACTIVITY_OPTIONS = ACTIVITY_LEVELS.map((level) => ({
  value: level,
  label: `${level} × ${ACTIVITY_FACTORS[level]}`,
}));

const DIRECTION_OPTIONS = [
  { value: "below", label: "Below" },
  { value: "above", label: "Above" },
] as const;

const FORMULA_VERSION_LABELS: Record<FormulaVersion, string> = {
  female: "Female",
  male: "Male",
};

function missingText(missing: readonly MissingFact[]): string {
  if (missing.length > 1) return "Weight and height are missing.";

  return missing[0] === "weight" ? "Weight is missing." : "Height is missing.";
}

function MissingFactsNotice({ missing }: { missing: readonly MissingFact[] }) {
  if (missing.length === 0) return null;

  return (
    <p className="mb-2 flex items-start gap-2 text-sm text-text-primary">
      <Info
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-text-secondary"
        size={16}
      />
      {`${missingText(missing)} You can still type the daily calories.`}
    </p>
  );
}

function FieldProblem({ children }: { children: ReactNode }) {
  if (!children) return null;

  return <div className="flex basis-full justify-end">{children}</div>;
}

function CaloriesRow({ label, kcal }: { label: string; kcal: number | null }) {
  return (
    <div className={ROW_CLASS}>
      <span className={ROW_LABEL_CLASS}>{label}</span>
      <span className="ml-auto text-md font-semibold text-text-primary tabular-nums">
        {kcal === null ? (
          <>
            <span aria-hidden="true">{ABSENT_VALUE}</span>
            <span className="sr-only">Not known</span>
          </>
        ) : (
          `${formatCalories(kcal)} kcal`
        )}
      </span>
    </div>
  );
}

function FormulaVersionRow({ calculation, targets, onChange }: TargetProps) {
  const id = useId();
  const legendId = `${id}-legend`;

  function choose(next: string) {
    const version = FORMULA_VERSIONS.find((candidate) => candidate === next);
    if (version) onChange(calculation.withFormulaVersion(targets, version));
  }

  return (
    <fieldset className={ROW_CLASS}>
      {/* Only a floated legend lines up with the choices as a flex item. */}
      <legend className={cn("float-left", ROW_LABEL_CLASS)} id={legendId}>
        Gender · Prefer not to say
      </legend>
      <RadioGroup
        aria-labelledby={legendId}
        className="flex gap-6"
        onValueChange={choose}
        value={targets.formulaVersion ?? ""}
      >
        {FORMULA_VERSIONS.map((version) => (
          <label
            className="flex items-center gap-2 text-md"
            htmlFor={`${id}-${version}`}
            key={version}
          >
            <RadioGroupItem id={`${id}-${version}`} value={version} />
            {FORMULA_VERSION_LABELS[version]}
          </label>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

function ActivityRow({ calculation, targets, onChange }: TargetProps) {
  const id = useId();

  return (
    <div className={ROW_CLASS}>
      <label className={ROW_LABEL_CLASS} htmlFor={id}>
        Activity
      </label>
      <div className="ml-auto w-52">
        <OptionSelect
          id={id}
          onChange={(level) =>
            onChange(calculation.withActivity(targets, level))
          }
          options={ACTIVITY_OPTIONS}
          placeholder="Choose activity"
          value={targets.activityLevel}
        />
      </div>
    </div>
  );
}

function signed(percent: number, direction: Direction): number {
  return direction === "below" ? -percent : percent;
}

function AdjustmentRow({ calculation, targets, onChange }: TargetProps) {
  const { adjustmentPercent, maintenanceKcal } = targets;
  const [chosenDirection, setChosenDirection] = useState<Direction>("below");
  const hasSide = adjustmentPercent !== null && adjustmentPercent !== 0;
  const savedDirection = (adjustmentPercent ?? 0) < 0 ? "below" : "above";
  const direction = hasSide ? savedDirection : chosenDirection;
  const disabled = maintenanceKcal === null;

  function allows(percent: number): boolean {
    return (
      maintenanceKcal !== null &&
      DailyTargetsCalculation.allowsAdjustment(maintenanceKcal, percent)
    );
  }

  function parse(text: string): Figure | null {
    const figure = parseAdjustment(text);
    if (!figure || figure.amount === null) return figure;

    return allows(signed(figure.amount, direction)) ? figure : null;
  }

  const { field, problem, refusedText, refuse } = useRowTextField<Figure>({
    className: "w-28",
    commitOn: "blur",
    disabled,
    format: ({ amount }) => formatPercent(amount),
    inputMode: "decimal",
    label: "Adjustment",
    onCommit: ({ amount }) =>
      onChange(
        calculation.withAdjustment(
          targets,
          amount === null ? null : signed(amount, direction),
        ),
      ),
    parse,
    placeholder: disabled ? ABSENT_VALUE : undefined,
    problem: (text) =>
      parseAdjustment(text) === null ? PERCENT_PROBLEM : LIMITS_PROBLEM,
    problemRole: "alert",
    suffix: "%",
    suffixPlacement: "inside",
    value: { amount: adjustmentPercent },
  });

  function chooseDirection(next: Direction) {
    const refused = refusedText === null ? null : parseAdjustment(refusedText);
    const percent = refused?.amount ?? Math.abs(adjustmentPercent ?? 0);
    const flipped = signed(percent, next);

    if (percent !== 0 && !allows(flipped)) {
      refuse();
      if (!hasSide) setChosenDirection(next);
      return;
    }

    setChosenDirection(next);
    if (percent !== 0) onChange(calculation.withAdjustment(targets, flipped));
  }

  return (
    <div className={ROW_CLASS}>
      <span className={ROW_LABEL_CLASS}>Adjustment</span>
      <div className="ml-auto flex gap-2">
        {field}
        <div className="w-26">
          <OptionSelect
            disabled={disabled}
            label="Below or above maintenance"
            onChange={chooseDirection}
            options={DIRECTION_OPTIONS}
            value={direction}
          />
        </div>
      </div>
      <FieldProblem>{problem}</FieldProblem>
    </div>
  );
}

function DailyCaloriesBand({ calculation, targets, onChange }: TargetProps) {
  const id = useId();
  const { field, problem } = useRowTextField<Figure>({
    className: "w-36",
    commitOn: "blur",
    emphasis: "key",
    format: ({ amount }) => formatCalories(amount),
    id,
    inputMode: "numeric",
    label: "Daily calories",
    onCommit: ({ amount }) =>
      onChange(calculation.withDailyCalories(targets, amount)),
    parse: parseCalories,
    problem: CALORIES_PROBLEM,
    problemRole: "alert",
    suffix: "kcal",
    suffixPlacement: "inside",
    value: { amount: targets.dailyCalories },
  });

  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-surface-brand-soft px-4 py-5 sm:px-6">
      <label className="text-base font-semibold text-text-primary" htmlFor={id}>
        Daily calories
      </label>
      <div className="ml-auto">{field}</div>
      <FieldProblem>{problem}</FieldProblem>
    </div>
  );
}

/** Her daily calories, from the resting rate down to the number she eats by. */
export function CaloriesCard({ gender, ...target }: CaloriesCardProps) {
  const headingId = useId();
  const { targets } = target;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        cardVariants({ variant: "panel" }),
        "flex flex-col overflow-hidden",
      )}
    >
      <div className="px-4 pt-4 sm:px-6 sm:pt-6">
        <h3
          className="mb-4 font-heading text-display-sm font-semibold tracking-tight text-text-primary"
          id={headingId}
        >
          Calories
        </h3>
        <MissingFactsNotice
          missing={DailyTargetsCalculation.missingFactsOf(targets.facts)}
        />
        <div className={ROW_CLASS}>
          <span className={ROW_LABEL_CLASS}>Formula</span>
          <span className="ml-auto text-right text-md text-text-primary">
            Mifflin-St Jeor (recommended)
          </span>
        </div>
        {gender === "prefer_not_to_say" && <FormulaVersionRow {...target} />}
        <CaloriesRow kcal={targets.restingRateKcal} label="Resting rate" />
        <ActivityRow {...target} />
        <CaloriesRow kcal={targets.maintenanceKcal} label="Maintenance" />
        <AdjustmentRow {...target} />
      </div>
      <DailyCaloriesBand {...target} />
    </section>
  );
}
