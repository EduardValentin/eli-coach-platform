import { cn } from "~/shared/design-system/lib";

import {
  BLOCK_TYPE_LABELS,
  WEEKDAY_LABELS,
  type BlockType,
  type CalendarDay,
  type PlanCalendar,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  dayMonthText,
  dayRangeText,
  spokenRangeText,
  weekdayDayMonthText,
} from "./calendar-days";
import {
  BLOCK_SOFT,
  TimelineBlocks,
  useTimelineLayout,
  weeksText,
} from "./timeline-blocks";

type DatedBlock = { id: string; type: BlockType; weeks: number };

type PlanWeek = ReturnType<PlanCalendar["weeks"]>[number];

type DatedWeek = PlanWeek & {
  totalWeeks: number;
  block: DatedBlock;
  current: boolean;
};

type CheckInDotInk = "marker" | "current";

const CHECK_IN_DOT_INK: Record<CheckInDotInk, string> = {
  marker: "bg-check-in-marker",
  current: "bg-current",
};

function CheckInDot({
  ink,
  parity,
  className,
}: {
  ink: CheckInDotInk;
  parity?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-full",
        CHECK_IN_DOT_INK[ink],
        className,
      )}
      data-parity={parity}
    />
  );
}

function weekOfBlockText(week: DatedWeek): string {
  const name = BLOCK_TYPE_LABELS[week.block.type];

  return week.block.weeks === 1
    ? `${name} block`
    : `${name} block, week ${week.weekOfBlock} of ${week.block.weeks}`;
}

function spokenWeek(week: DatedWeek): string {
  return [
    `Week ${week.weekOfPlan} of ${week.totalWeeks}`,
    spokenRangeText(week.firstDay, week.lastDay),
    weekOfBlockText(week),
    ...(week.formDay
      ? [`check-in form ${weekdayDayMonthText(week.formDay)}`]
      : []),
    ...(week.current ? ["this week"] : []),
  ].join(", ");
}

function WeekCell({ week }: { week: DatedWeek }) {
  return (
    <div
      className={cn(
        "relative flex min-h-13 w-full flex-col justify-between rounded-field border border-control-border-soft px-1.5 py-2 text-left text-text-primary tabular-nums",
        BLOCK_SOFT[week.block.type],
        {
          "border-surface-inverted bg-surface-inverted text-text-inverted":
            week.current,
        },
      )}
      data-parity="plan-week"
    >
      <span
        aria-hidden="true"
        className="flex items-baseline gap-1.5 text-base font-medium"
        data-parity="plan-week-number"
      >
        {week.weekOfPlan}
      </span>
      {week.formDay && (
        <CheckInDot
          className="absolute top-2 right-1.5"
          ink={week.current ? "current" : "marker"}
          parity="plan-week-check-in"
        />
      )}
      {week.current ? (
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
          {dayMonthText(week.firstDay)}
        </span>
      )}
      <span className="sr-only">{spokenWeek(week)}</span>
    </div>
  );
}

function CheckInKey({ calendar }: { calendar: PlanCalendar }) {
  const weekday = WEEKDAY_LABELS[calendar.formDay(1).weekday()];

  return (
    <p className="flex items-center gap-2 text-sm text-text-secondary">
      <CheckInDot ink="marker" parity="check-in-key-dot" />
      {`Check-in form day, every two weeks, on ${weekday}s`}
    </p>
  );
}

type DatedPlanTimelineProps = {
  blocks: readonly DatedBlock[];
  calendar: PlanCalendar;
  today: CalendarDay;
};

export function DatedPlanTimeline({
  blocks,
  calendar,
  today,
}: DatedPlanTimelineProps) {
  const totalWeeks = calendar.totalWeeks();
  const position = calendar.positionOn(today);
  const currentWeek =
    position.status === "in-plan" ? position.weekOfPlan : null;
  const currentBlock =
    position.status === "in-plan" ? position.blockIndex : null;
  const weeks = calendar.weeks().map((week): DatedWeek => ({
    ...week,
    totalWeeks,
    block: blocks[week.blockIndex],
    current: week.weekOfPlan === currentWeek,
  }));
  const byBlock = blocks.map((_, blockIndex) =>
    weeks.filter((week) => week.blockIndex === blockIndex),
  );
  const { ref, layout } = useTimelineLayout(totalWeeks);

  function spanOf(blockIndex: number): string[] {
    const { firstDay, lastDay } = calendar.blockSpan(blockIndex);
    const { weeks: blockWeeks } = blocks[blockIndex];

    return [
      ...(blockWeeks > 1 ? [weeksText(blockWeeks)] : []),
      dayRangeText(firstDay, lastDay),
    ];
  }

  return (
    <div className="grid gap-3" data-parity="plan-timeline" ref={ref}>
      <TimelineBlocks
        blocks={blocks}
        byBlock={byBlock}
        currentBlock={currentBlock}
        layout={layout}
        renderWeek={(week) => <WeekCell week={week} />}
        spanOf={spanOf}
      />
      <CheckInKey calendar={calendar} />
    </div>
  );
}
