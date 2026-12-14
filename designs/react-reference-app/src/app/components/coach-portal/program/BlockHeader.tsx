import { useCallback, useEffect, useId, useRef, useState, type Ref } from 'react';
import { ChevronDown, Copy, Lock, RotateCcw, Trash2 } from 'lucide-react';
import type { ClientJourney } from '../../../domain/journey';
import { BLOCK_TYPE_LABELS, type Block, type BlockType, type Program, type ProgramLanguage, type Session, type SplitShape, type TrainingDays } from '../../../domain/program';
import { blockStanding, hasStarted, type BlockStanding, type PlanUnderWay } from '../../../domain/programCalendar';
import { blockingMessage, type BlockingCode, type RuleFinding } from '../../../domain/programRules';
import type { DeloadSource } from '../../../domain/programDefaults';
import { blockWithSessionsFrom } from '../../../domain/programEditing';
import { blockWithSplit, describeLoss, relayoutBlock } from '../../../domain/weekEditing';
import { formatJourneyDate } from '../../../utils/journeyLabels';
import { RowActionsMenu } from '../../RowActionsMenu';
import { WIDGET_TITLE_CLASS } from '../../typography';
import { Button } from '../../ui/button';
import { InlineProblem } from '../../ui/inline-problem';
import { useIsDesktop } from '../../ui/use-desktop';
import { cn } from '../../ui/utils';
import { blockProgress, BlockTypeSelect, ENDED_BLOCK_REASON, endedReason, landingText, landingWeekOf, longSpanText, STARTED_BLOCK_REASON, useBlockTypeChange, useBlockTypeChoice } from './blockParts';
import { BlockNumber } from '../../program-view/BlockNumber';
import { BlockSettings, PlainBlockSettings } from './BlockSettings';
import { CopyBlockDialog } from './CopyBlockDialog';
import { removeBlockRequest, useDestructiveConfirm } from './DestructiveConfirm';
import { usePlaceHeading } from './placeHeading';
import { useWeeksField } from './weeksField';
import type { ClientPronouns } from '../../../utils/journeyLabels';

/** `refusals` are the keep-her-place refusals that name this block. */
export type BlockHeaderProps = {
  plan: PlanUnderWay;
  index: number;
  clientName: string;
  pronouns: ClientPronouns;
  refusals: readonly RuleFinding<BlockingCode>[];
  language: ProgramLanguage;
  otherPrograms: Program[];
  journeys: Record<string, ClientJourney>;
  deload: DeloadSource;
  onChange: (block: Block) => void;
  onRemove: () => void;
  measureRef: (header: HTMLElement | null) => void;
};

const REBUILD = 'Rebuild sessions';
const COLLAPSE_AFTER_PX = 80;

function useScrolledPast(threshold: number) {
  const ref = useRef<HTMLElement | null>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    function onScroll(event: Event) {
      const container = event.target;
      if (!(container instanceof Element) || !ref.current || !container.contains(ref.current)) return;
      setPast(container.scrollTop > threshold);
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, [threshold]);
  return { ref, past };
}

function useCollapsingSettings() {
  const scroll = useScrolledPast(COLLAPSE_AFTER_PX);
  const isDesktop = useIsDesktop();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const refocusToggle = useRef(false);
  const collapsible = isDesktop && scroll.past;

  useEffect(() => {
    if (!scroll.past) setSettingsOpen(false);
  }, [scroll.past]);

  useEffect(() => {
    if (!refocusToggle.current) return;
    refocusToggle.current = false;
    toggleButton.current?.focus();
  }, [settingsOpen]);

  function toggle() {
    refocusToggle.current = true;
    setSettingsOpen(open => !open);
  }

  return { headerRef: scroll.ref, collapsible, collapsed: collapsible && !settingsOpen, toggleButton, toggle };
}

function statusLine(block: Block, status: BlockStanding, clientName: string): string | null {
  const progress = blockProgress(block, status);
  if (progress) return progress.charAt(0).toUpperCase() + progress.slice(1);
  if (status.status !== 'upcoming') return null;
  const landingWeek = landingWeekOf(status);
  return landingWeek === null ? `Starts ${formatJourneyDate(status.firstDay)}` : `${longSpanText(status)} · ${landingText(clientName, landingWeek)}`;
}

type SettingsToggleProps = { expanded: boolean; buttonRef: Ref<HTMLButtonElement>; onToggle: () => void };

