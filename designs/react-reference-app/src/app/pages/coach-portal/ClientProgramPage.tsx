import { format } from 'date-fns';
import { FileText, Pencil } from 'lucide-react';
import { useRef } from 'react';
import { Link, useParams } from 'react-router';
import { ClientNotFound } from '../../components/coach-portal/ClientNotFound';
import { ClientPageHeader } from '../../components/coach-portal/ClientPageHeader';
import { libraryLinkFooter } from '../../components/coach-portal/ExerciseLibraryLink';
import { NextVersionAction, type NextVersionPlacement } from '../../components/coach-portal/program/NextVersionAction';
import { UpcomingBlockWarnings } from '../../components/coach-portal/program/UpcomingBlockWarnings';
import { publishedText } from '../../components/coach-portal/program/VersionReading';
import { EmptyState } from '../../components/EmptyState';
import { PortalPageHeader } from '../../components/PortalPageHeader';
import { journeyProgramView } from '../../components/program-view/journeyProgramView';
import { ProgramPlan } from '../../components/program-view/ProgramPlan';
import { ProgramVersions } from '../../components/program-view/ProgramVersions';
import { ProgramViewer, type UnwrittenBlock } from '../../components/program-view/ProgramViewer';
import { ProgramLoadState } from '../../components/program-view/ProgramLoadState';
import { blocksOf } from '../../components/program-view/programView';
import { useProgramLookup } from '../../components/program-view/useProgramLookup';
import { useUrlWeekSelection } from '../../components/program-view/weekSelection';
import { Button } from '../../components/ui/button';
import { cardVariants } from '../../components/ui/card';
import { useAppState } from '../../context/AppContext';
import { useTraining } from '../../context/TrainingContext';
import { currentVersion, draftOf, type ProgramVersion } from '../../domain/program';
import { coachingHasEnded, type ClientJourney } from '../../domain/journey';
import { useJourneyClient } from '../../hooks/useJourneyClient';
import { showsDocuments, showsNewVersions, showsVersionTexts, showsWeekReading } from '../../services/programScope';
import { clientDetailPathForJourney, clientPronouns, journeyClientName } from '../../utils/journeyLabels';

function unwrittenDescription({ name, start }: UnwrittenBlock): string {
  const deadline = start ? ` It must be published before it starts on ${format(start, 'd MMMM')}.` : '';
  return `${name} has no sessions.${deadline}`;
}

function unwrittenAfterCoachingEnded({ name }: UnwrittenBlock): string {
  return `${name} has no sessions.`;
}

function unpublishedDescription(journey: ClientJourney, draft: ProgramVersion | undefined, now: Date): string {
  const promise = coachingHasEnded(journey, now)
    ? `${clientPronouns(journey.profile.identity.gender).possessive.capitalised} coaching has ended.`
    : `${journey.profile.identity.firstName} sees her program once you publish it.`;
  return [draft && `Version ${draft.number} is a draft.`, promise].filter(Boolean).join(' ');
}

export function ClientProgramPage() {
  const { id = '' } = useParams();
  const journey = useJourneyClient(id);
  const lookup = useProgramLookup(journey?.callId ?? null);
  const { exercises } = useTraining();
  const selection = useUrlWeekSelection();
  const { programScope } = useAppState().appState;
  const documents = showsDocuments(programScope);
  const newVersions = showsNewVersions(programScope);
  const changeNotes = showsVersionTexts(programScope) ? 'shown' : 'hidden';
  const readsWeeks = showsWeekReading(programScope);
  const client = journey && { name: journeyClientName(journey), path: clientDetailPathForJourney(journey) };
  const heading = useRef<HTMLHeadingElement>(null);

  if (lookup.status === 'pending') {
    return (
      <div className="w-full pb-12" data-parity-root="ClientProgramPage">
        {client ? <ClientPageHeader client={client} title="Program" /> : <PortalPageHeader title="Program" />}
        <ProgramLoadState load={lookup.load} onRetry={lookup.retry} />
      </div>
    );
  }
  if (!journey || !client || lookup.status === 'missing') return <ClientNotFound />;

  const { program } = lookup;
  const draftPath = `${client.path}/program/draft`;
  const documentPath = (version: ProgramVersion) => `/coach/clients/${id}/program/document/${version.number}`;

  const current = currentVersion(program);
  const draft = draftOf(program);
  const view = current && journeyProgramView({ journey, program, version: current, exercises, today: new Date() });
  const focusHeading = () => heading.current?.focus();
  const nextVersion = (placement: NextVersionPlacement) => (
    <NextVersionAction journey={journey} program={program} placement={placement} onCoachingEnded={focusHeading} />
  );
  const coachingEnded = coachingHasEnded(journey, new Date());
  const offersNextVersion = newVersions && (draft !== undefined || !coachingEnded);

  return (
    <div className="w-full pb-12" data-parity-root="ClientProgramPage">
      <ClientPageHeader
        client={client}
        title="Program"
        headingRef={heading}
        subtitle={current && [`Version ${current.number}`, publishedText(current)].filter(Boolean).join(' · ')}
        actions={
          current &&
          (documents || offersNextVersion) && (
            <>
              {documents && (
                <Button variant="outline" size="md" asChild>
                  <Link to={documentPath(current)}>
                    <FileText aria-hidden="true" />
                    Open document
                  </Link>
                </Button>
              )}
              {offersNextVersion && nextVersion('page-header')}
            </>
          )
        }
      />
      {!view && (
        <div className={cardVariants({ variant: 'panel' })}>
          <EmptyState
            icon={Pencil}
            title="No published version yet"
            description={unpublishedDescription(journey, draft, new Date())}
            action={nextVersion('week-panel')}
          />
        </div>
      )}
      {view && !readsWeeks && (
        <div className="grid grid-cols-1 gap-6 lg:gap-8">
          <ProgramPlan view={view} voice="coach" weekAction={{ kind: 'none', currentWeek: 'marked' }} />
          <ProgramVersions versions={program.versions} states="shown" changeNotes={changeNotes} action={() => null} />
        </div>
      )}
      {view && readsWeeks && (
        <ProgramViewer
          view={view}
          selection={selection}
          planPlacement="before-week"
          planVoice="coach"
          planNotice={newVersions && view.dayOne && <UpcomingBlockWarnings blocks={blocksOf(view)} dayOne={view.dayOne} today={view.today} coachingEnded={coachingEnded} />}
          versions={program.versions}
          versionStates="shown"
          changeNotes={changeNotes}
          archivedMark="shown"
          versionAction={version =>
            version.state === 'draft' ? (
              newVersions && (
                <Button variant="outline" size="sm" asChild>
                  <Link to={draftPath}>
                    <Pencil aria-hidden="true" />
                    Continue draft
                  </Link>
                </Button>
              )
            ) : (
              documents && (
                <Button variant="outline" size="sm" asChild>
                  <Link to={documentPath(version)}>
                    <FileText aria-hidden="true" />
                    Open document
                    <span className="sr-only">{`, version ${version.number}`}</span>
                  </Link>
                </Button>
              )
            )
          }
          exerciseDetailFooter={libraryLinkFooter}
          unwrittenDescription={coachingEnded ? unwrittenAfterCoachingEnded : unwrittenDescription}
          unwrittenAction={newVersions ? nextVersion('week-panel') : undefined}
        />
      )}
    </div>
  );
}
