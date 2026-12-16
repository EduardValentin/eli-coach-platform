import { ClipboardList, Download } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '../../components/EmptyState';
import { PortalPageHeader } from '../../components/PortalPageHeader';
import { ClientProgramView } from '../../components/client-portal/ClientProgramView';
import { awaitedProgramLine } from '../../components/client-portal/awaitedProgramLine';
import { journeyProgramView } from '../../components/program-view/journeyProgramView';
import { ProgramLoadState } from '../../components/program-view/ProgramLoadState';
import { useProgramLookup } from '../../components/program-view/useProgramLookup';
import { useUrlWeekSelection } from '../../components/program-view/weekSelection';
import { Button, buttonVariants } from '../../components/ui/button';
import { cardVariants } from '../../components/ui/card';
import { useAppState } from '../../context/AppContext';
import { useClientJourneys } from '../../context/ClientJourneyContext';
import { useTraining } from '../../context/TrainingContext';
import type { ClientJourney } from '../../domain/journey';
import { currentVersion } from '../../domain/program';
import { showsDocuments } from '../../services/programScope';

function ProgramOnItsWay({ journey }: { journey: ClientJourney }) {
  return (
    <div className={cardVariants({ variant: 'panel' })}>
      <EmptyState
        icon={ClipboardList}
        title="Your program is on its way"
        description={awaitedProgramLine(journey, new Date())}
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
          showsDocuments(programScope) && (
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
