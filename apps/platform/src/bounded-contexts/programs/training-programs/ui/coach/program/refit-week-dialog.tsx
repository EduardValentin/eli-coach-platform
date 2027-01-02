import { useId, useRef, type RefObject } from "react";

import {
  ResponsiveSheetDialog,
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { Button } from "~/shared/design-system/primitives";

import {
  WEEKDAY_LABELS,
  type DayRefit,
  type Macros,
  type MealRefit,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";
import { NutritionTiles } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-tiles";

import { FigureChange } from "./figure-change";
import { FigureRow } from "./new-weight-dialog";

type RefitWeekDialogProps = {
  open: boolean;
  days: DayRefit[];
  onRefit: () => void;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLElement | null>;
};

const TITLE = "Refit the week";
const EMPTY = "Empty";

function MealRow({ meal: { name, kcal } }: { meal: MealRefit }) {
  return (
    <FigureRow label={name}>
      {kcal ? (
        <FigureChange
          from={formatCalories(kcal.before)}
          to={`${formatCalories(kcal.after)} kcal`}
        />
      ) : (
        <span className="text-text-secondary">{EMPTY}</span>
      )}
    </FigureRow>
  );
}

function DayTotals({ heading, totals }: { heading: string; totals: Macros }) {
  return (
    <>
      <h4 className={cn(WIDGET_TITLE_CLASS, "mt-5 mb-2")}>{heading}</h4>
      <NutritionTiles kcalTone="quiet" macros={totals} />
    </>
  );
}

function DaySection({ day: { day, meals, totals } }: { day: DayRefit }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="mt-8 first:mt-0">
      {/* The negative offset cancels the body's top padding, where rows would show above the name. */}
      <h3
        className={cn(
          WIDGET_TITLE_CLASS,
          "sticky -top-5 z-10 bg-surface-base py-3 md:-top-6",
        )}
        id={headingId}
      >
        {WEEKDAY_LABELS[day]}
      </h3>
      {totals ? (
        <>
          <dl>
            {meals.map((meal) => (
              <MealRow key={meal.mealId} meal={meal} />
            ))}
          </dl>
          <DayTotals heading="Before" totals={totals.before} />
          <DayTotals heading="After" totals={totals.after} />
        </>
      ) : (
        <p className="py-2.5 text-md text-text-secondary">{EMPTY}</p>
      )}
    </section>
  );
}

/** Every day's meals and totals as they are and as the refit would leave them, to take or leave. */
export function RefitWeekDialog({
  open,
  days,
  onRefit,
  onClose,
  returnFocusTo,
}: RefitWeekDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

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
        {days.map((day) => (
          <DaySection day={day} key={day.day} />
        ))}
      </SheetDialogBody>
      <SheetDialogFooter>
        <SheetDialogActions>
          <Button onClick={onRefit} size="sm" width="full-below-sm">
            Refit all 7 days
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
