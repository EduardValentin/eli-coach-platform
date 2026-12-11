import { ClipboardList, Download } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '../../components/EmptyState';
import { PortalPageHeader } from '../../components/PortalPageHeader';
import { ClientProgramView } from '../../components/client-portal/ClientProgramView';
import { SUPPORTING_LINES } from '../../components/client-portal/ProgramStatusCard';
import { journeyProgramView } from '../../components/program-view/journeyProgramView';
import { ProgramLoadState } from '../../components/program-view/ProgramLoadState';
import { useProgramLookup } from '../../components/program-view/useProgramLookup';
import { useUrlWeekSelection } from '../../components/program-view/weekSelection';
import { Button, buttonVariants } from '../../components/ui/button';
import { cardVariants } from '../../components/ui/card';
import { useAppState } from '../../context/AppContext';
import { useClientJourneys } from '../../context/ClientJourneyContext';
import { useTraining } from '../../context/TrainingContext';
import { canStartWork, workStartDate } from '../../domain/coachingSubscription';
import type { ClientJourney } from '../../domain/journey';
import { currentVersion } from '../../domain/program';
import { showsLaterStories } from '../../services/programScope';
import { formatJourneyDate } from '../../utils/journeyLabels';

const EMPTY_STATE_FALLBACK = 'Your coach is building it from your answers.';
const DETAILS_ASKED_LINE = 'Eli needs a few more details from you before she builds it. Your dashboard has what she asked.';
const WAITING_STAGES: ReadonlySet<ClientJourney['stage']> = new Set(['submitted', 'reviewing', 'approved']);

function waitingWorkStart({ stage, subscription }: ClientJourney, now: Date): Date | null {
  if (!WAITING_STAGES.has(stage) || !subscription || canStartWork(subscription, now)) return null;
  return workStartDate(subscription);
}

function awaitedLine(journey: ClientJourney, now: Date): string {
  if (journey.stage === 'needs-details') return DETAILS_ASKED_LINE;
  const workStart = waitingWorkStart(journey, now);
  if (workStart) return `Eli starts working on your program on ${formatJourneyDate(workStart)}, once your 14-day right of withdrawal has passed.`;
  return SUPPORTING_LINES[journey.stage] ?? EMPTY_STATE_FALLBACK;
}

function ProgramOnItsWay({ journey }: { journey: ClientJourney }) {
  return (
    <div className={cardVariants({ variant: 'panel' })}>
      <EmptyState
        icon={ClipboardList}
        title="Your program is on its way"
        description={awaitedLine(journey, new Date())}
        descriptionParity="awaited-line"
        action={
          journey.stage === 'needs-details' && (
            <Link to="/portal" className={buttonVariants({ variant: 'primary', size: 'md' })} data-parity="go-to-dashboard">
              Go to your dashboard
            </Link>
          )
        }
      />
    </div>
  );
}

export function ClientProgram() {
  const { demoJourney } = useClientJourneys();
  const { programScope } = useAppState().appState;
  const lookup = useProgramLookup(demoJourney.callId);
  const { exercises } = useTraining();
  const selection = useUrlWeekSelection();
  const program = lookup.status === 'found' ? lookup.program : undefined;
  const version = program && currentVersion(program);

  if (lookup.status === 'pending') {
    return (
      <div data-parity-root="ClientProgram">
        <PortalPageHeader title="Program" />
        <ProgramLoadState load={lookup.load} onRetry={lookup.retry} />
      </div>
    );
  }

  if (!program || !version) {
    return (
      <div data-parity-root="ClientProgram">
        <PortalPageHeader title="Program" />
        <ProgramOnItsWay journey={demoJourney} />
      </div>
    );
  }

  const view = journeyProgramView({ journey: demoJourney, program, version, exercises, today: new Date() });

  return (
    <div data-parity-root="ClientProgram">
      <PortalPageHeader
        title="Program"
        actionsPlacement="beside-title"
        actions={
          showsLaterStories(programScope) && (
            <Button variant="ghost" asChild>
              <Link to="/portal/program/document">
                <Download aria-hidden="true" />
                PDF
                <span className="sr-only">{`: download version ${version.number}`}</span>
              </Link>
            </Button>
          )
        }
      />
      <ClientProgramView view={view} selection={selection} scope={programScope} />
    </div>
  );
}
