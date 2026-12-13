import { cn } from "~/shared/design-system/lib";

import {
  BLOCK_TYPE_LABELS,
  PlanCalendar,
  WEEKDAY_LABELS,
  type Block,
  type BlockType,
  type CalendarDay,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  dayMonthText,
  dayRangeText,
  spokenRangeText,
  weekdayDayMonthText,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { CheckInDot } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/check-in-dot";
import {
  blockSpan,
  weeksText,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import {
  BLOCK_SOFT,
  NO_DATE,
  TimelineBlocks,
  useTimelineLayout,
  useWeekToolbar,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/timeline-blocks";
import type { PlanStandings } from "./plan-standings";

const BLOCK_SWATCH: Record<BlockType, string> = {
  foundation: "bg-training-foundation",
  hypertrophy: "bg-training-hypertrophy",
  strength: "bg-training-strength",
  deload: "bg-training-deload",
};

/** A later draft's weeks carry their dates from her day 1; a draft of version 1 has none yet. */
type WeekDates = {
  firstDay: CalendarDay;
  lastDay: CalendarDay;
  formDay: CalendarDay | null;
};

type TimelineWeek = {
  weekOfPlan: number;
  weekOfBlock: number;
  totalWeeks: number;
  blockIndex: number;
  block: Block;
  dates: WeekDates | null;
  isThisWeek: boolean;
};

function undatedWeeks(blocks: readonly Block[]): TimelineWeek[][] {
  const totalWeeks = blocks.reduce((total, block) => total + block.weeks, 0);

  return blocks.map((block, blockIndex) => {
    const { startWeek } = blockSpan(blocks, blockIndex);

    return Array.from({ length: block.weeks }, (_, offset) => ({
      weekOfPlan: startWeek + offset,
      weekOfBlock: offset + 1,
      totalWeeks,
      blockIndex,
      block,
      dates: null,
      isThisWeek: false,
    }));
  });
}

function datedWeeks(
  blocks: readonly Block[],
  calendar: PlanCalendar,
  today: CalendarDay,
): TimelineWeek[][] {
  const totalWeeks = calendar.totalWeeks();
  const position = calendar.positionOn(today);
  const nowWeek = position.status === "in-plan" ? position.weekOfPlan : null;
  const weeks = calendar
    .weeks()
    .map(({ firstDay, lastDay, formDay, ...week }): TimelineWeek => ({
      ...week,
      totalWeeks,
      block: blocks[week.blockIndex],
      dates: { firstDay, lastDay, formDay },
      isThisWeek: week.weekOfPlan === nowWeek,
    }));

  return blocks.map((_, blockIndex) =>
    weeks.filter((week) => week.blockIndex === blockIndex),
  );
}

function calendarOf(
  blocks: readonly Block[],
  standings: PlanStandings,
): PlanCalendar {
  const { dayOne, checkInWeekday } = standings.dating;

  return PlanCalendar.of(
    dayOne,
    blocks.map((block) => block.weeks),
    checkInWeekday,
  );
}

function weekCellName(week: TimelineWeek): string {
  const name = BLOCK_TYPE_LABELS[week.block.type];
  const ofBlock =
    week.block.weeks === 1
      ? name
      : `${name} week ${week.weekOfBlock} of ${week.block.weeks}`;
  const { dates } = week;

  return [
    `Week ${week.weekOfPlan} of ${week.totalWeeks}`,
    ...(dates ? [spokenRangeText(dates.firstDay, dates.lastDay)] : []),
    ofBlock,
    ...(dates?.formDay
      ? [`check-in form ${weekdayDayMonthText(dates.formDay)}`]
      : []),
    ...(week.isThisWeek ? ["this week"] : []),
    "open block",
  ].join(", ");
}

/** On a dated cell the week of today reads Now on its date line, since beside the number it would run under the check-in dot. */
function WeekCorner({ week }: { week: TimelineWeek }) {
  const { dates, isThisWeek } = week;

  return (
    <>
      {dates?.formDay && (
        <CheckInDot
          className="absolute top-2 right-1.5"
          ink={isThisWeek ? "current" : "marker"}
          parity="plan-week-check-in"
        />
      )}
      {isThisWeek ? (
        <span
          aria-hidden="true"
          className="text-caption font-medium whitespace-nowrap"
          data-parity="plan-week-now"
        >
          Now
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="text-caption font-medium whitespace-nowrap"
          data-parity="plan-week-date"
        >
          {dates ? dayMonthText(dates.firstDay) : NO_DATE}
        </span>
      )}
    </>
  );
}

type WeekCellProps = {
  week: TimelineWeek;
  tabStop: boolean;
  cellRef: (element: HTMLButtonElement | null) => void;
  onFocus: () => void;
  onOpen: () => void;
};

function WeekCell({ week, tabStop, cellRef, onFocus, onOpen }: WeekCellProps) {
  return (
    <button
      aria-label={weekCellName(week)}
      className={cn(
        "relative hit-area flex w-full min-h-13 flex-col justify-between rounded-field border border-control-border-soft px-1.5 py-2 text-left text-text-primary tabular-nums",
        BLOCK_SOFT[week.block.type],
        {
          "border-surface-inverted bg-surface-inverted text-text-inverted":
            week.isThisWeek,
        },
      )}
      data-parity="plan-week"
      data-week={week.weekOfPlan}
      onClick={onOpen}
      onFocus={onFocus}
      ref={cellRef}
      tabIndex={tabStop ? 0 : -1}
      type="button"
    >
      <span
        aria-hidden="true"
        className="flex items-baseline gap-1.5 text-base font-medium"
        data-parity="plan-week-number"
      >
        {week.weekOfPlan}
      </span>
      <WeekCorner week={week} />
    </button>
  );
}

function CheckInKey({ standings }: { standings: PlanStandings }) {
  const { checkInWeekday } = standings.dating;
  const cadence = "Check-in form day, every two weeks";

  return (
    <p className="flex items-center gap-2 text-sm text-text-secondary">
      <CheckInDot parity="check-in-key-dot" />
      {checkInWeekday
        ? `${cadence}, on ${WEEKDAY_LABELS[checkInWeekday]}s`
        : cadence}
    </p>
  );
}

function currentBlockIndexOf(
  standings: PlanStandings | undefined,
): number | null {
  const index =
    standings?.places.findIndex(
      ({ standing }) => standing.status === "current",
    ) ?? -1;

  return index < 0 ? null : index;
}

type PlanTimelineProps = {
  blocks: readonly Block[];
  standings?: PlanStandings;
  onOpenBlock: (blockIndex: number) => void;
};

export function PlanTimeline({
  blocks,
  standings,
  onOpenBlock,
}: PlanTimelineProps) {
  const calendar = standings && calendarOf(blocks, standings);
  const byBlock =
    calendar && standings
      ? datedWeeks(blocks, calendar, standings.dating.today)
      : undatedWeeks(blocks);
  const allWeeks = byBlock.flat();
  const totalWeeks = allWeeks.length;
  const nowWeek = allWeeks.find((week) => week.isThisWeek)?.weekOfPlan;
  const { ref, layout } = useTimelineLayout(totalWeeks);
  const toolbar = useWeekToolbar<HTMLButtonElement>(totalWeeks, nowWeek ?? 1);

  function spanOf(index: number): string[] {
    const { weeks } = blocks[index];
    const span = calendar?.blockSpan(index);

    return [
      ...(weeks > 1 ? [weeksText(weeks)] : []),
      ...(span ? [dayRangeText(span.firstDay, span.lastDay)] : []),
    ];
  }

  return (
    <div className="grid gap-3" data-parity="plan-timeline" ref={ref}>
      <div aria-label="Plan weeks" onKeyDown={toolbar.onKeyDown} role="toolbar">
        <TimelineBlocks
          blocks={blocks}
          byBlock={byBlock}
          currentBlock={currentBlockIndexOf(standings)}
          layout={layout}
          renderWeek={(week) => (
            <WeekCell
              cellRef={toolbar.cellRef(week.weekOfPlan)}
              onFocus={() => toolbar.holdTabStop(week.weekOfPlan)}
              onOpen={() => onOpenBlock(week.blockIndex)}
              tabStop={toolbar.isTabStop(week.weekOfPlan)}
              week={week}
            />
          )}
          spanOf={spanOf}
        />
      </div>
      {standings && <CheckInKey standings={standings} />}
    </div>
  );
}

export function PlanStrip({
  blocks,
  standings,
}: {
  blocks: readonly Block[];
  standings?: PlanStandings;
}) {
  return (
    <span
      aria-hidden="true"
      className="flex h-1.5 gap-0.5"
      data-parity="plan-strip"
    >
      {blocks.map((block, index) => (
        <span
          className={cn("rounded-full", BLOCK_SWATCH[block.type], {
            "opacity-40": standings?.places[index].standing.status === "ended",
          })}
          data-parity={`plan-strip-segment-${index + 1}`}
          key={block.id}
          style={{ flexGrow: block.weeks, flexBasis: 0 }}
        />
      ))}
    </span>
  );
}
