import { useId, useState, type CSSProperties, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Exercise } from '../../../context/TrainingContext';
import { isBlockWritten, WEEKDAYS, type Block, type Program, type ProgramVersion, type Weekday } from '../../../domain/program';
import { blockSpan, planWeek, planWeeks, publishedSpanOf, weekRangeOf, type PlanUnderWay } from '../../../domain/programCalendar';
import { sessionAtWeek } from '../../../domain/programProgression';
import { placeRefusals } from '../../../domain/programRules';
import { WIDGET_TITLE_CLASS } from '../../typography';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Tabs, TabsContent } from '../../ui/tabs';
import { cn } from '../../ui/utils';
import { DayPanel } from '../../program-view/DayPanel';
import { programTextPlacement } from '../../program-view/programTextPlacement';
import { dateRangeText, viewOf, type ProgramView } from '../../program-view/programView';
import { WeekRailTabs } from '../../program-view/WeekRail';
import { planOn, type DayPlan, type WeekDay, type WeekView } from '../../program-view/weekView';
import { BlockHeader, type BlockHeaderProps } from './BlockHeader';
import { useEditorAnnouncer } from './editorAnnouncer';
import { useMeasuredHeight } from './useMeasuredHeight';
import type { ClientPronouns } from '../../../utils/journeyLabels';

type HeaderActions = Omit<BlockHeaderProps, 'plan' | 'index' | 'clientName' | 'pronouns' | 'refusals' | 'measureRef'>;

type EndedBlockProps = {
  plan: PlanUnderWay;
  index: number;
  clientName: string;
  pronouns: ClientPronouns;
  program: Program;
  version: ProgramVersion;
  preferredWeekday: Weekday;
  exercises: readonly Exercise[];
  header: HeaderActions;
};

type WeekSource = { plan: PlanUnderWay; index: number; preferredWeekday: Weekday; view: ProgramView; dated: boolean };

type CalendarWeek = { weekOfPlan: number; blockStart: Date | null; days: Omit<WeekDay, 'isToday' | 'plan'>[] };

/** A block held at its published place and length keeps the published calendar; one the place refusals name has no dates to keep. */
function calendarWeek({ plan, index, preferredWeekday, dated }: WeekSource, weekOfBlock: number): CalendarWeek {
  const block = plan.draftBlocks[index];
  const span = dated ? publishedSpanOf(plan, block) : null;
  if (!span || !plan.publishedBlocks || !plan.dayOne) {
    const weekOfPlan = blockSpan(plan.draftBlocks, index).startWeek + weekOfBlock - 1;
    return { weekOfPlan, blockStart: null, days: WEEKDAYS.map(weekday => ({ weekday, date: null, checkIn: false })) };
  }
  const { startWeek } = blockSpan(plan.publishedBlocks, span.place - 1);
  const week = planWeek({ blocks: plan.publishedBlocks, dayOne: plan.dayOne }, startWeek + weekOfBlock - 1, preferredWeekday);
  return { weekOfPlan: week.weekOfPlan, blockStart: span.firstDay, days: week.days };
}

function dayPlanAt(block: Block, weekday: Weekday, { view, weekOfBlock }: { view: ProgramView; weekOfBlock: number }): DayPlan {
  const stored = planOn(block, weekday);
  if (stored.kind !== 'session') return stored;
  return { kind: 'session', session: sessionAtWeek(stored.session, weekOfBlock, { block, level: view.program.level, exercisesById: view.exercisesById }) };
}

/** The week of the ended block the client trained: its own day plans at that week, on the dates she trained them. */
function endedWeek(source: WeekSource, weekOfBlock: number): WeekView {
  const { plan, index, view } = source;
  const block = plan.draftBlocks[index];
  const { weekOfPlan, blockStart, days } = calendarWeek(source, weekOfBlock);
  return {
    weekOfPlan,
    totalWeeks: planWeeks(plan.draftBlocks),
    block,
    blockIndex: index,
    weekOfBlock,
    blockStart,
    calibration: weekOfBlock === 1 && block.calibrationWeek,
    isWritten: isBlockWritten(block),
    days: days.map(day => ({ ...day, isToday: false, plan: dayPlanAt(block, day.weekday, { view, weekOfBlock }) })),
  };
}

function firstTrainingDay(week: WeekView): WeekDay | undefined {
  return week.days.find(day => day.plan.kind !== 'rest');
}

function shownDayOf(week: WeekView, chosen: Weekday | null): WeekDay | undefined {
  return week.days.find(day => day.weekday === chosen && day.plan.kind !== 'rest') ?? firstTrainingDay(week);
}

