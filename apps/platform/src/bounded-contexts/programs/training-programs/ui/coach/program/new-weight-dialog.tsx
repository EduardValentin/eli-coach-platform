import { useId, useRef, type ReactNode, type RefObject } from "react";

import {
  ResponsiveSheetDialog,
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import {
  cn,
  formatDayMonth,
  useCalendarDayTimeZone,
  WIDGET_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { Button } from "~/shared/design-system/primitives";

import type {
  DailyTargets,
  NewWeight,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import { FigureChange } from "./figure-change";
import { MacroTargetTiles } from "./macros-card";
import { formatPercent } from "./target-figures";
import { ROW_CLASS, ROW_LABEL_CLASS } from "./target-row";
import { UnknownFigure } from "./unknown-figure";

type NewWeightDialogProps = {
  open: boolean;
  weight: NewWeight;
  current: DailyTargets;
  suggested: DailyTargets;
  onUse: () => void;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLElement | null>;
};

const TITLE = "New weight";

function caloriesText(kcal: number | null): ReactNode {
  return kcal === null ? <UnknownFigure /> : `${formatCalories(kcal)} kcal`;
}

function adjustmentText(percent: number | null): ReactNode {
  if (percent === null) return <UnknownFigure />;
  if (percent === 0) return "0%";

  return `${formatPercent(percent)}% ${percent < 0 ? "below" : "above"}`;
}

type FigureRowProps = {
  label: string;
  children: ReactNode;
  className?: string;
};

export function FigureRow({ label, children, className }: FigureRowProps) {
  return (
    <div className={cn(ROW_CLASS, className)}>
      <dt className={ROW_LABEL_CLASS}>{label}</dt>
      <dd className="ml-auto text-md text-text-primary tabular-nums">
        {children}
      </dd>
    </div>
  );
}

function TargetsGroup({
  heading,
  targets,
}: {
  heading: string;
  targets: DailyTargets;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="mt-6">
      <h3 className={cn(WIDGET_TITLE_CLASS, "mb-3")} id={headingId}>
        {heading}
      </h3>
      <MacroTargetTiles targets={targets} />
    </section>
  );
}

/** Her targets beside the ones that follow from a newer weight, to take or leave. */
export function NewWeightDialog({
  open,
  weight,
  current,
  suggested,
  onUse,
  onClose,
  returnFocusTo,
}: NewWeightDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const timeZone = useCalendarDayTimeZone();

  return (
    <ResponsiveSheetDialog
      initialFocus={titleRef}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open={open}
      returnFocusTo={returnFocusTo}
      sheetClose="shown"
      title={TITLE}
      width="form"
    >
      <SheetDialogHeader title={TITLE} titleRef={titleRef} />
      <SheetDialogBody scroll="keyboard">
        <dl>
          <FigureRow label={formatDayMonth(weight.recordedAt, timeZone)}>
            <FigureChange
              from={String(weight.usedWeightKg)}
              to={`${weight.weightKg} kg`}
            />
          </FigureRow>
        </dl>
        <TargetsGroup heading="Current targets" targets={current} />
        <TargetsGroup heading="Suggested targets" targets={suggested} />
        <dl className="mt-2">
          <FigureRow label="Resting rate">
            {caloriesText(suggested.restingRateKcal)}
          </FigureRow>
          <FigureRow label="Maintenance">
            {caloriesText(suggested.maintenanceKcal)}
          </FigureRow>
          <FigureRow className="border-b-0" label="Adjustment">
            {adjustmentText(suggested.adjustmentPercent)}
          </FigureRow>
        </dl>
      </SheetDialogBody>
      <SheetDialogFooter>
        <SheetDialogActions>
          <Button onClick={onUse} size="sm" width="full-below-sm">
            Use suggested targets
          </Button>
          <Button
            onClick={onClose}
            size="sm"
            variant="outline"
            width="full-below-sm"
          >
            Cancel
          </Button>
        </SheetDialogActions>
      </SheetDialogFooter>
    </ResponsiveSheetDialog>
  );
}