function SettingsToggle({ expanded, buttonRef, onToggle }: SettingsToggleProps) {
  return (
    <Button ref={buttonRef} variant="ghost" size="icon-sm" aria-label="Block settings" aria-expanded={expanded} onClick={onToggle}>
      <ChevronDown aria-hidden="true" className={cn('transition-transform motion-reduce:transition-none', { 'rotate-180': expanded })} />
    </Button>
  );
}

type BarProps = { block: Block; index: number; status: BlockStanding; clientName: string };

function CollapsedBlockBar({ block, index, status, clientName, toggle }: BarProps & { toggle: SettingsToggleProps }) {
  const line = statusLine(block, status, clientName);
  return (
    <div className="flex items-center gap-3 py-2 pr-2 pl-4" data-parity="block-collapsed-bar">
      <BlockNumber block={block} index={index} size="md" />
      <p className={cn(WIDGET_TITLE_CLASS, 'truncate')}>{`${BLOCK_TYPE_LABELS[block.type]} · ${block.weeks} wk`}</p>
      {line && <p className="truncate text-sm text-text-secondary">{line}</p>}
      <div className="ml-auto">
        <SettingsToggle {...toggle} />
      </div>
    </div>
  );
}

type BlockActions = { onCopy: () => void; onReset: () => void; onRemove: () => void };

type TypeControl = { problemId: string | undefined; onChange: (type: BlockType) => void };

function BlockTitleBar({ block, index, status, clientName, toggle, actions, type }: BarProps & { toggle: SettingsToggleProps | null; actions: BlockActions; type: TypeControl }) {
  const line = statusLine(block, status, clientName);
  const ended = status.status === 'ended';
  const endedReasonOf = ended ? ENDED_BLOCK_REASON : undefined;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border-subtle py-2.5 pr-2 pl-4" data-parity="block-title-bar">
      <BlockNumber block={block} index={index} size="md" />
      {ended ? (
        <p className="px-2 text-lg font-semibold text-text-primary">{BLOCK_TYPE_LABELS[block.type]}</p>
      ) : (
        <BlockTypeSelect value={block.type} label="Block type" appearance="title" problemId={type.problemId} onChange={type.onChange} />
      )}
      <div className="ml-auto flex items-center gap-1 sm:order-last">
        {toggle && <SettingsToggle {...toggle} />}
        <RowActionsMenu
          label="Block actions"
          size="xs"
          parityRoot="BlockActionsMenu"
          actions={[
            { name: 'copy', label: 'Copy from another client…', icon: Copy, disabledReason: endedReasonOf, onSelect: actions.onCopy },
            { name: 'reset', label: 'Reset to split', icon: RotateCcw, disabledReason: endedReasonOf, onSelect: actions.onReset },
            {
              name: 'remove',
              label: 'Remove block',
              icon: Trash2,
              tone: 'destructive',
              disabledReason: hasStarted(status) ? STARTED_BLOCK_REASON : undefined,
              onSelect: actions.onRemove,
            },
          ]}
        />
      </div>
      {line && (
        <p data-parity="block-status" className="min-w-0 basis-full pl-11 text-sm text-pretty text-text-secondary sm:flex-1 sm:basis-0 sm:pl-0">
          {line}
        </p>
      )}
    </div>
  );
}

type StripProps = { ids: { reason: string; problems: string }; status: BlockStanding; clientName: string; typeProblem: string | null; refusals: readonly string[] };

/** Under the title: why an ended block is a record, then any refusal of the block, each the reason in its own tone. */
function HeaderStrips({ ids, status, clientName, typeProblem, refusals }: StripProps) {
  return (
    <>
      {status.status === 'ended' && (
        <p id={ids.reason} data-parity="block-ended-reason" className="flex items-start gap-2 border-b border-border-subtle bg-surface-quiet px-4 py-2.5 text-sm text-text-secondary">
          <Lock aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
          {endedReason(clientName, status)}
        </p>
      )}
      {(typeProblem || refusals.length > 0) && (
        <div id={ids.problems} data-parity="block-refusals" className="grid gap-1 border-b border-border-subtle px-4 py-2.5">
          {typeProblem && <InlineProblem role="alert">{typeProblem}</InlineProblem>}
          {refusals.map(refusal => (
            <InlineProblem key={refusal}>{refusal}</InlineProblem>
          ))}
        </div>
      )}
    </>
  );
}

