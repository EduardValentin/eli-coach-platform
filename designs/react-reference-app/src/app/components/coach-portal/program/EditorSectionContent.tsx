import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { useAppState } from '../../../context/AppContext';
import { useClientJourneys } from '../../../context/ClientJourneyContext';
import { usePrograms } from '../../../context/ProgramContext';
import { useTraining } from '../../../context/TrainingContext';
import type { Block, Program, ProgramVersion } from '../../../domain/program';
import type { ClientJourney } from '../../../domain/journey';
import { blockStanding } from '../../../domain/programCalendar';
import type { LibraryTarget } from '../../../domain/programEditing';
import { showsVersionTexts } from '../../../services/programScope';
import { Button } from '../../ui/button';
import { BlockWorkspace } from './BlockWorkspace';
import { EndedBlock } from './EndedBlock';
import type { EditorSection } from './editorSection';
import { PlanOverview } from './PlanOverview';
import { ProgramSettings } from './ProgramSettings';
import { TextsWorkspace } from './TextsWorkspace';
import type { useEditorState } from './useEditorState';

export type OpenBlock = {
  block: Block;
  index: number;
  openSessionId: string | undefined;
  onOpenSession: (sessionId: string) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
  libraryTarget: LibraryTarget | null;
};

type EditorSectionContentProps = {
  section: EditorSection;
  journey: ClientJourney;
  program: Program;
  draft: ProgramVersion;
  editor: ReturnType<typeof useEditorState>;
  openBlock: OpenBlock | undefined;
  onAddBlock: () => void;
};

function OpenBlockWorkspace({ program, draft, editor, openBlock }: Pick<EditorSectionContentProps, 'program' | 'draft' | 'editor'> & { openBlock: OpenBlock }) {
  const { programs } = usePrograms();
  const { journeys } = useClientJourneys();
  const { exercises } = useTraining();
  const { block } = openBlock;
  const header = {
    language: program.language,
    otherPrograms: programs().filter(other => other.callId !== program.callId),
    journeys,
    deload: { level: program.level, library: exercises },
    onChange: editor.replaceBlock,
    onRemove: () => editor.removeBlock(block.id),
  };
  if (blockStanding(editor.plan, openBlock.index).status === 'ended') {
    return (
      <EndedBlock
        key={block.id}
        plan={editor.plan}
        index={openBlock.index}
        clientName={editor.clientName}
        pronouns={editor.clientPronouns}
        program={program}
        version={draft}
        preferredWeekday={editor.ruleContext.preferredWeekday}
        exercises={exercises}
        header={header}
      />
    );
  }
  return (
    <BlockWorkspace
      block={block}
      blockIndex={openBlock.index}
      plan={editor.plan}
      clientName={editor.clientName}
      pronouns={editor.clientPronouns}
      language={program.language}
      equipment={editor.equipment}
      level={program.level}
      library={exercises}
      otherPrograms={header.otherPrograms}
      journeys={journeys}
      openSessionId={openBlock.openSessionId}
      onOpenSession={openBlock.onOpenSession}
      onChange={editor.replaceBlock}
      onRemove={() => editor.removeBlock(block.id)}
      onOpenLibrary={openBlock.onOpenLibrary}
      libraryTarget={openBlock.libraryTarget}
    />
  );
}

function ContinueToTexts({ editor }: { editor: ReturnType<typeof useEditorState> }) {
  return (
    <div className="flex justify-end">
      <Button asChild variant="outline">
        <Link to={editor.locationOf('texts', { kind: 'plan' })}>
          Continue to texts
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );
}

function StructureOverview({ program, draft, editor, onAddBlock }: Pick<EditorSectionContentProps, 'program' | 'draft' | 'editor' | 'onAddBlock'>) {
  const { exercises } = useTraining();
  const { appState } = useAppState();
  return (
    <PlanOverview
      content={draft.content}
      plan={editor.plan}
      preferredWeekday={editor.ruleContext.preferredWeekday}
      place={{ clientName: editor.clientName, pronouns: editor.clientPronouns, onRestore: editor.restoreStartedBlocks }}
      level={program.level}
      library={exercises}
      onChange={editor.updateBlocks}
      onOpenBlock={blockId => editor.select({ kind: 'block', blockId })}
      onAddBlock={onAddBlock}
      onUseSuggestion={editor.applySuggestion}
      settings={<ProgramSettings program={program} onChange={editor.changeSettings} />}
      weekDates={appState.builderWeekDates}
    />
  );
}

export function EditorSectionContent(props: EditorSectionContentProps) {
  const { section, journey, program, draft, editor, openBlock, onAddBlock } = props;
  const versionTexts = showsVersionTexts(useAppState().appState.programScope);
  if (editor.mode === 'texts') {
    return <TextsWorkspace section={section} journey={journey} program={program} draft={draft} today={editor.today} editing={editor.textEditing} />;
  }
  if (section.kind === 'plan') return <StructureOverview program={program} draft={draft} editor={editor} onAddBlock={onAddBlock} />;
  if (!openBlock) return null;
  const isLastBlock = draft.content.plan.blocks.at(-1)?.id === openBlock.block.id;
  return (
    <div className="grid gap-6">
      <OpenBlockWorkspace program={program} draft={draft} editor={editor} openBlock={openBlock} />
      {isLastBlock && versionTexts && <ContinueToTexts editor={editor} />}
    </div>
  );
}
