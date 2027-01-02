import {
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";

import {
  formatDayMonth,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
import { ActionNotice, Button } from "~/shared/design-system/primitives";

import {
  WeekRefit,
  type CalorieChange,
  type DailyTargets,
  type MealPlan,
  type NewWeight,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import { useEditorAnnouncer } from "./editor-announcer";
import { FigureChange } from "./figure-change";
import { NewWeightDialog } from "./new-weight-dialog";
import { usePlaceHeading } from "./place-heading";
import { RefitWeekDialog } from "./refit-week-dialog";

type NoticeStackProps = { children: ReactNode; ref?: Ref<HTMLDivElement> };

export function NoticeStack({ children, ref }: NoticeStackProps) {
  return (
    <div className="mt-4 grid gap-3" ref={ref}>
      {children}
    </div>
  );
}

type FocusTarget = () => HTMLElement | null;

/** Where the focus goes when a notice's dialog closes, found only then: the control may show only once the draft has changed. */
function useDialogReturnFocus() {
  const target = useRef<FocusTarget>(() => null);
  const returnFocusTo = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return target.current();
      },
    }),
    [],
  );

  return {
    returnFocusTo,
    focusOnClose(next: FocusTarget) {
      target.current = next;
    },
  };
}

function refitButton(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-refit-the-week]");
}

type NewWeightNoticeProps = {
  weight: NewWeight;
  current: DailyTargets;
  suggested: DailyTargets;
  onUse: () => void;
  onDismiss: () => void;
};

/** Holds its dialog, so both go together once the weight is taken or dismissed. */
export function NewWeightNotice({
  weight,
  current,
  suggested,
  onUse,
  onDismiss,
}: NewWeightNoticeProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { returnFocusTo, focusOnClose } = useDialogReturnFocus();
  const placeHeading = usePlaceHeading();
  const timeZone = useCalendarDayTimeZone();

  function openDialog({ currentTarget }: MouseEvent<HTMLButtonElement>) {
    focusOnClose(() => currentTarget);
    setDialogOpen(true);
  }

  function takeSuggested() {
    focusOnClose(() => refitButton() ?? placeHeading.current);
    setDialogOpen(false);
    onUse();
  }

  return (
    <>
      <ActionNotice
        action={
          <Button onClick={openDialog} size="sm" variant="outline">
            See suggested targets
          </Button>
        }
        dismiss={{ label: "Dismiss suggested targets", onDismiss }}
        label="New weight"
      >
        {`New weight on ${formatDayMonth(weight.recordedAt, timeZone)}: `}
        <FigureChange
          from={String(weight.usedWeightKg)}
          to={`${weight.weightKg} kg`}
        />
      </ActionNotice>
      <NewWeightDialog
        current={current}
        onClose={() => setDialogOpen(false)}
        onUse={takeSuggested}
        open={dialogOpen}
        returnFocusTo={returnFocusTo}
        suggested={suggested}
        weight={weight}
      />
    </>
  );
}

type RefitOfferNoticeProps = {
  change: CalorieChange;
  mealPlan: MealPlan;
  /** Takes the focus once the week is refitted. */
  undoButton: RefObject<HTMLButtonElement | null>;
  onRefit: () => void;
  onDismiss: () => void;
};

/** Holds its dialog, so both go together once the week is refitted or the offer dismissed. */
function RefitOfferNotice({
  change,
  mealPlan,
  undoButton,
  onRefit,
  onDismiss,
}: RefitOfferNoticeProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { returnFocusTo, focusOnClose } = useDialogReturnFocus();
  const placeHeading = usePlaceHeading();

  function openDialog({ currentTarget }: MouseEvent<HTMLButtonElement>) {
    focusOnClose(() => currentTarget);
    setDialogOpen(true);
  }

  function refit() {
    focusOnClose(() => undoButton.current ?? placeHeading.current);
    setDialogOpen(false);
    onRefit();
  }

  return (
    <>
      <ActionNotice
        action={
          <Button
            data-refit-the-week
            onClick={openDialog}
            size="sm"
            variant="outline"
          >
            Refit the week
          </Button>
        }
        dismiss={{ label: "Dismiss refit", onDismiss }}
        label="Daily calories changed"
      >
        {"Daily calories changed: "}
        <FigureChange
          from={formatCalories(change.from)}
          to={`${formatCalories(change.to)} kcal`}
        />
      </ActionNotice>
      <RefitWeekDialog
        days={WeekRefit.previewOf(mealPlan, change)}
        onClose={() => setDialogOpen(false)}
        onRefit={refit}
        open={dialogOpen}
        returnFocusTo={returnFocusTo}
      />
    </>
  );
}

type RefitNoticesProps = {
  offer: CalorieChange | null;
  /** The daily calories the week was last refitted to, while that refit can be undone. */
  undo: { to: number } | null;
  mealPlan: MealPlan;
  onRefit: () => void;
  onDismiss: () => void;
  onUndo: () => void;
};

/** The offer to refit the week and the refit that can still be undone, which can stand together. */
export function RefitNotices({
  offer,
  undo,
  mealPlan,
  onRefit,
  onDismiss,
  onUndo,
}: RefitNoticesProps) {
  const undoButton = useRef<HTMLButtonElement>(null);
  const placeHeading = usePlaceHeading();
  const announce = useEditorAnnouncer();

  function refitTo(dailyCalories: number) {
    onRefit();
    announce(`Week refitted to ${formatCalories(dailyCalories)} kcal`);
  }

  function dismiss() {
    flushSync(onDismiss);
    (undoButton.current ?? placeHeading.current)?.focus();
    announce("Refit dismissed");
  }

  function undoRefit() {
    flushSync(onUndo);
    (refitButton() ?? placeHeading.current)?.focus();
    announce("Refit undone");
  }

  return (
    <>
      {offer && (
        <RefitOfferNotice
          change={offer}
          mealPlan={mealPlan}
          onDismiss={dismiss}
          onRefit={() => refitTo(offer.to)}
          undoButton={undoButton}
        />
      )}
      {undo && (
        <ActionNotice
          action={
            <Button
              onClick={undoRefit}
              ref={undoButton}
              size="sm"
              variant="outline"
            >
              Undo
            </Button>
          }
          label="Week refitted"
        >
          {`Week refitted to ${formatCalories(undo.to)} kcal`}
        </ActionNotice>
      )}
    </>
  );
}
