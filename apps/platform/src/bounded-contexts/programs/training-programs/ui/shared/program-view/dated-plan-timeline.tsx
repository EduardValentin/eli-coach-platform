import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { HoverCard } from "radix-ui";
import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";

import {
  type BlockType,
  type CalendarDay,
  type PlanCalendar,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockNumber } from "./block-number";
import {
  dayMonthText,
  dayRangeText,
  spokenRangeText,
  weekdayDayMonthText,
} from "./calendar-days";
import { CheckInDot } from "./check-in-dot";
import {
  BLOCK_SOFT,
  TimelineBlocks,
  useTimelineLayout,
  weeksText,
  type TimelineLayout,
} from "./timeline-blocks";
import { weekOfBlockText, weekOfPlanText } from "./week-view";

const NO_DATE = " ";
const PEEK_OPEN_DELAY_MS = 150;
const PEEK_CLOSE_DELAY_MS = 200;
const PEEK_COLLISION_PADDING_PX = 16;

/** What choosing a week does: show it on this page, or follow a link to the page that shows it. */
export type TimelineWeekAction =
  | { kind: "select"; label: string; onSelect: (weekOfPlan: number) => void }
  | { kind: "link"; label: string; hrefOf: (weekOfPlan: number) => string };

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

function spokenWeek(week: DatedWeek, marks: WeekMarks): string {
  return [
    weekOfPlanText(week),
    spokenRangeText(week.firstDay, week.lastDay),
    weekOfBlockText(week, "long"),
    ...(week.formDay
      ? [`check-in form ${weekdayDayMonthText(week.formDay)}`]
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
    "relative hit-area flex w-full rounded-field border border-control-border-soft text-text-primary tabular-nums",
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

type WeekFaceProps = {
  week: DatedWeek;
  face: TimelineLayout;
  marks: WeekMarks;
};

/** A row cell keeps its date line, blank or not, so the cells of a row stay one height. */
function WeekFace({ week, face, marks }: WeekFaceProps) {
  const dotInk = marks.has("now") ? "current" : "marker";

  return (
    <>
      <span
        aria-hidden="true"
        className={cn("flex items-baseline font-medium", {
          "gap-1.5 text-base": face === "row",
          "flex-col items-center text-sm leading-none": face === "stacked",
        })}
        data-parity="plan-week-number"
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
          <CheckInDot ink={dotInk} parity="plan-week-check-in" />
        </span>
      )}
      {face === "row" && (
        <>
          {week.formDay && (
            <CheckInDot
              className="absolute top-2 right-1.5"
              ink={dotInk}
              parity="plan-week-check-in"
            />
          )}
          <span
            aria-hidden="true"
            className="text-caption font-medium whitespace-nowrap"
            data-parity="plan-week-date"
          >
            {week.formDay ? dayMonthText(week.formDay) : NO_DATE}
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
  action: TimelineWeekAction;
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
  const cellProps = {
    "aria-current": marks.has("shown") ? ("true" as const) : undefined,
    "aria-label": `${action.label}: ${spokenWeek(week, marks)}`,
    className: weekCellClass(week, face, marks),
    "data-parity": "plan-week",
    "data-week": week.weekOfPlan,
    onFocus,
    onPointerEnter,
    onPointerLeave,
    tabIndex: focus === "tab-stop" ? 0 : -1,
  };
  const content = <WeekFace face={face} marks={marks} week={week} />;

  if (action.kind === "link") {
    return (
      <HoverCard.Trigger asChild>
        <Link ref={cellRef} to={action.hrefOf(week.weekOfPlan)} {...cellProps}>
          {content}
        </Link>
      </HoverCard.Trigger>
    );
  }

  return (
    <HoverCard.Trigger asChild>
      <button
        onClick={() => action.onSelect(week.weekOfPlan)}
        ref={cellRef}
        type="button"
        {...cellProps}
      >
        {content}
      </button>
    </HoverCard.Trigger>
  );
}

function CheckInKey() {
  return (
    <p className="flex items-center gap-2 text-sm text-text-secondary">
      <CheckInDot ink="marker" parity="check-in-key-dot" />
      Check-in form day, every two weeks
    </p>
  );
}

function weekReachedByKey(
  key: string,
  week: number,
  total: number,
): number | null {
  if (key === "ArrowRight") return Math.min(week + 1, total);
  if (key === "ArrowLeft") return Math.max(week - 1, 1);
  if (key === "Home") return 1;

  return key === "End" ? total : null;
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

type DatedPlanTimelineProps = {
  blocks: readonly DatedBlock[];
  calendar: PlanCalendar;
  today: CalendarDay;
  shownWeek?: number;
  weekAction: TimelineWeekAction;
};

/** The plan's weeks on the viewer's calendar as one toolbar; resting on a week, by pointer or focus, peeks it. */
export function DatedPlanTimeline({
  blocks,
  calendar,
  today,
  shownWeek,
  weekAction,
}: DatedPlanTimelineProps) {
  const totalWeeks = calendar.totalWeeks();
  const position = calendar.positionOn(today);
  const nowWeek = position.status === "in-plan" ? position.weekOfPlan : null;
  const currentBlock =
    position.status === "in-plan" ? position.blockIndex : null;
  const weeks = calendar.weeks().map((week): DatedWeek => ({
    ...week,
    totalWeeks,
    block: blocks[week.blockIndex],
  }));
  const byBlock = blocks.map((_, blockIndex) =>
    weeks.filter((week) => week.blockIndex === blockIndex),
  );
  const { ref, layout } = useTimelineLayout(totalWeeks);
  const [peekWeek, setPeekWeek] = useState<number | null>(null);
  const [tabWeek, setTabWeek] = useState(shownWeek ?? nowWeek ?? 1);
  const cells = useRef(new Map<number, HTMLElement>());
  const pointerWeek = useRef<number | null>(null);

  function spanOf(blockIndex: number): string[] {
    const { firstDay, lastDay } = calendar.blockSpan(blockIndex);
    const { weeks: blockWeeks } = blocks[blockIndex];

    return [
      ...(blockWeeks > 1 ? [weeksText(blockWeeks)] : []),
      dayRangeText(firstDay, lastDay),
    ];
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const week = Number((event.target as HTMLElement).dataset.week);
    if (!week) return;
    const next = weekReachedByKey(event.key, week, totalWeeks);
    if (next === null) return;
    event.preventDefault();
    cells.current.get(next)?.focus();
  }

  function isRestedOn(weekOfPlan: number): boolean {
    return (
      pointerWeek.current === weekOfPlan ||
      document.activeElement === cells.current.get(weekOfPlan)
    );
  }

  /** The hover card can ask to open after the pointer and focus have both left its week. */
  function startPeek(weekOfPlan: number) {
    if (!isRestedOn(weekOfPlan)) return;
    setPeekWeek(weekOfPlan);
  }

  function endPeek(weekOfPlan: number) {
    setPeekWeek((current) => (current === weekOfPlan ? null : current));
  }

  function renderWeek(week: DatedWeek) {
    const marks = marksOf(week.weekOfPlan, {
      now: nowWeek,
      shown: shownWeek,
      peeked: peekWeek,
    });

    return (
      <HoverCard.Root
        closeDelay={PEEK_CLOSE_DELAY_MS}
        onOpenChange={(open) =>
          open ? startPeek(week.weekOfPlan) : endPeek(week.weekOfPlan)
        }
        open={marks.has("peeked")}
        openDelay={PEEK_OPEN_DELAY_MS}
      >
        <WeekCell
          action={weekAction}
          cellRef={(element) => {
            if (element) cells.current.set(week.weekOfPlan, element);
            else cells.current.delete(week.weekOfPlan);
          }}
          face={layout}
          focus={tabWeek === week.weekOfPlan ? "tab-stop" : "roving"}
          marks={marks}
          onFocus={() => setTabWeek(week.weekOfPlan)}
          onPointerEnter={() => {
            pointerWeek.current = week.weekOfPlan;
          }}
          onPointerLeave={() => {
            if (pointerWeek.current === week.weekOfPlan) {
              pointerWeek.current = null;
            }
          }}
          week={week}
        />
        <HoverCard.Portal>
          <HoverCard.Content
            align="center"
            aria-hidden="true"
            className="z-floating-over-sheet w-62 origin-(--radix-hover-card-content-transform-origin) rounded-card border bg-surface-base p-4 text-text-primary shadow-action outline-none motion-safe:data-[state=closed]:animate-[ui-popover-out_150ms_ease-out] motion-safe:data-[state=open]:animate-[ui-popover-in_150ms_ease-out]"
            collisionPadding={PEEK_COLLISION_PADDING_PX}
            data-parity="plan-week-peek"
            side="bottom"
            sideOffset={4}
          >
            <TimelineWeekPeek marks={marks} week={week} />
          </HoverCard.Content>
        </HoverCard.Portal>
      </HoverCard.Root>
    );
  }

  return (
    <div className="grid gap-3" data-parity="plan-timeline" ref={ref}>
      <div aria-label="Plan weeks" onKeyDown={onKeyDown} role="toolbar">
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
      <CheckInKey />
    </div>
  );
}
