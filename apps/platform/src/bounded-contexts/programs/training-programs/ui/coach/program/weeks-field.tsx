import { cn, describedByOf } from "~/shared/design-system/lib";
import { InlineProblem, Input } from "~/shared/design-system/primitives";
import { useId, useState, type ChangeEvent } from "react";

import type { Block } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { objectPronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";
import { weeksText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import type { BlockUnderWay } from "./plan-standings";

/** `refusedBy` names the element stating why the block's current length is refused, while one does. */
type WeeksFieldInput = {
  block: Block;
  underWay?: BlockUnderWay;
  refusedBy?: string;
  onCommit: (weeks: number) => void;
};

export type WeeksFieldState = ReturnType<typeof useWeeksField>;

const DELOAD_WEEKS_HINT = "A deload is always 1 week";

function weeksFrom(raw: string): number | null {
  const weeks = Number(raw);

  return raw !== "" && Number.isInteger(weeks) && weeks >= 1 ? weeks : null;
}

function isEnded(underWay: BlockUnderWay | undefined): boolean {
  return underWay?.place.standing.status === "ended";
}

function weeksRunRefusal(
  underWay: BlockUnderWay | undefined,
  weeks: number,
): string | null {
  const floor = underWay?.place.weeksFloor ?? null;
  if (floor === null || weeks >= floor) return null;

  return `This block has already run ${weeksText(floor)}`;
}

function landingHint(underWay: BlockUnderWay | undefined): string | null {
  const standing = underWay?.place.standing;
  if (
    !underWay ||
    standing?.status !== "upcoming" ||
    standing.landingWeek === null ||
    standing.landingWeek < 2
  ) {
    return null;
  }
  const passed = standing.landingWeek - 1;
  const them = objectPronoun(underWay.client.gender);

  return `${weeksText(passed)} ${passed === 1 ? "has" : "have"} already passed. Add ${weeksText(passed)} to give ${them} the whole block.`;
}

function weeksHint(
  block: Block,
  underWay: BlockUnderWay | undefined,
): string | null {
  if (isEnded(underWay)) return null;

  return block.type === "deload" ? DELOAD_WEEKS_HINT : landingHint(underWay);
}

/** `underWay` is absent for a draft of version 1, whose blocks have no standing. */
export function useWeeksField({
  block,
  underWay,
  refusedBy,
  onCommit,
}: WeeksFieldInput) {
  const [text, setText] = useState(String(block.weeks));
  const [problem, setProblem] = useState<string | null>(null);
  const [shownWeeks, setShownWeeks] = useState(block.weeks);
  const problemId = useId();
  const hintId = useId();
  const hint = weeksHint(block, underWay);

  if (shownWeeks !== block.weeks) {
    setShownWeeks(block.weeks);
    setText(String(block.weeks));
  }

  function change(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    setProblem(null);
    const weeks = weeksFrom(raw);
    if (weeks === null) {
      setText(raw);
      return;
    }
    const refusal = weeksRunRefusal(underWay, weeks);
    if (refusal) {
      setText(String(block.weeks));
      setProblem(refusal);
      return;
    }
    setText(raw);
    onCommit(weeks);
  }

  return {
    weeks: block.weeks,
    hint: hint ? { id: hintId, text: hint } : null,
    problem: problem ? { id: problemId, text: problem } : null,
    inputProps: {
      type: "number",
      min: 1,
      value: text,
      disabled: block.type === "deload" || isEnded(underWay),
      "aria-invalid": problem || refusedBy ? true : undefined,
      "aria-describedby": describedByOf(
        problem ? problemId : undefined,
        refusedBy,
        hint ? hintId : undefined,
      ),
      onChange: change,
      onBlur: () => setText(String(block.weeks)),
    },
  };
}

type WeeksFieldName = { label: string } | { labelledBy: string };

export function WeeksField({
  field,
  name,
}: {
  field: WeeksFieldState;
  name: WeeksFieldName;
}) {
  const naming =
    "label" in name
      ? { "aria-label": name.label }
      : { "aria-labelledby": name.labelledBy };

  return (
    <span className="flex items-center gap-1.5 text-sm text-text-secondary">
      <Input className="w-16 tabular-nums" {...naming} {...field.inputProps} />
      {field.weeks === 1 ? "week" : "weeks"}
    </span>
  );
}

export function WeeksFieldNotes({
  field,
  className,
}: {
  field: WeeksFieldState;
  className?: string;
}) {
  if (!field.hint && !field.problem) return null;

  return (
    <div className={cn("grid gap-1.5", className)}>
      {field.hint && (
        <p className="text-xs text-text-secondary" id={field.hint.id}>
          {field.hint.text}
        </p>
      )}
      {field.problem && (
        <InlineProblem id={field.problem.id}>
          {field.problem.text}
        </InlineProblem>
      )}
    </div>
  );
}
