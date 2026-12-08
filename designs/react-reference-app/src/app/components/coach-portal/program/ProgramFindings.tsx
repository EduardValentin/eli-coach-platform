import { useId } from 'react';
import { ArrowRight, CircleAlert } from 'lucide-react';
import { blockingMessage, blockingSecondLine, warningMessage, type BlockingCode, type RuleFinding, type WarningCode } from '../../../domain/programRules';
import { EYEBROW_CLASS } from '../../typography';
import { Button } from '../../ui/button';
import { cn } from '../../ui/utils';

export type FindingTarget = { blockId: string; sessionId?: string };

type ProgramFindingsProps = {
  problemsHeading?: string;
  problems: readonly RuleFinding<BlockingCode>[];
  warnings: readonly RuleFinding<WarningCode>[];
  onOpen: (target: FindingTarget) => void;
};

type RefusalRowProps = { problem: RuleFinding<BlockingCode>; hook: string };

const REFUSAL_ROW_CLASS = 'flex min-h-12 w-full items-center gap-3 py-3 text-left';

function targetOf({ blockId, sessionId }: RuleFinding<string>): FindingTarget | null {
  return blockId === undefined ? null : { blockId, sessionId };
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
      <div data-parity={hook} className={REFUSAL_ROW_CLASS}>
        <RefusalText problem={problem} hook={hook} />
      </div>
    );
  }
  return (
    <button type="button" data-parity={hook} onClick={() => onOpen(target)} className={cn('group/refusal rounded-field', REFUSAL_ROW_CLASS)}>
      <RefusalText problem={problem} hook={hook} />
      <ArrowRight aria-hidden="true" data-parity={`${hook}-arrow`} size={16} className="shrink-0 text-text-secondary group-hover/refusal:text-text-primary" />
    </button>
  );
}

/** What stands between the draft and publishing, then what is worth a look, each opening the block or session it concerns. */
export function ProgramFindings({ problemsHeading = 'Before you can publish', problems, warnings, onOpen }: ProgramFindingsProps) {
  const problemsHeadingId = useId();
  return (
    <div className="grid gap-6">
      {problems.length > 0 && (
        <section aria-labelledby={problemsHeadingId}>
          <h3 id={problemsHeadingId} className={cn(EYEBROW_CLASS, 'mb-2')}>
            {problemsHeading}
          </h3>
          <ul aria-labelledby={problemsHeadingId} className="divide-y divide-border-subtle">
            {problems.map((problem, index) => (
              <li key={keyOf(problem)}>
                <RefusalRow problem={problem} hook={`refusal-${index + 1}`} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {warnings.length > 0 && (
        <section aria-label="Worth a look">
          <h3 className={cn(EYEBROW_CLASS, 'mb-2')}>Worth a look</h3>
          <ul className="grid list-disc gap-2 pl-5 text-sm text-text-secondary">
            {warnings.map((warning, index) => {
              const target = targetOf(warning);
              return (
                <li key={keyOf(warning)} data-parity={`warning-${index + 1}`}>
                  {target ? (
                    <Button variant="link" size="inline" onClick={() => onOpen(target)}>
                      {warningMessage(warning)}
                    </Button>
                  ) : (
                    warningMessage(warning)
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
