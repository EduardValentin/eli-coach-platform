import { useId, useState } from 'react';
import { BLOCK_TYPE_LABELS, BLOCK_TYPES, type Block, type BlockType } from '../../../domain/program';
import type { BlockStanding, PlanUnderWay } from '../../../domain/programCalendar';
import type { DeloadSource } from '../../../domain/programDefaults';
import { blockWithType, restoredRowCount } from '../../../domain/programEditing';
import { refusesDeload, weeksFloor } from '../../../domain/programRules';
import { counted } from '../../../utils/counted';
import { formatJourneyDate } from '../../../utils/journeyLabels';
import { dateRangeText } from '../../program-view/programView';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { cn } from '../../ui/utils';
import { useEditorAnnouncer } from './editorAnnouncer';
import { restoredExercisesText } from './restoredWeeks';

export const STARTED_BLOCK_REASON = 'A block that has started stays in the plan.';
export const ENDED_BLOCK_REASON = 'A block that has ended can’t be changed.';

type Upcoming = Extract<BlockStanding, { status: 'upcoming' }>;

export function endedText(standing: Extract<BlockStanding, { status: 'ended' }>): string {
  return `ended ${formatJourneyDate(standing.lastDay)}`;
}

/** A block held shorter than the weeks she has run reads "week 4", since "week 4 of 2" reads as a bug; its refusal sits beside it. */
export function currentWeekText(block: Block, standing: Extract<BlockStanding, { status: 'current' }>): string {
  if (standing.weeksRun > block.weeks) return `week ${standing.weeksRun}`;
  return block.weeks === 1 ? 'this week' : `week ${standing.weeksRun} of ${block.weeks}`;
}

/** A block added after the plan ran out starts in the past; she would join it part way through. */
export function landingWeekOf(standing: BlockStanding): number | null {
  return standing.status === 'upcoming' && standing.landingWeek !== null && standing.landingWeek > 1 ? standing.landingWeek : null;
}

export function landingText(clientName: string, landingWeek: number): string {
  return `${clientName} would start in week ${landingWeek}`;
}

export function shortSpanText(standing: Upcoming): string {
  return dateRangeText({ start: standing.firstDay, end: standing.lastDay });
}

export function longSpanText(standing: Upcoming): string {
  return `${formatJourneyDate(standing.firstDay)}–${formatJourneyDate(standing.lastDay)}`;
}

export function endedReason(clientName: string, standing: Extract<BlockStanding, { status: 'ended' }>): string {
  return `This block ended ${formatJourneyDate(standing.lastDay)}. ${clientName} has trained it, so it can’t be changed.`;
}

/** The type control of a block: turning the block she is in into a Deload is refused once more than one week of it has run. */
export function useBlockTypeChoice(plan: PlanUnderWay, index: number, onChange: (type: BlockType) => void) {
  const [problem, setProblem] = useState<string | null>(null);
  const problemId = useId();
  function choose(type: BlockType) {
    setProblem(null);
    const block = plan.draftBlocks[index];
    if (type === 'deload' && refusesDeload(plan, block)) {
      setProblem(`This block has already run ${counted(weeksFloor(plan, block) ?? 0, 'week')}. A Deload lasts one week.`);
      return;
    }
    onChange(type);
  }
  return { problem: problem ? { id: problemId, text: problem } : null, choose };
}

export function blockProgress(block: Block, standing: BlockStanding): string | null {
  if (standing.status === 'ended') return endedText(standing);
  if (standing.status === 'current') return currentWeekText(block, standing);
  return null;
}

export function filledSessionsText(filled: number, total: number): string {
  return `${filled} of ${total} sessions`;
}

/** The block at `index` with a new type, announcing how many exercises it gave weeks back to the sets they start from. */
export function useBlockTypeChange(deload: DeloadSource) {
  const announce = useEditorAnnouncer();
  return (blocks: readonly Block[], index: number, type: BlockType): Block => {
    const block = blocks[index];
    const next = blockWithType(block, type, { ...deload, previous: blocks[index - 1] });
    const restored = restoredExercisesText(restoredRowCount(block, next));
    if (restored) announce(restored);
    return next;
  };
}

type BlockTypeSelectProps = { value: BlockType; label: string; appearance: 'title' | 'field'; problemId?: string; onChange: (type: BlockType) => void };

export function BlockTypeSelect({ value, label, appearance, problemId, onChange }: BlockTypeSelectProps) {
  return (
    <Select value={value} onValueChange={next => onChange(next as BlockType)}>
      <SelectTrigger
        aria-label={label}
        aria-describedby={problemId}
        aria-invalid={problemId ? true : undefined}
        className={cn({
          'w-auto min-w-0 bg-transparent px-2 text-left text-lg font-semibold whitespace-normal text-text-primary shadow-none hover:bg-surface-quiet md:text-lg *:data-[slot=select-value]:line-clamp-2': appearance === 'title',
          'w-full min-w-0 @3xl:w-auto @3xl:min-w-40': appearance === 'field',
        })}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {BLOCK_TYPES.map(type => (
          <SelectItem key={type} value={type}>
            {BLOCK_TYPE_LABELS[type]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
