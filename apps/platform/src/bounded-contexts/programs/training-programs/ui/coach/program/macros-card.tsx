import { useId, useState, type ReactNode } from "react";

import { cn } from "~/shared/design-system/lib";
import {
  cardVariants,
  InlineProblem,
  ValueTile,
} from "~/shared/design-system/primitives";

import {
  DailyTargetsCalculation,
  MACROS,
  type DailyTargets,
  type Macro,
  type MacroAmount,
  type MacroShares,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import { useEditorAnnouncer } from "./editor-announcer";
import { MACRO_FILL_CLASS, MacroSplitBar } from "./macro-split-bar";
import { useRowTextField } from "./row-text-field";
import { parseShare } from "./target-figures";
import { UnknownFigure } from "./unknown-figure";

type MacrosCardProps = {
  targets: DailyTargets;
  onChange: (targets: DailyTargets) => void;
};

type MacroAmounts = Record<Macro, MacroAmount>;

const SHARE_PROBLEM = "Enter a whole percentage from 0 to 100.";

const MACRO_LABELS: Record<Macro, string> = {
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
};

const HEADER_CELL_CLASS =
  "border-b border-border-default pb-3 text-sm font-normal text-text-secondary";
const FIGURE_CELL_CLASS = "pl-2 text-right sm:pl-4";

function shareDifferenceText(shares: MacroShares): string | null {
  const total = MACROS.reduce((sum, macro) => sum + shares[macro], 0);
  if (total === 100) return null;

  return total < 100
    ? `${100 - total} % left to assign`
    : `${total - 100} % too much`;
}

function gramsText(grams: number | null): ReactNode {
  return grams === null ? <UnknownFigure /> : `${formatCalories(grams)}g`;
}

type ShareFieldOptions = {
  macro: Macro;
  shares: MacroShares;
  describedBy: string;
  onSettle: (macro: Macro, shares: MacroShares) => void;
};

function useShareField({
  macro,
  shares,
  describedBy,
  onSettle,
}: ShareFieldOptions) {
  return useRowTextField<number>({
    className: "w-20",
    commitOn: "blur",
    describedBy,
    format: String,
    inputMode: "numeric",
    label: `${MACRO_LABELS[macro]} share`,
    onCommit: (share) => onSettle(macro, { ...shares, [macro]: share }),
    onRefusalCleared: () => onSettle(macro, shares),
    parse: parseShare,
    problem: SHARE_PROBLEM,
    problemRole: "alert",
    suffix: "%",
    suffixPlacement: "inside",
    value: shares[macro],
  });
}

function MacroTargetTiles({
  dailyCalories,
  amounts,
}: {
  dailyCalories: number | null;
  amounts: MacroAmounts;
}) {
  return (
    <dl className="grid grid-cols-4 gap-2">
      <ValueTile
        label="kcal"
        tone="quiet"
        value={
          dailyCalories === null ? (
            <UnknownFigure />
          ) : (
            formatCalories(dailyCalories)
          )
        }
      />
      <ValueTile
        label="P"
        tone="tint-red"
        value={gramsText(amounts.protein.grams)}
      />
      <ValueTile
        label="C"
        tone="tint-blue"
        value={gramsText(amounts.carbs.grams)}
      />
      <ValueTile
        label="F"
        tone="tint-amber"
        value={gramsText(amounts.fat.grams)}
      />
    </dl>
  );
}

type MacroRowProps = {
  macro: Macro;
  amount: MacroAmount;
  shareField: ReactNode;
};

function MacroRow({ macro, amount, shareField }: MacroRowProps) {
  return (
    <tr className="border-b border-border-default last:border-b-0">
      <th
        className="py-2.5 text-left text-md font-normal text-text-primary"
        scope="row"
      >
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "size-2.5 shrink-0 rounded-full",
              MACRO_FILL_CLASS[macro],
            )}
          />
          {MACRO_LABELS[macro]}
        </span>
      </th>
      <td className={cn("py-2.5", FIGURE_CELL_CLASS)}>
        <div className="flex justify-end">{shareField}</div>
      </td>
      <td
        className={cn(
          "py-2.5 text-md font-medium text-text-primary tabular-nums",
          FIGURE_CELL_CLASS,
        )}
      >
        {gramsText(amount.grams)}
      </td>
      <td
        className={cn(
          "py-2.5 text-md text-text-primary tabular-nums",
          FIGURE_CELL_CLASS,
        )}
      >
        {amount.gramsPerKg === null ? (
          <UnknownFigure />
        ) : (
          amount.gramsPerKg.toFixed(2)
        )}
      </td>
    </tr>
  );
}

