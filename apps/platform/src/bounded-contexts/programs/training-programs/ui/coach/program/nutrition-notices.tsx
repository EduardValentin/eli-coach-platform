import {
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";

import {
  formatDayMonth,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
import { ActionNotice, Button } from "~/shared/design-system/primitives";

import type {
  DailyTargets,
  NewWeight,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { FigureChange } from "./figure-change";
import { NewWeightDialog } from "./new-weight-dialog";
import { usePlaceHeading } from "./place-heading";

type NoticeStackProps = { children: ReactNode; ref?: Ref<HTMLDivElement> };

export function NoticeStack({ children, ref }: NoticeStackProps) {
  return (
    <div className="mt-4 grid gap-3" ref={ref}>
      {children}
    </div>
  );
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
  const returnFocusTo = useRef<HTMLElement>(null);
  const placeHeading = usePlaceHeading();
  const timeZone = useCalendarDayTimeZone();

  function openDialog(event: MouseEvent<HTMLButtonElement>) {
    returnFocusTo.current = event.currentTarget;
    setDialogOpen(true);
  }

  function takeSuggested() {
    returnFocusTo.current = placeHeading.current;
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
