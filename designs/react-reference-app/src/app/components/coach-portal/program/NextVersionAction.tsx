import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CoachingEndedRefusal, usePrograms } from '../../../context/ProgramContext';
import { coachingHasEnded, type ClientJourney } from '../../../domain/journey';
import { draftOf, type Program } from '../../../domain/program';
import { clientDetailPathForJourney } from '../../../utils/journeyLabels';
import { Button } from '../../ui/button';
import { InlineProblem } from '../../ui/inline-problem';

export type NextVersionPlacement = 'page-header' | 'card-footer' | 'week-panel';

const BUTTON_SIZES = { 'page-header': 'md', 'card-footer': 'sm', 'week-panel': 'sm' } as const satisfies Record<NextVersionPlacement, 'sm' | 'md'>;

/** The footer is already a wrapping row, so its problem takes a line of its own there; elsewhere the button and its problem stack, aligned to the button's side. */
const STACK_CLASSES: Record<NextVersionPlacement, string | null> = {
  'page-header': 'grid justify-items-start gap-2 md:justify-items-end',
  'card-footer': null,
  'week-panel': 'grid justify-items-center gap-2',
};

type StartState = 'idle' | 'starting' | 'failed';

type NextVersionActionProps = {
  journey: ClientJourney;
  program: Program;
  placement: NextVersionPlacement;
  onCoachingEnded?: () => void;
};

export function NextVersionAction({ journey, program, placement, onCoachingEnded }: NextVersionActionProps) {
  const { startDraft } = usePrograms();
  const navigate = useNavigate();
  const [state, setState] = useState<StartState>('idle');
  const draftPath = `${clientDetailPathForJourney(journey)}/program/draft`;
  const size = BUTTON_SIZES[placement];

  if (draftOf(program)) {
    return (
      <Button variant="primary" size={size} asChild>
        <Link to={draftPath}>Continue draft</Link>
      </Button>
    );
  }
  if (coachingHasEnded(journey, new Date())) return null;

  async function startVersion() {
    if (state === 'starting') return;
    setState('starting');
    try {
      await startDraft(journey.callId);
    } catch (error) {
      if (!(error instanceof CoachingEndedRefusal)) {
        setState('failed');
        return;
      }
      setState('idle');
      onCoachingEnded?.();
      return;
    }
    setState('idle');
    navigate(draftPath);
  }

  const starting = state === 'starting';
  const stack = STACK_CLASSES[placement];
  const action = (
    <>
      <Button
        variant="primary"
        size={size}
        aria-busy={starting ? true : undefined}
        aria-disabled={starting ? true : undefined}
        onClick={() => void startVersion()}
      >
        {starting ? 'Starting…' : 'New version'}
      </Button>
      {state === 'failed' && (
        <InlineProblem role="alert" className={stack ? undefined : 'basis-full justify-end'} data-parity="next-version-problem">
          The new version wasn’t started. Try again.
        </InlineProblem>
      )}
    </>
  );
  return stack ? <div className={stack}>{action}</div> : action;
}
