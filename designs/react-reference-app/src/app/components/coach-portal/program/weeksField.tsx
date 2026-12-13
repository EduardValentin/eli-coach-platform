import { useId, useState } from 'react';
import type { Block } from '../../../domain/program';
import type { BlockStanding } from '../../../domain/programCalendar';
import { counted } from '../../../utils/counted';
import { describedBy } from '../../../utils/describedBy';
import { CAPTION_CLASS } from '../../typography';
import { InlineProblem } from '../../ui/inline-problem';
import { Input } from '../../ui/input';
import { cn } from '../../ui/utils';
import type { ClientPronouns } from '../../../utils/journeyLabels';

/** `refusedBy` names the element stating why the block's current length is refused, while one does. */
type WeeksFieldInput = {
  blocks: readonly Block[];
  index: number;
  status: BlockStanding;
  pronouns: ClientPronouns;
  refusedBy?: string;
  onCommit: (weeks: number) => void;
};

export type WeeksFieldState = ReturnType<typeof useWeeksField>;

const DELOAD_WEEKS_HINT = 'A deload is always 1 week';

function weeksLocked(block: Block, status: BlockStanding): boolean {
  return block.type === 'deload' || status.status === 'ended';
}

function weeksRunRefusal(status: BlockStanding, weeks: number): string | null {
  if (status.status !== 'current' || weeks >= status.weeksRun) return null;
  return `This block has already run ${counted(status.weeksRun, 'week')}`;
}

function landingHint(status: BlockStanding, pronouns: ClientPronouns): string | null {
  if (status.status !== 'upcoming' || status.landingWeek === null || status.landingWeek < 2) return null;
  const passed = status.landingWeek - 1;
  return `${counted(passed, 'week')} ${passed === 1 ? 'has' : 'have'} already passed. Add ${counted(passed, 'week')} to give ${pronouns.object} the whole block.`;
}

function weeksHint(block: Block, status: BlockStanding, pronouns: ClientPronouns): string | null {
  if (status.status === 'ended') return null;
  return block.type === 'deload' ? DELOAD_WEEKS_HINT : landingHint(status, pronouns);
}

export function useWeeksField({ blocks, index, status, pronouns, refusedBy, onCommit }: WeeksFieldInput) {
  const block = blocks[index];
  const [text, setText] = useState(String(block.weeks));
  const [problem, setProblem] = useState<string | null>(null);
  const [shownWeeks, setShownWeeks] = useState(block.weeks);
  const problemId = useId();
  const hintId = useId();
  const hint = weeksHint(block, status, pronouns);
  if (shownWeeks !== block.weeks) {
    setShownWeeks(block.weeks);
    setText(String(block.weeks));
  }

  function change(raw: string) {
    setProblem(null);
    const weeks = Number(raw);
    if (raw === '' || !Number.isInteger(weeks) || weeks < 1) {
      setText(raw);
      return;
    }
    const refusal = weeksRunRefusal(status, weeks);
    if (refusal) {
      setText(String(block.weeks));
      setProblem(refusal);
      return;
    }
    setText(raw);
    onCommit(weeks);
  }

  return {
    weeks: block.weeks,
    hint: hint ? { id: hintId, text: hint } : null,
    problem: problem ? { id: problemId, text: problem } : null,
    inputProps: {
      type: 'number',
      min: 1,
      value: text,
      disabled: weeksLocked(block, status),
      'aria-invalid': problem || refusedBy ? true : undefined,
      'aria-describedby': describedBy([problem && problemId, refusedBy, hint && hintId]),
      onChange: (event: { target: { value: string } }) => change(event.target.value),
      onBlur: () => setText(String(block.weeks)),
    },
  };
}

type WeeksFieldName = { label: string } | { labelledBy: string };

/** The block's length: a number field followed by "week" or "weeks". Its hint and problem are `WeeksFieldNotes`, placed by the caller. */
export function WeeksField({ field, name }: { field: WeeksFieldState; name: WeeksFieldName }) {
  const naming = 'label' in name ? { 'aria-label': name.label } : { 'aria-labelledby': name.labelledBy };
  return (
    <span className="flex items-center gap-1.5 text-sm text-text-secondary">
      <Input className="w-16 tabular-nums" {...naming} {...field.inputProps} />
      {field.weeks === 1 ? 'week' : 'weeks'}
    </span>
  );
}

export function WeeksFieldNotes({ field, className }: { field: WeeksFieldState; className?: string }) {
  if (!field.hint && !field.problem) return null;
  return (
    <div className={cn('grid gap-1.5', className)}>
      {field.hint && (
        <p id={field.hint.id} className={CAPTION_CLASS}>
          {field.hint.text}
        </p>
      )}
      {field.problem && <InlineProblem id={field.problem.id}>{field.problem.text}</InlineProblem>}
    </div>
  );
}
