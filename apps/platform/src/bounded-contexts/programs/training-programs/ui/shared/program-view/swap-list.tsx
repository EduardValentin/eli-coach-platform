import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

import { useShowsArchivedMark } from "./archived-mark";
import { ArchivedBadge, ExerciseNameMark } from "./exercise-name-button";
import { InlineTextButton } from "./inline-text-button";
import { counted } from "./program-view";
import { DisclosureContent, DisclosureTrigger } from "./text-disclosure";

const SWAPS = "swaps";

const ROW_CLASS =
  "my-1 flex min-h-12 w-full items-center justify-between gap-3 rounded-field text-left text-base font-medium text-text-primary";

type SwapAction =
  { kind: "open"; onOpen: (opener: HTMLElement) => void } | { kind: "static" };

type SwapRowProps = { swap: LibraryExercise; action: SwapAction };

function SwapRow({ swap, action }: SwapRowProps) {
  const showsArchivedMark = useShowsArchivedMark(swap);
  const content = (
    <>
      <span className="grid gap-0.5">
        <span className="inline-flex items-center gap-2">
          <ExerciseNameMark exercise={swap} />
          {showsArchivedMark && <ArchivedBadge />}
        </span>
        {swap.equipment.length > 0 && (
          <span className="text-sm font-normal text-text-secondary">
            {swap.equipment.join(", ")}
          </span>
        )}
      </span>
      {action.kind !== "static" && (
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-text-secondary"
        />
      )}
    </>
  );
  if (action.kind === "static") {
    return <div className={ROW_CLASS}>{content}</div>;
  }

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      data-swap={swap.id}
      onClick={(event) => action.onOpen(event.currentTarget)}
      className={ROW_CLASS}
    >
      {content}
    </button>
  );
}

type SwapRowsProps = {
  label: string;
  swaps: readonly LibraryExercise[];
  actionFor: (swap: LibraryExercise) => SwapAction;
  trailingFor?: (swap: LibraryExercise) => ReactNode;
};

export function SwapRows({
  label,
  swaps,
  actionFor,
  trailingFor,
}: SwapRowsProps) {
  return (
    <ul
      aria-label={label}
      className="divide-y divide-border-subtle border-y border-border-subtle"
    >
      {swaps.map((swap) => (
        <li
          key={swap.id}
          className={cn({
            "flex items-center gap-2": trailingFor !== undefined,
          })}
        >
          <SwapRow swap={swap} action={actionFor(swap)} />
          {trailingFor?.(swap)}
        </li>
      ))}
    </ul>
  );
}

type SwapListTriggerProps = { exerciseName: string; count: number };

/** "2 swaps", which opens its exercise's swaps; it needs a `TextDisclosureGroup` around it and its panel. */
export function SwapListTrigger({ exerciseName, count }: SwapListTriggerProps) {
  return (
    <DisclosureTrigger value={SWAPS}>
      <InlineTextButton trailing="disclosure">
        {counted(count, "swap")}
        <span className="sr-only">{` for ${exerciseName}`}</span>
      </InlineTextButton>
    </DisclosureTrigger>
  );
}

type SwapListPanelProps = {
  exerciseName: string;
  swaps: readonly LibraryExercise[];
  actionFor: (swap: LibraryExercise) => SwapAction;
  note: ReactNode;
};

export function SwapListPanel({
  exerciseName,
  swaps,
  actionFor,
  note,
}: SwapListPanelProps) {
  return (
    <DisclosureContent value={SWAPS}>
      <div>
        <SwapRows
          actionFor={actionFor}
          label={`Swaps for ${exerciseName}`}
          swaps={swaps}
        />
        <p className="pt-2 pb-1 text-sm text-text-secondary">{note}</p>
      </div>
    </DisclosureContent>
  );
}
