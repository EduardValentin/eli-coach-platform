import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "~/shared/design-system/primitives";
import { useRef, useState, type RefObject } from "react";
import { Link } from "react-router";

import type {
  BlockType,
  CalendarDay,
  PlanCalendar,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

import { BlockNumber } from "./block-number";
import {
  dayMonthText,
  dayRangeText,
  spokenRangeText,
  weekdayDayMonthText,
} from "./calendar-days";
import { CheckInDot } from "./check-in-dot";
import { useDocumentWording } from "./document-wording";
import { weeksText } from "./plan-weeks";
import {
  BLOCK_SOFT,
  NO_DATE,
  TimelineBlocks,
  useTimelineLayout,
  useWeekToolbar,
  type TimelineLayout,
} from "./timeline-blocks";
import { weekOfBlockText, weekOfPlanText } from "./week-wording";

const PEEK_COLLISION_PADDING_PX = 16;

/** What choosing a week does: show it here, follow a link, for `anchor` link only the weeks that have an address, or for `none` nothing. */
export type TimelineWeekAction =
  | { kind: "select"; label: string; onSelect: (weekOfPlan: number) => void }
  | { kind: "link"; label: string; hrefOf: (weekOfPlan: number) => string }
  | {
      kind: "anchor";
      hrefOf: (weekOfPlan: number) => string | null;
      /** Names the weekday in the check-in key. */
      checkInWeekday?: Weekday | null;
    }
  | { kind: "none"; checkInWeekday?: Weekday | null };

export type InteractiveWeekAction = Exclude<
  TimelineWeekAction,
  { kind: "anchor" | "none" }
>;
export type StaticWeekAction = Extract<
  TimelineWeekAction,
  { kind: "anchor" | "none" }
>;

type DatedBlock = {
  id: string;
  type: BlockType;
  weeks: number;
  written: boolean;
};

type PlanWeek = ReturnType<PlanCalendar["weeks"]>[number];

type DatedWeek = PlanWeek & { totalWeeks: number; block: DatedBlock };

type WeekMark = "now" | "shown" | "peeked";

type WeekMarks = ReadonlySet<WeekMark>;

function spokenWeek(
  week: DatedWeek,
  marks: WeekMarks,
  sheet: DocumentWording,
): string {
  return [
    weekOfPlanText(week, sheet),
    spokenRangeText(week.firstDay, week.lastDay, sheet.dates),
    weekOfBlockText(week, "long", sheet),
    ...(week.formDay
      ? [
          sheet.glance.checkInFormOn(
            weekdayDayMonthText(week.formDay, sheet.dates),
          ),
        ]
      : []),
    ...(marks.has("now") ? ["this week"] : []),
  ].join(", ");
}

function TimelineWeekPeek({
  week,
  marks,
}: {
  week: DatedWeek;
  marks: WeekMarks;
}) {
  return (
    <div className="grid gap-2 text-sm text-text-primary">
      <p className="flex items-baseline justify-between gap-3">
        <span className={WIDGET_TITLE_CLASS}>{weekOfPlanText(week)}</span>
        <span className="text-text-secondary tabular-nums">
          {dayRangeText(week.firstDay, week.lastDay)}
        </span>
      </p>
      <p className="flex items-center gap-2">
        <BlockNumber block={week.block} index={week.blockIndex} size="xs" />
        {weekOfBlockText(week, "short")}
      </p>
      {week.formDay && (
        <p className="flex items-center gap-2">
          <CheckInDot />
          {`Check-in form ${weekdayDayMonthText(week.formDay)}`}
        </p>
      )}
      {!week.block.written && (
        <p className="text-text-secondary">Not written yet</p>
      )}
      {marks.has("shown") && (
        <p className="pt-1 text-text-secondary">Shown in the week card</p>
      )}
    </div>
  );
}

function weekCellClass(
  week: DatedWeek,
  face: TimelineLayout,
  marks: WeekMarks,
): string {
  const now = marks.has("now");

  return cn(
    "relative flex w-full rounded-field border border-control-border-soft text-text-primary tabular-nums",
    BLOCK_SOFT[week.block.type],
    {
      "min-h-13 flex-col justify-between px-1.5 py-2 text-left": face === "row",
      "min-h-12 flex-col items-center justify-center gap-1": face === "stacked",
      "border-surface-inverted bg-surface-inverted text-text-inverted": now,
      "aria-[current=true]:selected-cell": !now,
      "border-dashed border-text-primary": marks.has("peeked") && !now,
    },
  );
}

/** A calendar dates every week by its start; a timeline that chooses weeks dates only its check-in weeks. */
type WeekDating = "start" | "check-in";

type WeekFaceProps = {
  week: DatedWeek;
  face: TimelineLayout;
  dating: WeekDating;
  marks: WeekMarks;
};

function datedOn(week: DatedWeek, dating: WeekDating): CalendarDay | null {
  return dating === "start" ? week.firstDay : week.formDay;
}

/** A row cell keeps its date line, blank or not, so the cells of a row stay one height. */
function WeekFace({ week, face, dating, marks }: WeekFaceProps) {
  const dated = datedOn(week, dating);
  const dotInk = marks.has("now") ? "current" : "marker";
  const { dates } = useDocumentWording();

  return (
    <>
      <span
        aria-hidden="true"
        className={cn("flex items-baseline font-medium", {
          "gap-1.5 text-base": face === "row",
          "flex-col items-center text-sm leading-none": face === "stacked",
        })}
      >
        {week.weekOfPlan}
        {marks.has("now") && (
          <span className={cn("text-xs", { "mt-1": face === "stacked" })}>
            Now
          </span>
        )}
      </span>
      {week.formDay && face === "stacked" && (
        <span aria-hidden="true" className="flex items-center">
          <CheckInDot ink={dotInk} />
        </span>
      )}
      {face === "row" && (
        <>
          {week.formDay && (
            <CheckInDot className="absolute top-2 right-1.5" ink={dotInk} />
          )}
          <span
            aria-hidden="true"
            className="text-caption font-medium whitespace-nowrap"
          >
            {dated ? dayMonthText(dated, dates) : NO_DATE}
          </span>
        </>
      )}
    </>
  );
}

type WeekCellProps = {
  week: DatedWeek;
  face: TimelineLayout;
  marks: WeekMarks;
  focus: CellFocus;
  action: InteractiveWeekAction;
  cellRef: (element: HTMLElement | null) => void;
  onFocus: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

/** The one week of the toolbar that Tab reaches; the others are reached with the arrow keys. */
type CellFocus = "tab-stop" | "roving";

function WeekCell({
  week,
  face,
  marks,
  focus,
  action,
  cellRef,
  onFocus,
  onPointerEnter,
  onPointerLeave,
}: WeekCellProps) {
  const sheet = useDocumentWording();
  const cellProps = {
    "aria-current": marks.has("shown") ? ("true" as const) : undefined,
    "aria-label": `${action.label}: ${spokenWeek(week, marks, sheet)}`,
    className: cn("hit-area", weekCellClass(week, face, marks)),
    "data-week": week.weekOfPlan,
    onFocus,
    onPointerEnter,
    onPointerLeave,
    tabIndex: focus === "tab-stop" ? 0 : -1,
  };
  const content = (
    <WeekFace dating="check-in" face={face} marks={marks} week={week} />
  );

  if (action.kind === "link") {
    return (
      <HoverCardTrigger asChild>
        <Link ref={cellRef} to={action.hrefOf(week.weekOfPlan)} {...cellProps}>
          {content}
        </Link>
      </HoverCardTrigger>
    );
  }

  return (
    <HoverCardTrigger asChild>
      <button
        onClick={() => action.onSelect(week.weekOfPlan)}
        ref={cellRef}
        type="button"
        {...cellProps}
      >
        {content}
      </button>
    </HoverCardTrigger>
  );
}

type StaticWeekCellProps = {
  week: DatedWeek;
  action: StaticWeekAction;
};

const NO_MARKS: WeekMarks = new Set();

function StaticWeekCell({ week, action }: StaticWeekCellProps) {
  const href = action.kind === "anchor" ? action.hrefOf(week.weekOfPlan) : null;
  const sheet = useDocumentWording();
  const content = (
    <>
      <WeekFace dating="start" face="row" marks={NO_MARKS} week={week} />
      <span className="sr-only">{spokenWeek(week, NO_MARKS, sheet)}</span>
    </>
  );
  const className = weekCellClass(week, "row", NO_MARKS);

  if (href) {
    return (
      <a
        className={cn("hit-area hover:border-text-primary", className)}
        href={href}
      >
        {content}
      </a>
    );
  }

  return (
    <div
      className={cn(className, {
        "bg-surface-subtle text-text-secondary": action.kind === "anchor",
      })}
    >
      {content}
    </div>
  );
}

function CheckInKey({ weekday }: { weekday: Weekday | null }) {
  const { glance } = useDocumentWording();

  return (
    <p className="flex items-center gap-2 text-sm text-text-secondary">
      <CheckInDot ink="marker" />
      {weekday ? glance.checkInKeyOn(weekday) : glance.checkInKey}
    </p>
  );
}

type MarkedWeeks = {
  now: number | null;
  shown?: number;
  peeked: number | null;
};

function marksOf(weekOfPlan: number, marked: MarkedWeeks): WeekMarks {
  const marks = new Set<WeekMark>();
  if (marked.now === weekOfPlan) marks.add("now");
  if (marked.shown === weekOfPlan) marks.add("shown");
  if (marked.peeked === weekOfPlan) marks.add("peeked");

  return marks;
}

function useWeekPeek(cellOf: (weekOfPlan: number) => HTMLElement | undefined) {
  const [peekedWeek, setPeekedWeek] = useState<number | null>(null);
  const pointerWeek = useRef<number | null>(null);

  function isRestedOn(weekOfPlan: number): boolean {
    return (
      pointerWeek.current === weekOfPlan ||
      document.activeElement === cellOf(weekOfPlan)
    );
  }

  /** The hover card can ask to open after the pointer and focus have both left its week. */
  function startPeek(weekOfPlan: number) {
    if (!isRestedOn(weekOfPlan)) return;
    setPeekedWeek(weekOfPlan);
  }

  function endPeek(weekOfPlan: number) {
    setPeekedWeek((current) => (current === weekOfPlan ? null : current));
  }

  return {
    peekedWeek,
    pointerHandlers: (weekOfPlan: number) => ({
      onPointerEnter: () => {
        pointerWeek.current = weekOfPlan;
      },
      onPointerLeave: () => {
        if (pointerWeek.current === weekOfPlan) pointerWeek.current = null;
      },
    }),
    onOpenChange: (weekOfPlan: number) => (open: boolean) => {
      if (open) startPeek(weekOfPlan);
      else endPeek(weekOfPlan);
    },
  };
}

type DatedPlan = {
  blocks: readonly DatedBlock[];
  calendar: PlanCalendar;
};

/** A static timeline has no today: it is the same whenever it is read. */
type StaticTimelineProps = DatedPlan & {
  today?: never;
  shownWeek?: never;
  weekAction: StaticWeekAction;
};

type ViewerTimelineProps = DatedPlan & {
  today: CalendarDay;
  shownWeek?: number;
  weekAction: InteractiveWeekAction;
};

type DatedPlanTimelineProps = StaticTimelineProps | ViewerTimelineProps;

function isStatic(props: DatedPlanTimelineProps): props is StaticTimelineProps {
  return props.weekAction.kind === "anchor" || props.weekAction.kind === "none";
}

type TimelineShape = {
  byBlock: DatedWeek[][];
  spanOf: (blockIndex: number) => string[];
};

function shapeOf(
  { blocks, calendar }: DatedPlan,
  sheet: DocumentWording,
): TimelineShape {
  const totalWeeks = calendar.totalWeeks();
  const weeks = calendar.weeks().map((week): DatedWeek => ({
    ...week,
    totalWeeks,
    block: blocks[week.blockIndex],
  }));

  return {
    byBlock: blocks.map((_, blockIndex) =>
      weeks.filter((week) => week.blockIndex === blockIndex),
    ),
    spanOf: (blockIndex) => {
      const { firstDay, lastDay } = calendar.blockSpan(blockIndex);
      const { weeks: blockWeeks } = blocks[blockIndex];

      return [
        ...(blockWeeks > 1 ? [weeksText(blockWeeks, sheet)] : []),
        dayRangeText(firstDay, lastDay, sheet.dates),
      ];
    },
  };
}

/** The plan's weeks on its calendar; resting on a week of a timeline with a today, by pointer or focus, peeks it. */
export function DatedPlanTimeline(props: DatedPlanTimelineProps) {
  const { blocks, calendar } = props;
  const sheet = useDocumentWording();
  const shape = shapeOf(props, sheet);
  const { ref, layout } = useTimelineLayout(calendar.totalWeeks());

  if (isStatic(props)) {
    const { weekAction } = props;

    return (
      <div className="grid gap-3" ref={ref}>
        <TimelineBlocks
          blocks={blocks}
          byBlock={shape.byBlock}
          currentBlock={null}
          dating="start"
          layout={layout}
          renderWeek={(week) => (
            <StaticWeekCell action={weekAction} week={week} />
          )}
          spanOf={shape.spanOf}
        />
        <CheckInKey weekday={weekAction.checkInWeekday ?? null} />
      </div>
    );
  }

  return (
    <InteractiveTimeline
      {...props}
      shape={shape}
      timelineRef={ref}
      timelineLayout={layout}
    />
  );
}

type InteractiveTimelineProps = ViewerTimelineProps & {
  shape: TimelineShape;
  timelineRef: RefObject<HTMLDivElement | null>;
  timelineLayout: TimelineLayout;
};

function InteractiveTimeline({
  blocks,
  calendar,
  today,
  shownWeek,
  weekAction,
  shape,
  timelineRef: ref,
  timelineLayout: layout,
}: InteractiveTimelineProps) {
  const totalWeeks = calendar.totalWeeks();
  const position = calendar.positionOn(today);
  const nowWeek = position.status === "in-plan" ? position.weekOfPlan : null;
  const currentBlock =
    position.status === "in-plan" ? position.blockIndex : null;
  const { byBlock, spanOf } = shape;
  const toolbar = useWeekToolbar<HTMLElement>(
    totalWeeks,
    shownWeek ?? nowWeek ?? 1,
  );
  const { peekedWeek, pointerHandlers, onOpenChange } = useWeekPeek(
    toolbar.cellOf,
  );

  function renderWeek(week: DatedWeek) {
    const marks = marksOf(week.weekOfPlan, {
      now: nowWeek,
      shown: shownWeek,
      peeked: peekedWeek,
    });

    return (
      <HoverCard
        onOpenChange={onOpenChange(week.weekOfPlan)}
        open={marks.has("peeked")}
      >
        <WeekCell
          action={weekAction}
          cellRef={toolbar.cellRef(week.weekOfPlan)}
          face={layout}
          focus={toolbar.isTabStop(week.weekOfPlan) ? "tab-stop" : "roving"}
          marks={marks}
          onFocus={() => toolbar.holdTabStop(week.weekOfPlan)}
          {...pointerHandlers(week.weekOfPlan)}
          week={week}
        />
        <HoverCardContent
          align="center"
          aria-hidden="true"
          className="w-62"
          collisionPadding={PEEK_COLLISION_PADDING_PX}
          side="bottom"
        >
          <TimelineWeekPeek marks={marks} week={week} />
        </HoverCardContent>
      </HoverCard>
    );
  }

  return (
    <div className="grid gap-3" ref={ref}>
      <div aria-label="Plan weeks" onKeyDown={toolbar.onKeyDown} role="toolbar">
        <TimelineBlocks
          blocks={blocks}
          byBlock={byBlock}
          currentBlock={currentBlock}
          dating="check-in"
          layout={layout}
          renderWeek={renderWeek}
          spanOf={spanOf}
        />
      </div>
      <CheckInKey weekday={null} />
    </div>
  );
}
