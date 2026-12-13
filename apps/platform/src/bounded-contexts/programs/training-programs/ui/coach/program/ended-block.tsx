import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { flushSync } from "react-dom";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { Badge, Button } from "~/shared/design-system/primitives";
import { Tabs, TabsContent } from "~/shared/design-system/tabs";

import {
  BlockCalendar,
  ProgramProgression,
  WEEKDAYS,
  type Block,
  type ClientLevel,
  type LibraryExercise,
  type PlanCalendar,
  type ProgramContent,
  type ProgramLanguage,
  type PublishedSpan,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { dayRangeText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import type { DayContext } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/day-context";
import { DayPanel } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/day-panel";
import { programTextPlacement } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text-placement";
import { WeekRailTabs } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-rail";
import {
  planAtWeek,
  type WeekDay,
  type WeekTiming,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import { BlockHeader, type BlockHeaderProps } from "./block-header";
import { useEditorAnnouncer } from "./editor-announcer";
import type { BlockUnderWay, DatedPlan } from "./plan-standings";
import { useMeasuredHeight } from "./use-measured-height";

const DAYS_PER_WEEK = 7;

/** What the builder holds of the draft that the ended block's week is read from. */
type DraftReading = {
  content: ProgramContent;
  language: ProgramLanguage;
  level: ClientLevel;
  libraryExercises: readonly LibraryExercise[];
};

type PublishedWeeks = { calendar: PlanCalendar; span: PublishedSpan };

type WeekSource = {
  blocks: readonly Block[];
  index: number;
  timing: WeekTiming;
  published: PublishedWeeks | null;
};

type CalendarWeek = {
  weekOfPlan: number;
  days: Omit<WeekDay, "plan">[];
};

type EndedWeekView = {
  weekOfBlock: number;
  week: DayContext["week"];
  days: WeekDay[];
};

/** A block the place refusals name has no published dates to keep; any other ended block keeps the weeks it was published with. */
function publishedWeeksOf(
  dated: DatedPlan,
  blocks: readonly Block[],
  block: Block,
): PublishedWeeks | null {
  const moved = dated.plan
    .placeRefusalsOf(blocks)
    .some(
      (refusal) =>
        (refusal.code === "started-block-out-of-place" ||
          refusal.code === "ended-block-length-changed") &&
        refusal.blockId === block.id,
    );
  const span = moved ? null : dated.plan.publishedSpanOf(block);

  return span && { calendar: dated.calendar, span };
}

function datedWeek(
  { calendar, span }: PublishedWeeks,
  weekOfBlock: number,
): CalendarWeek {
  const { firstWeek } = calendar.blockSpan(span.place - 1);
  const week = calendar.weeks()[firstWeek + weekOfBlock - 2];

  return {
    weekOfPlan: week.weekOfPlan,
    days: Array.from({ length: DAYS_PER_WEEK }, (_, offset) => {
      const date = week.firstDay.addDays(offset);

      return {
        weekday: date.weekday(),
        date,
        checkIn: week.formDay?.compareTo(date) === 0,
      };
    }),
  };
}

function undatedWeek(
  { blocks, index }: WeekSource,
  weekOfBlock: number,
): CalendarWeek {
  const weeksBefore = blocks
    .slice(0, index)
    .reduce((total, block) => total + block.weeks, 0);

  return {
    weekOfPlan: weeksBefore + weekOfBlock,
    days: WEEKDAYS.map((weekday) => ({ weekday })),
  };
}

/** The week of the ended block she trained: its own day plans at that week, on the days she trained them. */
function endedWeek(source: WeekSource, weekOfBlock: number): EndedWeekView {
  const block = source.blocks[source.index];
  const { weekOfPlan, days } = source.published
    ? datedWeek(source.published, weekOfBlock)
    : undatedWeek(source, weekOfBlock);

  return {
    weekOfBlock,
    week: {
      weekOfPlan,
      calibration: ProgramProgression.isCalibrationWeek(block, weekOfBlock),
    },
    days: days.map((day) => ({
      ...day,
      plan: planAtWeek(
        BlockCalendar.planOn(block, day.weekday),
        { block, weekOfBlock },
        source.timing,
      ),
    })),
  };
}

function shownDayOf(
  view: EndedWeekView,
  chosen: Weekday | null,
): WeekDay | undefined {
  const training = view.days.filter((day) => day.plan.kind !== "rest");

  return training.find((day) => day.weekday === chosen) ?? training[0];
}

function weekText(block: Block, weekOfBlock: number): string {
  return `Week ${weekOfBlock} of ${block.weeks}`;
}

function rangeTextOf(days: readonly WeekDay[]): string | null {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;

  return first && last ? dayRangeText(first, last) : null;
}

type WeekLineProps = {
  block: Block;
  view: EndedWeekView;
  headingId: string;
  onStep: (event: MouseEvent<HTMLButtonElement>, weekOfBlock: number) => void;
};

function WeekLine({ block, view, headingId, onStep }: WeekLineProps) {
  const range = rangeTextOf(view.days);
  const { weekOfBlock } = view;
  const { calibration } = view.week;

  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3"
      data-parity="ended-week-line"
    >
      <div className="grid gap-0.5">
        <h3
          className={cn(WIDGET_TITLE_CLASS, "outline-none")}
          id={headingId}
          tabIndex={-1}
        >
          {weekText(block, weekOfBlock)}
        </h3>
        {(range || calibration) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-text-secondary tabular-nums">
            {range && <span data-parity="ended-week-range">{range}</span>}
            {calibration && <Badge tone="muted">Calibration week</Badge>}
          </p>
        )}
      </div>
      {block.weeks > 1 && (
        <div className="flex items-center gap-4">
          <Button
            aria-label="Previous week"
            disabled={weekOfBlock === 1}
            onClick={(event) => onStep(event, weekOfBlock - 1)}
            size="icon-sm"
            variant="ghost"
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </Button>
          <Button
            aria-label="Next week"
            disabled={weekOfBlock === block.weeks}
            onClick={(event) => onStep(event, weekOfBlock + 1)}
            size="icon-sm"
            variant="ghost"
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </Button>
        </div>
      )}
    </div>
  );
}

type EndedWeekProps = { source: WeekSource; reading: DayContext["reading"] };

/** One week of the ended block, read as the program page reads it: the week line, the day rail and the chosen day. It opens on the last week, where she finished. */
function EndedWeek({ source, reading }: EndedWeekProps) {
  const block = source.blocks[source.index];
  const headingId = useId();
  const announce = useEditorAnnouncer();
  const [weekOfBlock, setWeekOfBlock] = useState(block.weeks);
  const [chosen, setChosen] = useState<Weekday | null>(null);
  const shownWeek = Math.min(weekOfBlock, block.weeks);
  const view = endedWeek(source, shownWeek);
  const shownDay = shownDayOf(view, chosen);
  const context: DayContext = {
    reading,
    week: view.week,
    texts: programTextPlacement(reading, block),
  };

  function step(event: MouseEvent<HTMLButtonElement>, next: number) {
    const arrow = event.currentTarget;
    const nextView = endedWeek(source, next);
    flushSync(() => {
      setWeekOfBlock(next);
      setChosen(
        shownDayOf(nextView, shownDay?.weekday ?? null)?.weekday ?? null,
      );
    });
    announce(weekText(block, next));
    if (arrow.isConnected && !arrow.disabled) return;
    document.getElementById(headingId)?.focus({ preventScroll: true });
  }

  return (
    <section
      aria-labelledby={headingId}
      className="@container grid grid-cols-1 gap-6"
      data-parity="ended-week"
    >
      <WeekLine block={block} headingId={headingId} onStep={step} view={view} />
      <Tabs
        className="gap-6"
        onValueChange={(day) => setChosen(day as Weekday)}
        value={shownDay?.weekday ?? ""}
        variant="rail"
      >
        <WeekRailTabs
          days={view.days}
          label={`Days of week ${shownWeek}`}
          restDays="inert"
          wrap="narrow-rows"
        />
        {shownDay ? (
          <TabsContent value={shownDay.weekday}>
            <DayPanel
              context={context}
              day={shownDay}
              key={`${shownWeek}-${shownDay.weekday}`}
            />
          </TabsContent>
        ) : (
          <p className="text-sm text-text-secondary">No sessions this week.</p>
        )}
      </Tabs>
    </section>
  );
}

type EndedBlockProps = {
  blocks: Block[];
  index: number;
  underWay: BlockUnderWay;
  dated: DatedPlan;
  reading: DraftReading;
  header: Pick<BlockHeaderProps, "onChange" | "onRemove">;
};

/** An ended block opened in the builder: the header and its settings as a record, then the weeks she trained, which nothing here can change. */
export function EndedBlock({
  blocks,
  index,
  underWay,
  dated,
  reading,
  header,
}: EndedBlockProps) {
  const measured = useMeasuredHeight();
  const { content, language, level, libraryExercises } = reading;
  const exercisesById = useMemo(
    () => new Map(libraryExercises.map((exercise) => [exercise.id, exercise])),
    [libraryExercises],
  );
  const source: WeekSource = {
    blocks,
    index,
    timing: { level, exercisesById },
    published: publishedWeeksOf(dated, blocks, blocks[index]),
  };

  return (
    <section
      className="grid grid-cols-[minmax(0,1fr)] gap-6"
      data-parity-root="EndedBlock"
      style={
        { "--block-header-height": `${measured.height}px` } as CSSProperties
      }
    >
      <BlockHeader
        blocks={blocks}
        index={index}
        language={language}
        level={level}
        libraryExercises={libraryExercises}
        measureRef={measured.measureRef}
        onChange={header.onChange}
        onRemove={header.onRemove}
        underWay={underWay}
      />
      <EndedWeek
        reading={{ content, language, exercisesById }}
        source={source}
      />
    </section>
  );
}
