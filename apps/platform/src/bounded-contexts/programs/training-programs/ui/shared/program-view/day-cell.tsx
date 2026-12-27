import { cva } from "class-variance-authority";
import { Dumbbell, Footprints, Moon, type LucideIcon } from "lucide-react";

import { cn } from "~/shared/design-system/lib";

import { weekdayAbbreviation } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { type DayPlan, type WeekDay } from "./week-view";
import { dayDateText, dayLengthOf, dayPlanName } from "./week-wording";

export type DayKind = DayPlan["kind"];

export const dayCellVariants = cva("relative grid w-full min-w-0 border", {
  variants: {
    kind: {
      session: "border-control-border-soft bg-surface-base",
      cardio:
        "border-training-recovery bg-training-recovery-soft text-training-recovery-ink",
      rest: "border-control-border-soft bg-surface-neutral",
    },
    variant: {
      rail: "min-h-20.5 grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-0.75 border-border-subtle px-0 py-2 text-center @day-names:min-h-27.5 @day-names:gap-1",
      compact:
        "h-full grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] justify-items-start gap-x-1.5 gap-y-5 rounded-control px-2.5 py-2 text-left",
      agenda: cn(
        "min-h-13 grid-cols-[2.75rem_1.25rem_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-control px-3 py-1.5 text-left",
        "sheet:row-span-3 sheet:min-h-0 sheet:grid-cols-1 sheet:grid-rows-subgrid sheet:items-start sheet:gap-x-0 sheet:border-0 sheet:bg-transparent sheet:p-0",
      ),
      tile: "aspect-square grid-cols-[minmax(0,1fr)_auto] content-between items-end rounded-control p-(--tile-inset) text-left [--tile-inset:1.8mm]",
    },
  },
  compoundVariants: [
    {
      variant: "rail",
      kind: "session",
      class: "bg-surface-soft text-text-primary",
    },
    {
      variant: "rail",
      kind: "cardio",
      class:
        "bg-brand-secondary-surface text-brand-secondary hover:text-brand-secondary",
    },
    {
      variant: "rail",
      kind: "rest",
      class: "bg-surface-neutral text-text-primary",
    },
    {
      variant: "compact",
      kind: "session",
      class: "hover:bg-surface-subtle",
    },
    {
      variant: "compact",
      kind: "cardio",
      class: "hover:border-training-recovery-ink",
    },
    {
      variant: "compact",
      kind: "rest",
      class: "hover:bg-surface-muted-hover",
    },
    {
      variant: ["agenda", "tile"],
      kind: "rest",
      class: "border-transparent",
    },
  ],
});

export const KIND_ICON: Record<DayKind, LucideIcon> = {
  session: Dumbbell,
  cardio: Footprints,
  rest: Moon,
};

export const KIND_GLYPH_STROKE: Record<DayKind, number> = {
  session: 2.5,
  cardio: 2,
  rest: 1.5,
};

export const KIND_GLYPH_CLASS: Record<DayKind, string> = {
  session: "text-text-primary",
  cardio: "text-training-recovery",
  rest: "text-text-secondary",
};

export const KIND_META_CLASS: Record<DayKind, string> = {
  session: "text-text-secondary",
  cardio: "text-training-recovery-ink",
  rest: "text-neutral-ink",
};

export const KIND_NAME_CLASS: Record<DayKind, string> = {
  session: "text-text-primary",
  cardio: "text-training-recovery-ink",
  rest: "text-neutral-ink",
};

function DayGlyph({ day }: { day: WeekDay }) {
  const { kind } = day.plan;
  const Glyph = KIND_ICON[kind];

  return (
    <Glyph
      aria-hidden="true"
      className={cn("size-4 shrink-0", KIND_GLYPH_CLASS[kind])}
      strokeWidth={KIND_GLYPH_STROKE[kind]}
    />
  );
}

const DAY_FACE_CLASS =
  "col-span-full row-start-2 grid h-full content-between justify-items-start gap-1.5 text-left";

/** The pointer area spans the whole card, so a click anywhere on it opens the day; the card's own controls sit above it. */
const CARD_WIDE_BUTTON_CLASS =
  "cursor-pointer font-medium outline-none after:absolute after:inset-0 after:rounded-control after:content-[''] focus-visible:after:ring-[3px] focus-visible:after:ring-focus-ring/50";

type DayFaceProps = { day: WeekDay; onOpen?: () => void };

/** The plan and its length under the top line of a `compact` card; with `onOpen` it is the card's one open control. */
export function DayFace({ day, onOpen }: DayFaceProps) {
  const { kind } = day.plan;
  const length = dayLengthOf(day.plan);
  const face = (
    <>
      <span
        className={cn(
          "line-clamp-2 text-sm font-medium text-balance break-words",
          KIND_NAME_CLASS[kind],
        )}
      >
        {dayPlanName(day.plan)}
      </span>
      <span className="flex items-center gap-1.5">
        <DayGlyph day={day} />
        {length && (
          <>
            <span
              aria-hidden="true"
              className={cn("text-sm tabular-nums", KIND_META_CLASS[kind])}
            >
              {length.shown}
            </span>
            <span className="sr-only">{length.spoken}</span>
          </>
        )}
      </span>
    </>
  );
  if (!onOpen) {
    return <div className={DAY_FACE_CLASS}>{face}</div>;
  }

  return (
    <button
      className={cn(DAY_FACE_CLASS, CARD_WIDE_BUTTON_CLASS)}
      onClick={onOpen}
      type="button"
    >
      {face}
    </button>
  );
}

function spokenRailDay(day: WeekDay): string {
  return [
    dayDateText(day),
    dayPlanName(day.plan),
    ...(day.isToday ? ["today"] : []),
  ].join(", ");
}

/** The face of a day in the day strip; all of it takes the cell's ink. */
export function DayCell({ day }: { day: WeekDay }) {
  const Glyph = KIND_ICON[day.plan.kind];

  return (
    <>
      <span aria-hidden="true" className="contents">
        <span className="text-xs font-medium">
          {weekdayAbbreviation(day.weekday)}
        </span>
        {day.date && (
          <span
            className={cn(
              "inline-flex size-6.25 items-center justify-center rounded-full border text-base leading-none font-bold tabular-nums",
              {
                "border-current": day.isToday,
                "border-transparent": !day.isToday,
              },
            )}
          >
            {day.date.parts().day}
          </span>
        )}
        <Glyph className="size-4.5" strokeWidth={1.8} />
        <span className="hidden w-full truncate text-caption font-medium @day-names:block">
          {dayPlanName(day.plan)}
        </span>
      </span>
      <span className="sr-only">{spokenRailDay(day)}</span>
    </>
  );
}