/** The daily calories split into macros. Shares stay here until they add up to 100 and none is refused. */
export function MacrosCard({ targets, onChange }: MacrosCardProps) {
  const headingId = useId();
  const differenceId = useId();
  const announce = useEditorAnnouncer();
  const [unfinishedShares, setUnfinishedShares] = useState<MacroShares | null>(
    null,
  );
  const { dailyCalories, macroShares } = targets;
  const shares = unfinishedShares ?? macroShares;
  const amounts = DailyTargetsCalculation.amountsOf(targets);

  function settleShares(settled: Macro, next: MacroShares) {
    if (refusedMacros.some((macro) => macro !== settled)) {
      setUnfinishedShares(next);
      return;
    }

    const difference = shareDifferenceText(next);
    if (difference !== null) {
      setUnfinishedShares(next);
      announce(difference);
      return;
    }

    setUnfinishedShares(null);
    if (unfinishedShares) announce("Shares add up to 100 %.");
    if (MACROS.some((macro) => next[macro] !== macroShares[macro])) {
      onChange(DailyTargetsCalculation.withMacroShares(targets, next));
    }
  }

  const shared = { shares, describedBy: differenceId, onSettle: settleShares };
  const shareFields = {
    protein: useShareField({ ...shared, macro: "protein" }),
    carbs: useShareField({ ...shared, macro: "carbs" }),
    fat: useShareField({ ...shared, macro: "fat" }),
  };
  const refusedMacros = MACROS.filter(
    (macro) => shareFields[macro].refusedText !== null,
  );
  const difference =
    refusedMacros.length === 0 ? shareDifferenceText(shares) : null;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(cardVariants({ variant: "panel" }), "p-4 sm:p-6")}
    >
      <h3
        className="mb-4 font-heading text-display-sm font-semibold tracking-tight text-text-primary"
        id={headingId}
      >
        Macros
      </h3>
      <MacroTargetTiles amounts={amounts} dailyCalories={dailyCalories} />
      <div className="mt-4">
        <MacroSplitBar shares={macroShares} />
      </div>
      <table className="mt-4 w-full">
        <thead>
          <tr>
            <th className={cn("text-left", HEADER_CELL_CLASS)} scope="col">
              Macro
            </th>
            {["Share", "Amount", "g/kg"].map((heading) => (
              <th
                className={cn(HEADER_CELL_CLASS, FIGURE_CELL_CLASS)}
                key={heading}
                scope="col"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MACROS.map((macro) => (
            <MacroRow
              amount={amounts[macro]}
              key={macro}
              macro={macro}
              shareField={shareFields[macro].field}
            />
          ))}
        </tbody>
      </table>
      <div id={differenceId}>
        {difference !== null && (
          <InlineProblem className="mt-2 justify-end">
            {difference}
          </InlineProblem>
        )}
      </div>
      {/* Every refused field keeps its own description; the same sentence is drawn once. */}
      {refusedMacros.map((macro, index) => (
        <div
          className={cn({
            "mt-2 flex justify-end": index === 0,
            "sr-only": index > 0,
          })}
          key={macro}
        >
          {shareFields[macro].problem}
        </div>
      ))}
    </section>
  );
}
