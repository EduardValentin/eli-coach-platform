import { isAfter, startOfDay } from 'date-fns';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAppState } from '../../../context/AppContext';
import { usePrograms } from '../../../context/ProgramContext';
import { useTraining } from '../../../context/TrainingContext';
import type { ClientJourney } from '../../../domain/journey';
import { draftOf, type Block, type BlockType, type Program, type ProgramVersion } from '../../../domain/program';
import { blockStanding, type PlanUnderWay } from '../../../domain/programCalendar';
import { libraryEquipmentFor, setupFromJourney, type ProgramSetup } from '../../../domain/programOnboarding';
import { blockingProblems, restoredBlocks, ruleContextFor, warnings, type BlockingCode, type RuleFinding } from '../../../domain/programRules';
import { versionWithStandardText, versionWithText } from '../../../domain/programTexts';
import { initialContent, newBlock } from '../../../domain/programSuggestions';
import { inLibraryOrder } from '../../../domain/libraryOrder';
import { showsVersionTexts } from '../../../services/programScope';
import { discardThroughServer, publishThroughServer } from '../../../services/programWriteService';
import { clientDetailPathForJourney } from '../../../utils/journeyLabels';
import type { DocumentEditing } from '../../program-view/documentEditing';
import { useEditorAnnouncer } from './editorAnnouncer';
import { modeOfPath, modePath, sectionFromHash, sectionHash, type EditorMode, type EditorSection } from './editorSection';
import type { BlocksUpdate } from './PlanBlockList';
import { clientPronouns } from '../../../utils/journeyLabels';
import { draftStateOf } from './unpublishableDraft';
import { useAutosavedDraft } from './useAutosavedDraft';

export type PublishResult =
  | { kind: 'published' }
  | { kind: 'failed' }
  | { kind: 'refused'; refusals: readonly RuleFinding<BlockingCode>[] }
  | { kind: 'changed-elsewhere' };
export type DiscardResult = 'discarded' | 'failed' | 'changed-elsewhere';

type EditorInput = { journey: ClientJourney; program: Program; draft: ProgramVersion; programPath: string };
type SettingsPatch = Partial<Pick<Program, 'level' | 'language'>>;

function defaultSection(plan: PlanUnderWay): EditorSection {
  const current = plan.draftBlocks.find((_, index) => blockStanding(plan, index).status === 'current');
  return current ? { kind: 'block', blockId: current.id } : { kind: 'plan' };
}

