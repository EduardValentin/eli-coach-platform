import { useId, type ReactNode } from 'react';
import { ArrowRight, CircleAlert, RotateCcw } from 'lucide-react';
import { blockingMessage, blockingSecondLine, isPlaceRefusal, warningMessage, type BlockingCode, type RuleFinding, type WarningCode } from '../../../domain/programRules';
import { EYEBROW_CLASS } from '../../typography';
import { Button } from '../../ui/button';
import { cn } from '../../ui/utils';
import type { ClientPronouns } from '../../../utils/journeyLabels';

export type FindingTarget = { blockId: string; sessionId?: string };

/** Who the keep-her-place refusals are about, and the one action that puts back what she has trained. */
export type PlaceRepair = { clientName: string; pronouns: ClientPronouns; onRestore: () => void };

type ProgramFindingsProps = {
  problemsHeading?: string;
  problems: readonly RuleFinding<BlockingCode>[];
  warnings: readonly RuleFinding<WarningCode>[];
  place: PlaceRepair;
  restoreLayout: 'full-width' | 'content-from-sm';
  onOpen: (target: FindingTarget) => void;
};

type WarningRowProps = { warning: RuleFinding<WarningCode>; hook: string };

type RefusalRowProps = { problem: RuleFinding<BlockingCode>; hook: string };

const FINDING_ROW_CLASS = 'flex min-h-12 w-full items-center gap-3 py-3 text-left';

function targetOf({ code, blockId, sessionId }: RuleFinding<string>): FindingTarget | null {
  return blockId === undefined || code === 'started-block-missing' ? null : { blockId, sessionId };
}

function keyOf(finding: RuleFinding<string>): string {
  return `${finding.code}:${finding.blockId ?? ''}:${finding.sessionId ?? ''}:${finding.detail ?? ''}`;
}

function RefusalText({ problem, hook }: RefusalRowProps) {
  const secondLine = blockingSecondLine(problem);
  return (
    <span className="flex min-w-0 flex-1 items-start gap-1.5 text-sm leading-snug">
      <CircleAlert aria-hidden="true" data-parity={`${hook}-icon`} className="mt-0.5 size-4 shrink-0 text-destructive" />
      <span className="grid min-w-0 gap-0.5">
        <span data-parity={`${hook}-message`} className="font-medium text-destructive underline-offset-4 group-hover/refusal:underline">{blockingMessage(problem)}</span>
        {secondLine && <span data-parity={`${hook}-second-line`} className="text-text-secondary">{` ${secondLine}`}</span>}
      </span>
    </span>
  );
}

/** A refusal that opens a block is one button carrying the plan overview's open arrow; any other refusal is plain text. */
function RefusalRow({ problem, hook, onOpen }: RefusalRowProps & { onOpen: (target: FindingTarget) => void }) {
  const target = targetOf(problem);
  if (!target) {
    return (
      <div data-parity={hook} className={FINDING_ROW_CLASS}>
        <RefusalText problem={problem} hook={hook} />
      </div>
    );
  }
  return (
    <button type="button" data-parity={hook} onClick={() => onOpen(target)} className={cn('group/refusal rounded-field', FINDING_ROW_CLASS)}>
      <RefusalText problem={problem} hook={hook} />
      <ArrowRight aria-hidden="true" data-parity={`${hook}-arrow`} size={16} className="shrink-0 text-text-secondary group-hover/refusal:text-text-primary" />
    </button>
  );
}

/** A warning that opens a place is one button carrying the open arrow; any other warning is plain text. */
function WarningRow({ warning, hook, onOpen }: WarningRowProps & { onOpen: (target: FindingTarget) => void }) {
  const target = targetOf(warning);
  if (!target) {
    return (
      <div className={FINDING_ROW_CLASS}>
        <span data-parity={`${hook}-message`} className="min-w-0 flex-1 text-sm leading-snug text-text-secondary">{warningMessage(warning)}</span>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => onOpen(target)} className={cn('group/warning rounded-field', FINDING_ROW_CLASS)}>
      <span data-parity={`${hook}-message`} className="min-w-0 flex-1 text-sm leading-snug font-medium text-text-primary underline-offset-4 group-hover/warning:underline">{warningMessage(warning)}</span>
      <ArrowRight aria-hidden="true" data-parity={`${hook}-arrow`} size={16} className="shrink-0 text-text-secondary group-hover/warning:text-text-primary" />
    </button>
  );
}

type RefusalSectionProps = { heading: string; problems: readonly RuleFinding<BlockingCode>[]; hook: string; onOpen: (target: FindingTarget) => void; children?: ReactNode };

function RefusalSection({ heading, problems, hook, onOpen, children }: RefusalSectionProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className={cn(EYEBROW_CLASS, 'mb-2')}>
        {heading}
      </h3>
      <ul aria-labelledby={headingId} className="divide-y divide-border-subtle">
        {problems.map((problem, index) => (
          <li key={keyOf(problem)}>
            <RefusalRow problem={problem} hook={`${hook}-${index + 1}`} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}

function restoreCaption(clientName: string): string {
  return `Puts back what ${clientName} has already trained. Your other changes stay.`;
}

function RestoreAction({ place, layout }: { place: PlaceRepair; layout: ProgramFindingsProps['restoreLayout'] }) {
  return (
    <div className="mt-3 grid gap-1.5">
      <Button type="button" variant="outline" size="sm" data-parity="restore-started-blocks" className={cn('w-full', { 'sm:w-fit': layout === 'content-from-sm' })} onClick={place.onRestore}>
        <RotateCcw aria-hidden="true" />
        Restore started blocks
      </Button>
      <p className="text-xs text-text-secondary">{restoreCaption(place.clientName)}</p>
    </div>
  );
}

/** Where the draft would move her, with the one way back; then what stands between the draft and publishing, then what is worth a look, each opening the block or session it concerns. */
export function ProgramFindings({ problemsHeading = 'Before you can publish', problems, warnings, place, restoreLayout, onOpen }: ProgramFindingsProps) {
  const placeRefusals = problems.filter(isPlaceRefusal);
  const otherProblems = problems.filter(problem => !isPlaceRefusal(problem));
  return (
    <div className="grid gap-6">
      {placeRefusals.length > 0 && (
        <RefusalSection heading={`${place.clientName}’s place in the plan`} problems={placeRefusals} hook="place-refusal" onOpen={onOpen}>
          <RestoreAction place={place} layout={restoreLayout} />
        </RefusalSection>
      )}
      {otherProblems.length > 0 && <RefusalSection heading={problemsHeading} problems={otherProblems} hook="refusal" onOpen={onOpen} />}
      {warnings.length > 0 && (
        <section aria-label="Worth a look">
          <h3 className={cn(EYEBROW_CLASS, 'mb-2')}>Worth a look</h3>
          <ul className="divide-y divide-border-subtle">
            {warnings.map((warning, index) => (
              <li key={keyOf(warning)} data-parity={`warning-${index + 1}`}>
                <WarningRow warning={warning} hook={`warning-${index + 1}`} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
