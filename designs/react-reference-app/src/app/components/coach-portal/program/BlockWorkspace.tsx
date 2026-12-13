import { useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useAppState } from '../../../context/AppContext';
import type { Exercise } from '../../../context/TrainingContext';
import type { Equipment } from '../../../domain/exercises';
import type { ClientJourney } from '../../../domain/journey';
import type { Block, LevelHint, Program, ProgramLanguage } from '../../../domain/program';
import type { PlanUnderWay } from '../../../domain/programCalendar';
import { placeRefusals } from '../../../domain/programRules';
import { blockWithSession, type LibraryTarget } from '../../../domain/programEditing';
import { blockWithCardio } from '../../../domain/weekEditing';
import { listedSessions } from '../../../services/builderSessions';
import { BlockHeader } from './BlockHeader';
import { CardioSessionCard } from './CardioSessionCard';
import { LibraryTargetContext } from './libraryTarget';
import { SessionCard } from './SessionCard';
import { SessionDragLayer } from './sessionDnd';
import { useMeasuredHeight } from './useMeasuredHeight';
import { WeekDays } from './WeekDays';
import type { ClientPronouns } from '../../../utils/journeyLabels';

type BlockWorkspaceProps = {
  block: Block;
  blockIndex: number;
  plan: PlanUnderWay;
  clientName: string;
  pronouns: ClientPronouns;
  language: ProgramLanguage;
  level: LevelHint;
  library: readonly Exercise[];
  equipment: readonly Equipment[];
  otherPrograms: Program[];
  journeys: Record<string, ClientJourney>;
  openSessionId: string | undefined;
  onOpenSession: (sessionId: string) => void;
  onChange: (block: Block) => void;
  onRemove: () => void;
  onOpenLibrary: (target: LibraryTarget) => void;
  libraryTarget: LibraryTarget | null;
};

export function BlockWorkspace(props: BlockWorkspaceProps) {
  const { block, blockIndex, plan, clientName, pronouns, language, level, library, equipment, otherPrograms, journeys, openSessionId, onOpenSession, onChange, onRemove, onOpenLibrary, libraryTarget } = props;
  const header = useMeasuredHeight();
  const { builderSessions } = useAppState().appState;
  const reducedMotion = useReducedMotion() === true;
  const articles = useRef(new Map<string, HTMLElement>());
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const planned = listedSessions(block, builderSessions);
  const context = { blockType: block.type, library, equipment };
  const schedule = { blocks: plan.draftBlocks, blockIndex, dayOne: plan.dayOne, level };

  useEffect(() => {
    if (!scrollTarget) return;
    articles.current.get(scrollTarget)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    setScrollTarget(null);
  }, [scrollTarget, reducedMotion]);

  function openFromWeek(sessionId: string) {
    onOpenSession(sessionId);
    setScrollTarget(sessionId);
  }

  function articleRefFor(sessionId: string) {
    return (element: HTMLElement | null) => {
      if (element) articles.current.set(sessionId, element);
      else articles.current.delete(sessionId);
    };
  }

  return (
    <section data-parity-root="BlockWorkspace" className="grid grid-cols-[minmax(0,1fr)] gap-6" style={{ '--block-header-height': `${header.height}px` } as CSSProperties}>
      <BlockHeader
        key={block.id}
        plan={plan}
        index={blockIndex}
        clientName={clientName}
        pronouns={pronouns}
        refusals={placeRefusals(plan).filter(refusal => refusal.blockId === block.id)}
        language={language}
        deload={{ level, library }}
        otherPrograms={otherPrograms}
        journeys={journeys}
        onChange={onChange}
        onRemove={onRemove}
        measureRef={header.measureRef}
      />
      <WeekDays block={block} level={level} library={library} onChange={onChange} onOpenSession={openFromWeek} />
      <LibraryTargetContext.Provider value={libraryTarget}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {planned.map(entry =>
            entry.kind === 'cardio' ? (
              <CardioSessionCard
                key={entry.cardio.id}
                cardio={entry.cardio}
                expanded={entry.cardio.id === openSessionId}
                articleRef={articleRefFor(entry.cardio.id)}
                library={library}
                onExpand={() => onOpenSession(entry.cardio.id)}
                onChange={next => onChange(blockWithCardio(block, next))}
                onOpenLibrary={onOpenLibrary}
              />
            ) : (
              <SessionCard
                key={entry.session.id}
                session={entry.session}
                block={block}
                expanded={entry.session.id === openSessionId}
                articleRef={articleRefFor(entry.session.id)}
                library={library}
                context={context}
                schedule={schedule}
                onExpand={() => onOpenSession(entry.session.id)}
                onChange={next => onChange(blockWithSession(block, next))}
                onOpenLibrary={onOpenLibrary}
              />
            ),
          )}
        </div>
      </LibraryTargetContext.Provider>
      <SessionDragLayer />
    </section>
  );
}