export function useEditorState({ journey, program: stored, draft: storedDraft, programPath }: EditorInput) {
  const { discardDraft, publishDraft } = usePrograms();
  const { program, change, saving } = useAutosavedDraft(stored);
  const draft = draftOf(program) ?? storedDraft;
  const { exercises } = useTraining();
  const { appState } = useAppState();
  const location = useLocation();
  const navigate = useNavigate();
  const announce = useEditorAnnouncer();
  const [answeredNow, setAnsweredNow] = useState<Date | null>(null);
  const today = answeredNow ?? new Date();
  const ruleContext = ruleContextFor({ journey, program, draft, today, exercises });
  const { content } = draft;
  const plan: PlanUnderWay = { draftBlocks: content.plan.blocks, publishedBlocks: ruleContext.publishedBlocks, dayOne: ruleContext.dayOne, today };
  const draftPath = `${programPath}/draft`;
  const mode = showsVersionTexts(appState.programScope) ? modeOfPath(location.pathname) : 'structure';
  // A builder that opened by default stays where it is when a restore brings back the block she is in.
  const [heldSection, setHeldSection] = useState<EditorSection | null>(null);
  const selected = sectionFromHash(location.hash, content.plan.blocks) ?? heldSection ?? defaultSection(plan);
  const equipment = libraryEquipmentFor(journey.profile.coaching?.equipment ?? []);
  const journeySetup = setupFromJourney(journey);
  const setup: ProgramSetup = {
    ...journeySetup,
    level: program.level,
    language: program.language,
    splitShape: content.plan.blocks[0]?.split.shape ?? journeySetup.splitShape,
  };

  function locationOf(targetMode: EditorMode, section: EditorSection) {
    return { pathname: modePath(draftPath, targetMode), search: location.search, hash: sectionHash(section) };
  }

  function select(section: EditorSection) {
    navigate(locationOf(mode, section), { replace: true });
  }

  function openInStructure(section: EditorSection) {
    navigate(locationOf('structure', section), { replace: mode === 'structure' });
  }

  function changeDraft(update: (version: ProgramVersion) => ProgramVersion) {
    change(current => ({ ...current, versions: current.versions.map(version => (version.state === 'draft' ? update(version) : version)) }));
  }

  function updateBlocks(update: BlocksUpdate) {
    changeDraft(version => ({ ...version, content: { ...version.content, plan: { blocks: update(version.content.plan.blocks) } } }));
  }

  function changeSettings(patch: SettingsPatch) {
    change(current => ({ ...current, ...patch }));
  }

  function replaceBlock(block: Block) {
    updateBlocks(blocks => blocks.map(other => (other.id === block.id ? block : other)));
  }

  function addBlock(type: BlockType, weeks: number) {
    const block = newBlock(type, weeks, { setup, library: inLibraryOrder(exercises), previous: content.plan.blocks.at(-1) });
    updateBlocks(blocks => [...blocks, block]);
    select({ kind: 'block', blockId: block.id });
  }

  function removeBlock(blockId: string) {
    updateBlocks(blocks => blocks.filter(block => block.id !== blockId));
    select({ kind: 'plan' });
  }

  function restoreStartedBlocks() {
    setHeldSection(selected);
    updateBlocks(blocks => restoredBlocks({ ...plan, draftBlocks: blocks }));
    announce('Started blocks restored');
  }

  function applySuggestion() {
    updateBlocks(() => initialContent(setup, inLibraryOrder(exercises)).plan.blocks);
  }

  const textEditing: DocumentEditing = {
    write: (target, text) => changeDraft(version => versionWithText(version, target, text)),
    reset: target => changeDraft(version => versionWithStandardText(version, target, program.language)),
  };

  async function publish(): Promise<PublishResult> {
    const { publishedBlocks, dayOne } = ruleContext;
    const published = publishedBlocks && dayOne ? { blocks: publishedBlocks, dayOne } : null;
    const request = { blocks: content.plan.blocks, today: new Date(), published, publish: () => publishDraft(program.callId, new Date()) };
    const answer = await publishThroughServer(appState.programWrite, request).catch(() => null);
    if (!answer) return { kind: 'failed' };
    if (answer.kind === 'changed-elsewhere') {
      saving.markChangedElsewhere();
      return answer;
    }
    if (answer.kind === 'refused') {
      setAnsweredNow(answer.now);
      return { kind: 'refused', refusals: answer.refusals };
    }
    const outcome = answer.published;
    if (outcome.status === 'blocked') return { kind: 'refused', refusals: outcome.problems };
    if (outcome.status !== 'published') return { kind: 'failed' };
    toast.success(`Version ${outcome.version.number} published`);
    navigate(programPath);
    return { kind: 'published' };
  }

  async function discard(): Promise<DiscardResult> {
    const answer = await discardThroughServer(appState.programWrite, () => discardDraft(program.callId)).catch(() => null);
    if (!answer) return 'failed';
    if (answer === 'changed-elsewhere') {
      saving.markChangedElsewhere();
      return answer;
    }
    navigate(draft.number === 1 ? clientDetailPathForJourney(journey) : programPath);
    return answer;
  }

  return {
    program,
    draft,
    saving,
    today,
    ruleContext,
    plan,
    clientName: journey.profile.identity.firstName,
    clientPronouns: clientPronouns(journey.profile.identity.gender),
    equipment,
    mode,
    selected,
    locationOf,
    problems: blockingProblems(content, ruleContext),
    warnings: warnings(content, ruleContext),
    opensOn: ruleContext.startDate && isAfter(startOfDay(ruleContext.startDate), startOfDay(today)) ? ruleContext.startDate : null,
    draftState: draftStateOf(journey, today),
    select,
    openInStructure,
    updateBlocks,
    changeSettings,
    replaceBlock,
    textEditing,
    addBlock,
    removeBlock,
    restoreStartedBlocks,
    applySuggestion,
    publish,
    discard,
  };
}
