import { DateField } from "~/shared/design-system/calendar";
import { describedByOf } from "~/shared/design-system/lib";
import {
  ResponsiveSheetDialog,
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import { Button, FieldLayout, Input } from "~/shared/design-system/primitives";
import { useId, useRef, useState, type FormEvent, type RefObject } from "react";

import {
  CycleEstimate,
  type CycleDetails,
  type CyclePhasePort,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  calendarDayOf,
  longDayMonthText,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";

import { CYCLE_PHASE_LABELS } from "./cycle-phase-labels";
import { UnknownFigure } from "./unknown-figure";

type CycleDetailsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lastPeriodStart: string | null;
  cycleLengthDays: number | null;
  today: string;
  returnFocusTo: RefObject<HTMLElement | null>;
  onSave: (details: CycleDetails) => void;
};

type CycleDetailsFormProps = Pick<
  CycleDetailsDialogProps,
  "lastPeriodStart" | "cycleLengthDays" | "today" | "onSave"
> & {
  onClose: () => void;
  startField: RefObject<HTMLButtonElement | null>;
  lengthField: RefObject<HTMLInputElement | null>;
};

const TITLE = "Cycle details";
const START_LABEL = "Last period started";
const START_PROBLEM = "Pick the day her last period started.";
const LENGTH_PROBLEM = "Enter whole days from 15 to 90.";
const WHOLE_NUMBER = /^\d+$/;

const cyclePhases: CyclePhasePort = new CycleEstimate();

function cycleLengthFrom(text: string): number | null {
  const typed = text.trim();
  const days = Number(typed);

  return WHOLE_NUMBER.test(typed) && CycleEstimate.allowsCycleLength(days)
    ? days
    : null;
}

function noonUtcOf(isoDay: string): Date {
  return new Date(`${isoDay}T12:00:00.000Z`);
}

function yearBefore(day: Date): Date {
  const earlier = new Date(day);
  earlier.setUTCFullYear(day.getUTCFullYear() - 1);

  return earlier;
}

function TodayRow({
  details,
  today,
}: {
  details: CycleDetails | null;
  today: string;
}) {
  const day = calendarDayOf(noonUtcOf(today).toISOString(), "UTC");
  const cycleDay = cyclePhases.cycleDayOn(details, day);

  return (
    <div className="mt-5 flex items-center justify-between gap-4 text-md text-text-primary">
      <p>{longDayMonthText(day)}</p>
      <p role="status">
        {cycleDay ? (
          `Day ${cycleDay.day} · ${CYCLE_PHASE_LABELS[cycleDay.phase]}`
        ) : (
          <UnknownFigure />
        )}
      </p>
    </div>
  );
}

function CycleDetailsForm({
  lastPeriodStart,
  cycleLengthDays,
  today,
  onSave,
  onClose,
  startField,
  lengthField,
}: CycleDetailsFormProps) {
  const [start, setStart] = useState(lastPeriodStart ?? "");
  const [lengthText, setLengthText] = useState(
    cycleLengthDays === null ? "" : String(cycleLengthDays),
  );
  const [startRefused, setStartRefused] = useState(false);
  const [lengthRefused, setLengthRefused] = useState(false);
  const requiredId = useId();
  const length = cycleLengthFrom(lengthText);
  const details =
    start && length !== null
      ? { lastPeriodStart: start, cycleLengthDays: length }
      : null;
  const latestDay = noonUtcOf(today);

  function pickStart(isoDay: string) {
    setStart(isoDay);
    setStartRefused(false);
  }

  function typeLength(text: string) {
    setLengthText(text);
    if (cycleLengthFrom(text) !== null) setLengthRefused(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!details) {
      setStartRefused(!start);
      setLengthRefused(length === null);
      (start ? lengthField : startField).current?.focus();
      return;
    }

    const changed =
      details.lastPeriodStart !== lastPeriodStart ||
      details.cycleLengthDays !== cycleLengthDays;
    if (changed) onSave(details);
    onClose();
  }

  return (
    <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={submit}>
      <SheetDialogBody>
        <div className="grid gap-4">
          <FieldLayout
            error={startRefused ? START_PROBLEM : undefined}
            label={START_LABEL}
          >
            {(controlAttributes) => (
              <>
                <DateField
                  {...controlAttributes}
                  aria-describedby={describedByOf(
                    requiredId,
                    controlAttributes["aria-describedby"],
                  )}
                  calendarLabel={START_LABEL}
                  defaultMonth={latestDay}
                  disabledDays={[
                    { before: yearBefore(latestDay) },
                    { after: latestDay },
                  ]}
                  onChange={pickStart}
                  ref={startField}
                  value={start}
                />
                <span hidden id={requiredId}>
                  Required
                </span>
              </>
            )}
          </FieldLayout>
          <FieldLayout
            error={lengthRefused ? LENGTH_PROBLEM : undefined}
            label="Cycle length (days)"
          >
            {(controlAttributes) => (
              <Input
                {...controlAttributes}
                autoComplete="off"
                inputMode="numeric"
                onChange={(event) => typeLength(event.target.value)}
                ref={lengthField}
                required
                type="text"
                value={lengthText}
              />
            )}
          </FieldLayout>
        </div>
        <TodayRow details={details} today={today} />
      </SheetDialogBody>
      <SheetDialogFooter>
        <SheetDialogActions>
          <Button size="sm" type="submit" width="full-below-sm">
            Save changes
          </Button>
          <Button
            onClick={onClose}
            size="sm"
            type="button"
            variant="outline"
            width="full-below-sm"
          >
            Cancel
          </Button>
        </SheetDialogActions>
      </SheetDialogFooter>
    </form>
  );
}

export function CycleDetailsDialog({
  open,
  onOpenChange,
  returnFocusTo,
  ...startingPoint
}: CycleDetailsDialogProps) {
  const startField = useRef<HTMLButtonElement>(null);
  const lengthField = useRef<HTMLInputElement>(null);
  const onlyLengthMissing =
    startingPoint.lastPeriodStart !== null &&
    startingPoint.cycleLengthDays === null;

  return (
    <ResponsiveSheetDialog
      initialFocus={onlyLengthMissing ? lengthField : startField}
      onOpenChange={onOpenChange}
      open={open}
      returnFocusTo={returnFocusTo}
      sheetClose="shown"
      title={TITLE}
      width="form"
    >
      <SheetDialogHeader title={TITLE} />
      {open && (
        <CycleDetailsForm
          {...startingPoint}
          lengthField={lengthField}
          onClose={() => onOpenChange(false)}
          startField={startField}
        />
      )}
    </ResponsiveSheetDialog>
  );
}
