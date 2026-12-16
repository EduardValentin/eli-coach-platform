import { canStartWork, workStartDate } from '../../domain/coachingSubscription';
import type { ClientJourney } from '../../domain/journey';
import { formatJourneyDate } from '../../utils/journeyLabels';
import { SUPPORTING_LINES } from './ProgramStatusCard';

const EMPTY_STATE_FALLBACK = 'Your coach is building it from your answers.';
const DETAILS_ASKED_LINE = 'Eli needs a few more details from you before she builds it. Your dashboard has what she asked.';
const WAITING_STAGES: ReadonlySet<ClientJourney['stage']> = new Set(['submitted', 'reviewing', 'approved']);

function waitingWorkStart({ stage, subscription }: ClientJourney, now: Date): Date | null {
  if (!WAITING_STAGES.has(stage) || !subscription || canStartWork(subscription, now)) return null;
  return workStartDate(subscription);
}

export function awaitedProgramLine(journey: ClientJourney, now: Date): string {
  if (journey.stage === 'needs-details') return DETAILS_ASKED_LINE;
  const workStart = waitingWorkStart(journey, now);
  if (workStart) return `Eli starts working on your program on ${formatJourneyDate(workStart)}, once your 14-day right of withdrawal has passed.`;
  return SUPPORTING_LINES[journey.stage] ?? EMPTY_STATE_FALLBACK;
}
