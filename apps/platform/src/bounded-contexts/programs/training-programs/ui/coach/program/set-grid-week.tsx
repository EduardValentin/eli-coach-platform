import { ChevronDown, Info, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { CAPTION_CLASS, cn } from "~/shared/design-system/lib";
import { Badge, Button } from "~/shared/design-system/primitives";

import {
  ProgramProgression,
  type CalendarDay,
  type ResolvedWeek,
  type SetRun,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { dayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import {
  counted,
  formatRange,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import { RirValue } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/rir-value";
import {
  TARGET_TERMS,
  WeightValue,
  workingValue,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/targets";
import {
  TargetColumns,
  type TargetColumn,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/targets-summary";
import { DisclosureTrigger } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-disclosure";

import { ChangedMark } from "./changed-mark";
import { IconActionButton } from "./icon-action-button";
import {
  NO_WEIGHT,
  planWeekOf,
  showsCalibration,
  warmUpCountOf,
  weekDate,
  weekName,
  weekNoteText,
  weekToggleName,
  weekValue,
  type WeeklySets,
} from "./weekly-sets";

/**
 * A closed week's columns, with the gap the columns list keeps between them. Below the set-line width the short columns take what their content needs
 * and Working takes the rest; from it they are shares of the row, each wide enough to keep its values on one line. Either way the row is equally wide in every week, so reading down a column follows it
 * through the block, and a column the block lacks leaves its track at the end.
 */
const SUMMARY_COLUMNS_WITH_WARM_UP =
  "gap-x-6 grid-cols-[max-content_minmax(min-content,1fr)_max-content_max-content] @set-line:grid-cols-[minmax(min-content,2fr)_minmax(min-content,4fr)_minmax(min-content,1.5fr)_minmax(min-content,3fr)]";
const SUMMARY_COLUMNS_WITHOUT_WARM_UP =
  "gap-x-6 grid-cols-[minmax(min-content,1fr)_max-content_max-content_max-content] @set-line:grid-cols-[minmax(min-content,4fr)_minmax(min-content,1.5fr)_minmax(min-content,3fr)_minmax(min-content,2fr)]";

/** Reset and the chevron take the two tracks at the end of a week row; the chevron's sits on the axis of the sets' Remove buttons. */
const WEEK_ROW_TRACKS = cn(
  "[--week-gap:1rem] [--week-reset-track:2rem] [--week-chevron-track:3rem]",
  "[--week-actions:calc(var(--week-reset-track)_+_var(--week-chevron-track)_+_2_*_var(--week-gap))]",
  "grid-cols-[minmax(0,1fr)_var(--week-reset-track)_var(--week-chevron-track)] gap-x-(--week-gap)",
);

const QUIET_VALUE_CLASS = "font-normal text-text-secondary";

function WeekLabel({
  planWeek,
  date,
}: {
  planWeek: number;
  date: CalendarDay | null;
}) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-1 @set-line:grid @set-line:gap-0">
      <span className="text-sm text-text-primary">{weekName(planWeek)}</span>
      {date && (
        <span className={cn(CAPTION_CLASS, "tabular-nums")}>
          <span className="@set-line:hidden">· </span>
          {dayMonthText(date)}
        </span>
      )}
    </span>
  );
}

function weightColumn(
  weeklySets: WeeklySets,
  week: ResolvedWeek,
  runs: readonly SetRun[],
): ReactNode[] {
  if (showsCalibration(weeklySets, week.week)) {
    return [<Badge tone="muted">Calibration</Badge>];
  }

  return runs.map(({ set }) =>
    set.weightKg.value === undefined ? (
      <span className={QUIET_VALUE_CLASS}>{NO_WEIGHT}</span>
    ) : (
      <WeightValue weightKg={set.weightKg.value} />
    ),
  );
}

function warmUpColumn(warmUps: number): TargetColumn {
  return {
    term: TARGET_TERMS.warmUp,
    lines: [
      warmUps > 0 ? (
        counted(warmUps, "set")
      ) : (
        <span className={QUIET_VALUE_CLASS}>None</span>
      ),
    ],
  };
}

/** A closed week's columns: every week carries the same ones so they line up down the list, with one line per run of equal working sets. */
function weekColumns(
  weeklySets: WeeklySets,
  week: ResolvedWeek,
): TargetColumn[] {
  const runs = ProgramProgression.workingSetRuns(week);

  return [
    ...(weeklySets.showsWarmUps ? [warmUpColumn(warmUpCountOf(week))] : []),
    {
      term: TARGET_TERMS.working,
      lines: runs.map(({ count, set }) =>
        workingValue(
          count,
          `${formatRange(set.reps.value)}${weeklySets.repsSuffix}`,
        ),
      ),
    },
    {
      term: TARGET_TERMS.rir,
      lines: runs.map(({ rir }) => <RirValue rir={rir} />),
    },
    ...(weeklySets.showsWeight
      ? [
          {
            term: TARGET_TERMS.weight,
            lines: weightColumn(weeklySets, week, runs),
          },
        ]
      : []),
  ];
}

/** Every week's values laid unseen over a closed week's first line, so each column takes the block's widest value and lines up from week to week. */
function ColumnSizer({ weeklySets }: { weeklySets: WeeklySets }) {
  const columnsByWeek = weeklySets.weeks.map((week) =>
    weekColumns(weeklySets, week),
  );

  return (
    <span
      aria-hidden="true"
      className="invisible col-span-full row-start-1 grid h-0 grid-cols-subgrid text-sm leading-6 font-semibold tabular-nums @set-line:whitespace-nowrap"
    >
      {columnsByWeek[0]?.map(({ term }, index) => (
        <span className="grid h-0" key={term}>
          {columnsByWeek.flatMap((columns, weekIndex) =>
            (columns[index]?.lines ?? []).map((line, lineIndex) => (
              <span
                className="flex items-center gap-1"
                key={`${weekIndex}-${lineIndex}`}
              >
                {line}
              </span>
            )),
          )}
        </span>
      ))}
    </span>
  );
}

function WeekNote({ week }: { week: ResolvedWeek }) {
  const text = weekNoteText(week);
  if (!text) return null;

  return (
    <span className={cn(CAPTION_CLASS, "col-span-full flex items-start gap-1")}>
      <Info aria-hidden="true" className="mt-0.5 shrink-0" size={12} />
      {text}
    </span>
  );
}

type WeekHeaderProps = {
  weeklySets: WeeklySets;
  week: ResolvedWeek;
  onReset: () => void;
};

/**
 * The toggle lies under the whole row, drawn over without taking pointer events since a button cannot hold the items' description list,
 * so its hover band and its focus ring cover the row. Reset sits above it in a cell reaching across the gaps beside it,
 * which keeps the toggle's pointer area 8px clear of Reset's. Below the set-line width the label, Reset and the chevron share the first line
 * and the columns take the full width under them.
 */
export function WeekHeader({ weeklySets, week, onReset }: WeekHeaderProps) {
  const planWeek = planWeekOf(weeklySets, week.week);

  return (
    <div className={cn("group/week grid", WEEK_ROW_TRACKS)}>
      <div className="relative col-span-full row-start-1 grid min-h-12 grid-cols-[minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 px-2 py-1.5 @set-line:grid-cols-[var(--set-lead-track)_minmax(0,1fr)] @set-line:pr-[calc(var(--week-actions)_+_0.5rem)]">
        <DisclosureTrigger value={weekValue(week.week)}>
          <Button
            className="absolute inset-0 size-full rounded-field"
            data-week-toggle={week.week}
            size="inline"
            variant="disclosure"
          >
            <span className="sr-only">{weekToggleName(weeklySets, week)}</span>
          </Button>
        </DisclosureTrigger>
        <span
          aria-hidden="true"
          className="pointer-events-none relative flex min-h-9 items-center gap-1.5 @max-set-line:pr-[calc(var(--week-actions)_-_0.5rem)] @set-line:items-start"
        >
          <WeekLabel
            date={weekDate(weeklySets, week.week)}
            planWeek={planWeek}
          />
          {week.changed && (
            <ChangedMark className="@set-line:mt-1.5" placement="inline" />
          )}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none relative grid gap-y-1 @set-line:col-start-2 @set-line:row-start-1 [&>dl]:row-start-1 @set-line:[&_dd]:whitespace-nowrap",
            {
              [SUMMARY_COLUMNS_WITH_WARM_UP]: weeklySets.showsWarmUps,
              [SUMMARY_COLUMNS_WITHOUT_WARM_UP]: !weeklySets.showsWarmUps,
            },
          )}
        >
          <TargetColumns columns={weekColumns(weeklySets, week)} size="sm" />
          <ColumnSizer weeklySets={weeklySets} />
          <WeekNote week={week} />
        </span>
      </div>
      {week.changed && (
        <span className="relative col-start-2 row-start-1 mx-[calc(-1_*_var(--week-gap))] flex h-14 items-start justify-center self-start pt-2 @set-line:h-auto @set-line:items-center @set-line:self-stretch @set-line:pt-0">
          <IconActionButton
            hint="Reset week"
            icon={RotateCcw}
            label={`Reset week ${planWeek}`}
            onClick={onReset}
          />
        </span>
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none relative col-start-3 row-start-1 flex h-12 items-center justify-center self-start @set-line:h-auto @set-line:self-stretch"
      >
        <ChevronDown className="size-4 text-text-secondary transition-transform group-has-[[data-week-toggle]:hover]/week:text-text-primary group-has-[[data-week-toggle][data-state=open]]/week:rotate-180 group-has-[[data-week-toggle][data-state=open]]/week:text-text-primary motion-reduce:transition-none" />
      </span>
    </div>
  );
}
