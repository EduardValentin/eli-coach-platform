import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { Link, type To } from 'react-router';
import { cva } from 'class-variance-authority';
import { AlertCircle, GanttChart, Plus } from 'lucide-react';
import { BLOCK_TYPE_LABELS, filledSessionCount, type Block, type ProgramLanguage, type ProgramVersion } from '../../../domain/program';
import { blockSpan, blockStanding, type PlanUnderWay } from '../../../domain/programCalendar';
import { placeRefusals, sequenceProblems } from '../../../domain/programRules';
import { blockTexts, programWideTexts, textProgress, type ProgramTextTarget } from '../../../domain/programTexts';
import { useAppState } from '../../../context/AppContext';
import { showsVersionTexts } from '../../../services/programScope';
import { counted } from '../../../utils/counted';
import { formatJourneyDate } from '../../../utils/journeyLabels';
import { EYEBROW_CLASS } from '../../typography';
import { Button } from '../../ui/button';
import { TabsList, TabsTrigger } from '../../ui/tabs';
import { cn } from '../../ui/utils';
import { EDITOR_MODE_LABELS, isSameSection, type EditorMode, type EditorSection } from './editorSection';
import { BlockNumber } from '../../program-view/BlockNumber';
import { PlanStrip } from '../../program-view/PlanTimeline';
import { currentWeekText, endedText, landingText, landingWeekOf } from './blockParts';

type EditorRailProps = {
  mode: EditorMode;
  version: ProgramVersion;
  publishedBlocks: readonly Block[] | null;
  clientName: string;
  language: ProgramLanguage;
  dayOne: Date | null;
  today: Date;
  selected: EditorSection;
  locationOf: (mode: EditorMode, section: EditorSection) => To;
  onSelect: (section: EditorSection) => void;
  onSwitchMode: () => void;
  onAddBlock: () => void;
};

type Detail = { text: string; tone: 'muted' | 'warning' | 'default' };

const railEntryVariants = cva('w-full rounded-card border text-left text-sm transition-colors', {
  variants: {
    state: {
      idle: 'border-control-border-soft bg-surface-base hover:bg-surface-quiet',
      current: 'border-text-primary bg-surface-quiet shadow-card',
    },
  },
});
const MODES: readonly EditorMode[] = ['structure', 'texts'];
const STRUCTURE_ONLY: readonly EditorMode[] = ['structure'];
const OVERVIEW: EditorSection = { kind: 'plan' };

function weekSpan(startWeek: number, endWeek: number): string {
  return startWeek === endWeek ? `week ${startWeek}` : `weeks ${startWeek}–${endWeek}`;
}

function dateDetails(plan: PlanUnderWay, index: number, clientName: string): Detail[] {
  const blocks = plan.draftBlocks;
  const standing = blockStanding(plan, index);
  if (standing.status === 'ended') return [{ text: endedText(standing), tone: 'muted' }];
  if (standing.status === 'current') return [{ text: currentWeekText(blocks[index], standing), tone: 'default' }];
  const landingWeek = landingWeekOf(standing);
  if (standing.status === 'upcoming' && landingWeek !== null) {
    return [
      { text: `from ${formatJourneyDate(standing.firstDay)}`, tone: 'default' },
      { text: landingText(clientName, landingWeek), tone: 'warning' },
    ];
  }
  if (standing.status === 'upcoming') return [{ text: `starts ${formatJourneyDate(standing.firstDay)}`, tone: 'muted' }];
  const { startWeek, endWeek } = blockSpan(blocks, index);
  return [{ text: weekSpan(startWeek, endWeek), tone: 'muted' }];
}

function structureDetails(plan: PlanUnderWay, index: number, clientName: string): Detail[] {
  const block = plan.draftBlocks[index];
  const empty = block.sessions.length - filledSessionCount(block);
  const dates = dateDetails(plan, index, clientName);
  const tone = blockStanding(plan, index).status === 'ended' ? 'muted' : 'warning';
  return empty > 0 ? [...dates, { text: `${counted(empty, 'session')} empty`, tone }] : dates;
}

function blocksWithProblems(plan: PlanUnderWay): Set<string> {
  const problems = [...sequenceProblems(plan.draftBlocks), ...placeRefusals(plan)];
  return new Set(problems.flatMap(problem => (problem.blockId ? [problem.blockId] : [])));
}

function textsDetail(version: ProgramVersion, targets: readonly ProgramTextTarget[], language: ProgramLanguage): Detail {
  const { toWrite, pending } = textProgress(version, targets, language);
  if (toWrite + pending === 0) return { text: 'All texts ready', tone: 'muted' };
  const parts = [toWrite > 0 ? `${toWrite} to write` : '', pending > 0 ? `${pending} need Romanian` : ''];
  return { text: parts.filter(Boolean).join(' · '), tone: 'warning' };
}