export function BlockHeader({ plan, index, clientName, pronouns, refusals, language, otherPrograms, journeys, deload, onChange, onRemove, measureRef }: BlockHeaderProps) {
  const blocks = plan.draftBlocks;
  const block = blocks[index];
  const status = blockStanding(plan, index);
  const ended = status.status === 'ended';
  const [copying, setCopying] = useState(false);
  const confirm = useDestructiveConfirm();
  const changeType = useBlockTypeChange(deload);
  const placeHeading = usePlaceHeading();
  const stripId = useId();
  const refusalsId = useId();
  const lengthRefused = refusals.some(refusal => refusal.code === 'block-shorter-than-weeks-run');
  const weeks = useWeeksField({ blocks, index, status, pronouns, refusedBy: lengthRefused ? refusalsId : undefined, onCommit: value => onChange({ ...block, weeks: value }) });
  const typeChoice = useBlockTypeChoice(plan, index, type => onChange(changeType(blocks, index, type)));
  const refusalMessages = refusals.map(blockingMessage);
  const hasProblems = typeChoice.problem !== null || refusalMessages.length > 0;
  const settings = useCollapsingSettings();

  function rebuild(title: string, next: Block, lines: string[], returnFocus?: HTMLElement | null) {
    confirm.request({ title, confirmLabel: REBUILD, lines, apply: () => onChange(next), returnFocus });
  }

  function copySessions(sessions: Session[]) {
    setCopying(false);
    const next = blockWithSessionsFrom(block, sessions);
    confirm.request({ title: "Replace this block's sessions?", confirmLabel: 'Replace sessions', lines: describeLoss(block, { kind: 'reset' }), apply: () => onChange(next) });
  }

  const changeShape = (shape: SplitShape, trigger: HTMLElement | null) =>
    rebuild('Change the split?', blockWithSplit(block, shape, language), describeLoss(block, { kind: 'split' }), trigger);
  const changeTrainingDays = (days: TrainingDays, trigger: HTMLElement | null) =>
    rebuild('Change training days?', relayoutBlock(block, days), describeLoss(block, { kind: 'training-days', days }), trigger);
  const actions: BlockActions = {
    onCopy: () => setCopying(true),
    onReset: () => rebuild('Reset to the split?', blockWithSplit(block, block.split.shape, language), describeLoss(block, { kind: 'reset' })),
    onRemove: () => confirm.request({ ...removeBlockRequest(block, index, onRemove), focusAfterApply: () => placeHeading.current }),
  };
  const { headerRef: scrollRef } = settings;
  const headerRef = useCallback(
    (element: HTMLElement | null) => {
      scrollRef.current = element;
      measureRef(element);
    },
    [scrollRef, measureRef],
  );
  const toggleControl = { buttonRef: settings.toggleButton, onToggle: settings.toggle };

  return (
    <header
      ref={headerRef}
      data-parity="block-header"
      className={cn('z-10 rounded-card border border-border bg-card shadow-card lg:sticky lg:-top-6', { 'lg:rounded-t-none lg:border-t-0': settings.collapsed })}
    >
      <h2 className="sr-only" aria-describedby={ended ? stripId : undefined}>
        {BLOCK_TYPE_LABELS[block.type]}
      </h2>
      {settings.collapsed ? (
        <CollapsedBlockBar block={block} index={index} status={status} clientName={clientName} toggle={{ ...toggleControl, expanded: false }} />
      ) : (
        <>
          <BlockTitleBar
            block={block}
            index={index}
            status={status}
            clientName={clientName}
            toggle={settings.collapsible ? { ...toggleControl, expanded: true } : null}
            actions={actions}
            type={{ problemId: hasProblems && !lengthRefused ? refusalsId : undefined, onChange: typeChoice.choose }}
          />
          <HeaderStrips ids={{ reason: stripId, problems: refusalsId }} status={status} clientName={clientName} typeProblem={typeChoice.problem?.text ?? null} refusals={refusalMessages} />
          {ended ? (
            <PlainBlockSettings block={block} />
          ) : (
            <BlockSettings block={block} weeks={weeks} onChange={onChange} onChangeShape={changeShape} onChangeTrainingDays={changeTrainingDays} />
          )}
        </>
      )}
      <CopyBlockDialog open={copying} onOpenChange={setCopying} programs={otherPrograms} journeys={journeys} onCopy={copySessions} />
      {confirm.dialog}
    </header>
  );
}
