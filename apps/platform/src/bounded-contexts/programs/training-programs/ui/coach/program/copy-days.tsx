import { useId, useState } from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { Button, Checkbox } from "~/shared/design-system/primitives";

import {
  WEEKDAY_LABELS,
  WEEKDAYS,
  type MealPlan,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CopyWording, type CopySource } from "./copy-wording";

type TargetDayProps = {
  day: Weekday;
  holds: string;
  chosen: boolean;
  onToggle: () => void;
};

function TargetDay({ day, holds, chosen, onToggle }: TargetDayProps) {
  const nameId = useId();
  const holdsId = useId();

  return (
    <li>
      <label className="flex min-h-14 items-start gap-3 border-b border-border-subtle py-4.5">
        <Checkbox
          aria-describedby={holdsId}
          aria-labelledby={nameId}
          checked={chosen}
          onCheckedChange={onToggle}
        />
        <span
          className="shrink-0 text-sm font-medium text-text-primary"
          id={nameId}
        >
          {WEEKDAY_LABELS[day]}
        </span>
        <span
          className="min-w-0 flex-1 text-right text-sm font-normal wrap-anywhere text-text-primary tabular-nums"
          id={holdsId}
        >
          {holds}
        </span>
      </label>
    </li>
  );
}

type CopyDaysProps = {
  source: CopySource;
  mealPlan: MealPlan;
  onCopy: (days: readonly Weekday[]) => void;
};

/** The days a meal or a day can be copied to, with what each holds and what the copy will replace. */
export function CopyDays({ source, mealPlan, onCopy }: CopyDaysProps) {
  const [chosen, setChosen] = useState<readonly Weekday[]>([]);
  const headingId = useId();
  const wording = new CopyWording(mealPlan, source);
  const sourceDay = source.kind === "day" ? source.day : source.slot.day;
  const replacement = wording.replacement(chosen);

  function toggle(day: Weekday) {
    setChosen((current) =>
      current.includes(day)
        ? current.filter((other) => other !== day)
        : [...current, day],
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-5">
      <p className="text-sm wrap-anywhere text-text-secondary tabular-nums">
        {wording.summary()}
      </p>
      <h3 className={cn(WIDGET_TITLE_CLASS, "mt-5")} id={headingId}>
        Copy to
      </h3>
      <fieldset aria-labelledby={headingId} className="mt-2 min-w-0">
        <ul>
          {WEEKDAYS.filter((day) => day !== sourceDay).map((day) => (
            <TargetDay
              chosen={chosen.includes(day)}
              day={day}
              holds={wording.heldOn(day)}
              key={day}
              onToggle={() => toggle(day)}
            />
          ))}
        </ul>
      </fieldset>
      <div role="status">
        {replacement !== null && (
          <p className="mt-4 rounded-control bg-surface-brand-soft p-3 text-md wrap-anywhere text-text-primary">
            {replacement}
          </p>
        )}
      </div>
      <Button
        className="mt-4 h-auto min-h-(--size-control-sm) py-2 wrap-anywhere whitespace-normal"
        disabled={chosen.length === 0}
        onClick={() => onCopy(chosen)}
        size="sm"
        width="full"
      >
        {wording.button(chosen)}
      </Button>
    </div>
  );
}