function DetailLine({ detail }: { detail: Detail }) {
  return (
    <span
      className={cn('text-xs', {
        'text-text-secondary': detail.tone === 'muted',
        'text-warning': detail.tone === 'warning',
        'text-text-label': detail.tone === 'default',
      })}
    >
      {` ${detail.text}`}
    </span>
  );
}

function ProblemMark() {
  return (
    <span className="text-destructive" data-parity="problem-mark">
      <AlertCircle aria-hidden="true" size={16} />
      <span className="sr-only"> has a problem</span>
    </span>
  );
}

function RailGroup({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <div className="grid gap-2">
      <p id={titleId} className={cn(EYEBROW_CLASS, 'px-3')}>
        {title}
      </p>
      <ul aria-labelledby={titleId} className="grid gap-3">
        {children}
      </ul>
    </div>
  );
}

type BlockEntryProps = {
  block: Block;
  index: number;
  details: readonly Detail[];
  problem: boolean;
  current: boolean;
  onClick: () => void;
};

function BlockEntry({ block, index, details, problem, current, onClick }: BlockEntryProps) {
  return (
    <li>
      <button
        type="button"
        aria-current={current ? 'true' : undefined}
        onClick={onClick}
        data-parity={`rail-block-${index + 1}`}
        className={cn(railEntryVariants({ state: current ? 'current' : 'idle' }), 'grid gap-0.5 px-3 py-2')}
      >
        <span className={cn('flex items-center gap-2 text-text-primary', { 'font-medium': current })}>
          <BlockNumber block={block} index={index} size="xs" parity={`rail-block-${index + 1}-number`} />
          <span className="sr-only" data-parity={`rail-block-${index + 1}-spoken-number`}>{`${index + 1} `}</span>
          {BLOCK_TYPE_LABELS[block.type]}
          {problem && <ProblemMark />}
        </span>
        {details.map(detail => (
          <DetailLine key={detail.text} detail={detail} />
        ))}
      </button>
    </li>
  );
}

function activateOnSpace(event: KeyboardEvent<HTMLAnchorElement>) {
  if (event.key !== ' ') return;
  event.preventDefault();
  event.currentTarget.click();
}

function ModeSwitch({ selected, locationOf, onSwitchMode }: Pick<EditorRailProps, 'selected' | 'locationOf' | 'onSwitchMode'>) {
  const modes = showsVersionTexts(useAppState().appState.programScope) ? MODES : STRUCTURE_ONLY;
  if (modes.length < 2) return null;
  return (
    <TabsList aria-label="Editing mode" className="w-full">
      {modes.map(option => (
        <TabsTrigger key={option} value={option} asChild>
          <Link to={locationOf(option, selected)} onClick={onSwitchMode} onKeyDown={activateOnSpace}>
            {EDITOR_MODE_LABELS[option]}
          </Link>
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

export function EditorRail(props: EditorRailProps) {
  const { mode, version, publishedBlocks, clientName, language, dayOne, today, selected, onSelect, onAddBlock } = props;
  const { blocks } = version.content.plan;
  const plan: PlanUnderWay = { draftBlocks: blocks, publishedBlocks, dayOne, today };
  const overviewCurrent = isSameSection(OVERVIEW, selected);
  const writing = mode === 'texts';
  const flagged = writing ? new Set<string>() : blocksWithProblems(plan);

  return (
    <div className="grid content-start gap-6 p-3" data-parity-root="EditorRail">
      <ModeSwitch {...props} />
      <nav aria-label="Program sections" className="grid content-start gap-6">
        <button
          type="button"
          aria-current={overviewCurrent ? 'true' : undefined}
          onClick={() => onSelect(OVERVIEW)}
          data-parity="rail-overview"
          className={cn(railEntryVariants({ state: overviewCurrent ? 'current' : 'idle' }), 'grid gap-2.5 p-3')}
        >
          <span className={cn('flex items-center gap-2 text-text-primary', { 'font-semibold': overviewCurrent, 'font-medium': !overviewCurrent })}>
            <GanttChart aria-hidden="true" size={18} />
            Overview
          </span>
          <PlanStrip blocks={blocks} publishedBlocks={publishedBlocks} dayOne={dayOne} today={today} />
          {writing && <DetailLine detail={textsDetail(version, programWideTexts(version), language)} />}
        </button>
        <RailGroup title="Blocks">
          {blocks.map((block, index) => {
            const section: EditorSection = { kind: 'block', blockId: block.id };
            return (
              <BlockEntry
                key={block.id}
                block={block}
                index={index}
                details={writing ? [textsDetail(version, blockTexts(block), language)] : structureDetails(plan, index, clientName)}
                problem={flagged.has(block.id)}
                current={isSameSection(section, selected)}
                onClick={() => onSelect(section)}
              />
            );
          })}
          {!writing && (
            <li>
              <Button variant="ghost" className="w-full justify-start has-[>svg]:px-4" onClick={onAddBlock}>
                <Plus aria-hidden="true" />
                Add block
              </Button>
            </li>
          )}
        </RailGroup>
      </nav>
    </div>
  );
}
