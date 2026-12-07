import { useId, useRef, type Ref } from 'react';
import { Eraser, PencilLine, Plus } from 'lucide-react';
import type { Exercise } from '../../../context/TrainingContext';
import type { CardioSession } from '../../../domain/program';
import {
  CARDIO_PRESET_KINDS,
  CARDIO_PRESET_NAMES,
  cardioEdits,
  cardioMinutes,
  SEGMENT_KIND_LABELS,
  SEGMENT_KINDS,
  type CardioPresetKind,
  type SegmentKind,
} from '../../../domain/programCardio';
import { inLibraryOrder } from '../../../domain/libraryOrder';
import type { LibraryTarget } from '../../../domain/programEditing';
import { counted } from '../../../utils/counted';
import { IconActionButton } from '../../IconActionButton';
import { RowActionsMenu } from '../../RowActionsMenu';
import { EYEBROW_CLASS, LABEL_CLASS } from '../../typography';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../ui/dropdown-menu';
import { cn } from '../../ui/utils';
import { cardioSummary } from '../../program-view/programView';
import { CardioSegmentCard, type SegmentFocus } from './CardioSegmentCard';
import { useEditorAnnouncer } from './editorAnnouncer';
import { useDestructiveConfirm } from './DestructiveConfirm';
import {
  CollapsedSessionHeader,
  EXPANDED_SESSION_CLASS,
  SESSION_ARTICLE_CLASS,
  SESSION_CONTENT_CLASS,
  SessionNameInput,
  sessionHeaderHeightStyle,
} from './sessionCardParts';
import { useMeasuredHeight } from './useMeasuredHeight';
import { actionsTriggerIn, usePendingFocus } from './usePendingFocus';
import { DropZone, LIBRARY_EXERCISE, type DraggedItem } from './sessionDnd';

type CardioSessionCardProps = {
  cardio: CardioSession;
  expanded: boolean;
  articleRef: Ref<HTMLElement>;
  library: readonly Exercise[];
  onExpand: () => void;
  onChange: (cardio: CardioSession) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
};

function acceptsCardioExercise(dragged: DraggedItem): boolean {
  return dragged.kind === LIBRARY_EXERCISE && dragged.item.exercise.type === 'cardio';
}

function PresetRow({ onChoose }: { onChoose: (kind: CardioPresetKind) => void }) {
  const labelId = useId();
  return (
    <div className="grid gap-2 rounded-control border border-border-subtle bg-surface-subtle p-3">
      <p id={labelId} className={LABEL_CLASS}>
        Start from
      </p>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-x-2 gap-y-6">
        {CARDIO_PRESET_KINDS.map(kind => (
          <Button key={kind} variant="outline" size="xs" corner="pill" onClick={() => onChoose(kind)}>
            {CARDIO_PRESET_NAMES[kind]}
          </Button>
        ))}
      </div>
    </div>
  );
}

type AddSegmentMenuProps = { sessionName: string; triggerRef: Ref<HTMLButtonElement>; onAdd: (kind: SegmentKind) => void };