function weekText(week: WeekView): string {
  return `Week ${week.weekOfBlock} of ${week.block.weeks}`;
}

type WeekLineProps = { week: WeekView; headingId: string; onStep: (event: MouseEvent<HTMLButtonElement>, weekOfBlock: number) => void };

function WeekLine({ week, headingId, onStep }: WeekLineProps) {
  const range = weekRangeOf(week.days);
  const { weekOfBlock } = week;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3" data-parity="ended-week-line">
      <div className="grid gap-0.5">
        <h3 id={headingId} tabIndex={-1} className={cn(WIDGET_TITLE_CLASS, 'outline-none')}>
          {weekText(week)}
        </h3>
        {(range || week.calibration) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-text-secondary tabular-nums">
            {range && <span data-parity="ended-week-range">{dateRangeText(range)}</span>}
            {week.calibration && <Badge tone="muted">Calibration week</Badge>}
          </p>
        )}
      </div>
      {week.block.weeks > 1 && (
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon-sm" aria-label="Previous week" disabled={weekOfBlock === 1} onClick={event => onStep(event, weekOfBlock - 1)}>
            <ChevronLeft aria-hidden="true" className="size-5" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next week" disabled={weekOfBlock === week.block.weeks} onClick={event => onStep(event, weekOfBlock + 1)}>
            <ChevronRight aria-hidden="true" className="size-5" />
          </Button>
        </div>
      )}
    </div>
  );
}

/** One week of the ended block, read as the program page reads it: the week line, the day rail and the chosen day. It opens on the last week, where she finished. */
function EndedWeek({ source }: { source: WeekSource }) {
  const block = source.plan.draftBlocks[source.index];
  const headingId = useId();
  const announce = useEditorAnnouncer();
  const [weekOfBlock, setWeekOfBlock] = useState(block.weeks);
  const [chosen, setChosen] = useState<Weekday | null>(null);
  const shownWeek = Math.min(weekOfBlock, block.weeks);
  const week = endedWeek(source, shownWeek);
  const shownDay = shownDayOf(week, chosen);
  const context = { view: source.view, week, texts: programTextPlacement(source.view, block) };

  function step(event: MouseEvent<HTMLButtonElement>, next: number) {
    const arrow = event.currentTarget;
    const nextWeek = endedWeek(source, next);
    flushSync(() => {
      setWeekOfBlock(next);
      setChosen(shownDayOf(nextWeek, shownDay?.weekday ?? null)?.weekday ?? null);
    });
    announce(weekText(nextWeek));
    if (arrow.isConnected && !arrow.disabled) return;
    document.getElementById(headingId)?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby={headingId} data-parity="ended-week" className="@container grid grid-cols-1 gap-6">
      <WeekLine week={week} headingId={headingId} onStep={step} />
      <Tabs variant="rail" value={shownDay?.weekday ?? ''} onValueChange={day => setChosen(day as Weekday)} className="gap-6">
        <WeekRailTabs label={`Days of week ${shownWeek}`} week={week} restDays="inert" />
        {shownDay ? (
          <TabsContent value={shownDay.weekday}>
            <DayPanel key={`${shownWeek}-${shownDay.weekday}`} day={shownDay} context={context} />
          </TabsContent>
        ) : (
          <p className="text-sm text-text-secondary">No sessions this week.</p>
        )}
      </Tabs>
    </section>
  );
}

/** An ended block opened in the builder: the header and its settings as a record, then the weeks she trained, which nothing here can change. */
export function EndedBlock({ plan, index, clientName, pronouns, program, version, preferredWeekday, exercises, header }: EndedBlockProps) {
  const measured = useMeasuredHeight();
  const block = plan.draftBlocks[index];
  const refusals = placeRefusals(plan).filter(refusal => refusal.blockId === block.id);
  const view = viewOf({ program, version, dayOne: plan.dayOne, today: plan.today, preferredWeekday, exercises, clientName });
  const source: WeekSource = { plan, index, preferredWeekday, view, dated: refusals.length === 0 };

  return (
    <section data-parity-root="EndedBlock" className="grid grid-cols-[minmax(0,1fr)] gap-6" style={{ '--block-header-height': `${measured.height}px` } as CSSProperties}>
      <BlockHeader key={block.id} plan={plan} index={index} clientName={clientName} pronouns={pronouns} refusals={refusals} measureRef={measured.measureRef} {...header} />
      <EndedWeek key={block.id} source={source} />
    </section>
  );
}
