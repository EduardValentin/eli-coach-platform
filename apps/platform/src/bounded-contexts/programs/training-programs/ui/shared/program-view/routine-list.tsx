import { useId, type ReactNode } from "react";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";

import { DAY_GUTTER_CLASS } from "./day-layout";

export type RoutineAmountText = { value: string; unit: string };

/** `band` sets a read warm-up or cool-down apart on the subtle surface; `plain` is the builder's editable one. */
type RoutineFrame = "band" | "plain";

type RoutineSectionProps = {
  title: string;
  frame: RoutineFrame;
  action?: ReactNode;
  note?: ReactNode;
  panel?: ReactNode;
  children: ReactNode;
};

function RoutineSection({
  title,
  frame,
  action,
  note,
  panel,
  children,
}: RoutineSectionProps) {
  const headingId = useId();
  const banded = frame === "band";

  return (
    <section
      aria-labelledby={headingId}
      className={banded ? "bg-surface-subtle" : undefined}
    >
      <div
        className={cn("grid gap-1", {
          [DAY_GUTTER_CLASS]: banded,
          "pt-3 @3xl:pt-4": banded,
        })}
      >
        <div className="flex min-h-8 items-center justify-between gap-4">
          <h4 id={headingId} className={EYEBROW_CLASS}>
            {title}
          </h4>
          {action}
        </div>
        {note && (
          <div className="max-w-xl pb-1 text-sm text-text-secondary">
            {note}
          </div>
        )}
      </div>
      {panel}
      {children}
    </section>
  );
}

export type RoutineItem = { key: string; name: ReactNode; amount: ReactNode };

function RoutineAmount({ amount }: { amount: RoutineAmountText }) {
  return (
    <span className="text-base font-semibold whitespace-nowrap text-text-primary tabular-nums">
      {amount.value}
      {amount.unit && (
        <span className="text-sm font-normal text-text-secondary">{` ${amount.unit}`}</span>
      )}
    </span>
  );
}

type RoutineSource<Item> = {
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  nameOf: (item: Item, exercise: LibraryExercise | undefined) => ReactNode;
  amountOf: (
    item: Item,
    exercise: LibraryExercise | undefined,
  ) => RoutineAmountText;
};

/** A warm-up's or cool-down's rows: each exercise's name as the caller renders it, beside its amount. */
export function routineItems<Item extends { id: string; exerciseId: string }>(
  items: readonly Item[],
  source: RoutineSource<Item>,
): RoutineItem[] {
  return items.map((item) => {
    const exercise = source.exercisesById.get(item.exerciseId);

    return {
      key: item.id,
      name: source.nameOf(item, exercise),
      amount: <RoutineAmount amount={source.amountOf(item, exercise)} />,
    };
  });
}

type RoutineListProps = {
  title: string;
  items: readonly RoutineItem[];
  action?: ReactNode;
  note?: ReactNode;
  panel?: ReactNode;
};

/** A read warm-up or cool-down; absent when it holds nothing. */
export function RoutineList({
  title,
  items,
  action,
  note,
  panel,
}: RoutineListProps) {
  if (items.length === 0) return null;

  return (
    <RoutineSection
      action={action}
      frame="band"
      note={note}
      panel={panel}
      title={title}
    >
      <ul
        className={cn(
          "divide-y divide-border-subtle pb-2 @3xl:pb-3",
          DAY_GUTTER_CLASS,
          { "pt-3": panel !== undefined },
        )}
      >
        {items.map((item) => (
          <li
            className="flex min-h-14 items-center justify-between gap-4 py-1"
            key={item.key}
          >
            {item.name}
            {item.amount}
          </li>
        ))}
      </ul>
    </RoutineSection>
  );
}

type EditableRoutineProps = {
  title: string;
  action: ReactNode;
  children: ReactNode;
};

export function EditableRoutine({
  title,
  action,
  children,
}: EditableRoutineProps) {
  return (
    <RoutineSection action={action} frame="plain" title={title}>
      {children}
    </RoutineSection>
  );
}