function AddSegmentMenu({ sessionName, triggerRef, onAdd }: AddSegmentMenuProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <IconActionButton ref={triggerRef} icon={Plus} label={`Add segment to ${sessionName}`} hint="Add segment" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {SEGMENT_KINDS.map(kind => (
          <DropdownMenuItem key={kind} onSelect={() => onAdd(kind)}>
            {SEGMENT_KIND_LABELS[kind]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CardioSessionCard({ cardio, expanded, articleRef, library, onExpand, onChange, onOpenLibrary }: CardioSessionCardProps) {
  const headingId = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const focusLater = usePendingFocus();
  const expand = () => {
    focusLater(() => nameField.current);
    onExpand();
  };
  const header = useMeasuredHeight();
  const confirm = useDestructiveConfirm();
  const announce = useEditorAnnouncer();
  const edits = cardioEdits(cardio, inLibraryOrder(library));
  const { segments } = cardio;
  const addSegmentTrigger = useRef<HTMLButtonElement>(null);
  const focusSegment = (segmentId: string) => focusLater(() => actionsTriggerIn(`[data-segment-id="${segmentId}"]`));
  const segmentFocus: SegmentFocus = {
    onSegment: focusSegment,
    onRemoved: segmentId => {
      const index = segments.findIndex(segment => segment.id === segmentId);
      const neighbour = segments[index + 1] ?? segments[index - 1];
      if (neighbour) focusSegment(neighbour.id);
      else focusLater(() => addSegmentTrigger.current);
    },
  };

  function applyPreset(kind: CardioPresetKind) {
    const preset = edits.applyPreset(kind);
    onChange(preset);
    focusSegment(preset.segments[0].id);
    announce(`${CARDIO_PRESET_NAMES[kind]} added, ${counted(preset.segments.length, 'segment')}`);
  }

  function addSegment(kind: SegmentKind) {
    onChange(edits.addSegment(kind));
    announce(`${SEGMENT_KIND_LABELS[kind]} segment added`);
  }

  function clear() {
    confirm.request({
      title: `Clear ${cardio.name}?`,
      confirmLabel: 'Clear segments',
      lines: [`${cardio.name} · ${counted(segments.length, 'segment')}`],
      apply: () => {
        onChange({ ...cardio, segments: [] });
        announce(`${cardio.name} cleared`);
      },
    });
  }

  if (!expanded) {
    return (
      <article ref={articleRef} aria-labelledby={headingId} className={SESSION_ARTICLE_CLASS}>
        <CollapsedSessionHeader headingId={headingId} name={cardio.name} summary={cardioSummary(cardio)} onExpand={expand} />
      </article>
    );
  }

  return (
    <article ref={articleRef} aria-labelledby={headingId} className={cn(SESSION_ARTICLE_CLASS, EXPANDED_SESSION_CLASS)} style={sessionHeaderHeightStyle(header.height)}>
      <header ref={header.measureRef} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-t-card border-b border-border-subtle bg-card px-3 py-2">
        <h3 id={headingId} className="sr-only">
          {cardio.name}
        </h3>
        <Badge tone="training-recovery">Cardio</Badge>
        <SessionNameInput value={cardio.name} inputRef={nameField} onChange={name => onChange({ ...cardio, name })} />
        {segments.length > 0 && <p className="text-sm text-text-secondary tabular-nums">{`${cardioMinutes(cardio)} min`}</p>}
        <RowActionsMenu
          label={`${cardio.name} actions`}
          size="xs"
          actions={[
            { name: 'rename', label: 'Rename', icon: PencilLine, onSelect: () => nameField.current?.select() },
            { name: 'clear', label: 'Clear segments', icon: Eraser, tone: 'destructive', disabled: segments.length === 0, onSelect: clear },
          ]}
        />
      </header>
      <DropZone
        rules={{ sessionId: cardio.id, onDrop: dragged => dragged.kind === LIBRARY_EXERCISE && onChange(edits.addSteady(dragged.item.exercise.id)) }}
        accepts={acceptsCardioExercise}
        className={cn('grid grid-cols-[minmax(0,1fr)] gap-3 rounded-b-card p-3 sm:p-4', SESSION_CONTENT_CLASS)}
        tone="inset"
      >
        <div className="flex items-center justify-between gap-3">
          <h4 className={EYEBROW_CLASS}>Segments</h4>
          <AddSegmentMenu sessionName={cardio.name} triggerRef={addSegmentTrigger} onAdd={addSegment} />
        </div>
        {segments.length === 0 && <PresetRow onChoose={applyPreset} />}
        {segments.length > 0 && (
          <ol aria-label="Segments" className="grid grid-cols-[minmax(0,1fr)] gap-2">
            {segments.map((segment, index) => (
              <li key={segment.id}>
                <CardioSegmentCard
                  cardioId={cardio.id}
                  segment={segment}
                  position={index + 1}
                  count={segments.length}
                  library={library}
                  edits={edits}
                  focus={segmentFocus}
                  onChange={onChange}
                  onReplaceExercise={() => onOpenLibrary({ kind: 'cardio-exercise', sessionId: cardio.id, segmentId: segment.id })}
                  onAddRoundsItem={() => onOpenLibrary({ kind: 'rounds-item', sessionId: cardio.id, segmentId: segment.id })}
                />
              </li>
            ))}
          </ol>
        )}
      </DropZone>
      {confirm.dialog}
    </article>
  );
}
