import { Eraser, PencilLine, Plus } from "lucide-react";
import { useId, useRef, type Ref } from "react";

import { cn, EYEBROW_CLASS, LABEL_CLASS } from "~/shared/design-system/lib";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  RowActionsMenu,
} from "~/shared/design-system/primitives";

import {
  BlockLoss,
  CardioEditing,
  CardioPresets,
  CardioTiming,
  SEGMENT_KINDS,
  type CardioPresetKind,
  type CardioSession,
  type LibraryExercise,
  type LibraryTarget,
  type SegmentKind,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { counted } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import { SEGMENT_KIND_LABELS } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/segment-table";

import { newBuilderId } from "./builder-editing";
import { CardioSegmentCard, type SegmentFocus } from "./cardio-segment-card";
import { useDestructiveConfirm } from "./destructive-confirm";
import { useEditorAnnouncer } from "./editor-announcer";
import { IconActionButton } from "./icon-action-button";
import {
  CollapsedSessionHeader,
  EXPANDED_SESSION_CLASS,
  SESSION_ARTICLE_CLASS,
  SESSION_CONTENT_CLASS,
  SessionNameInput,
  sessionHeaderHeightStyle,
} from "./session-card-parts";
import {
  DropZone,
  LIBRARY_EXERCISE,
  type DraggedItem,
  type LibraryDrops,
} from "./session-dnd";
import { useMeasuredHeight } from "./use-measured-height";
import { actionsTriggerIn, usePendingFocus } from "./use-pending-focus";

function cardioSummary(cardio: CardioSession): string {
  return cardio.segments.length > 0
    ? `Cardio · ${CardioTiming.sessionMinutes(cardio)} min`
    : "Cardio · no segments";
}

type CollapsedCardioSessionCardProps = {
  cardio: CardioSession;
  articleRef: Ref<HTMLElement>;
  onExpand: () => void;
};

export function CollapsedCardioSessionCard({
  cardio,
  articleRef,
  onExpand,
}: CollapsedCardioSessionCardProps) {
  const headingId = useId();

  return (
    <article
      aria-labelledby={headingId}
      className={SESSION_ARTICLE_CLASS}
      data-parity-root="CardioSessionCard"
      ref={articleRef}
    >
      <CollapsedSessionHeader
        headingId={headingId}
        name={cardio.name}
        onExpand={onExpand}
        summary={cardioSummary(cardio)}
      />
    </article>
  );
}

function PresetRow({
  onChoose,
}: {
  onChoose: (kind: CardioPresetKind) => void;
}) {
  const labelId = useId();

  return (
    <div className="grid gap-2 rounded-control border border-border-subtle bg-surface-subtle p-3">
      <p className={LABEL_CLASS} id={labelId}>
        Start from
      </p>
      <div
        aria-labelledby={labelId}
        className="flex flex-wrap gap-x-2 gap-y-6"
        role="group"
      >
        {CardioPresets.KINDS.map((kind) => (
          <Button
            corner="pill"
            key={kind}
            onClick={() => onChoose(kind)}
            size="xs"
            variant="outline"
          >
            {CardioPresets.nameOf(kind)}
          </Button>
        ))}
      </div>
    </div>
  );
}

type AddSegmentMenuProps = {
  sessionName: string;
  triggerRef: Ref<HTMLButtonElement>;
  onAdd: (kind: SegmentKind) => void;
};

function AddSegmentMenu({
  sessionName,
  triggerRef,
  onAdd,
}: AddSegmentMenuProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <IconActionButton
          hint="Add segment"
          icon={Plus}
          label={`Add segment to ${sessionName}`}
          ref={triggerRef}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {SEGMENT_KINDS.map((kind) => (
          <DropdownMenuItem key={kind} onSelect={() => onAdd(kind)}>
            {SEGMENT_KIND_LABELS[kind]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type OpenCardioSessionCardProps = {
  cardio: CardioSession;
  articleRef: Ref<HTMLElement>;
  libraryExercises: readonly LibraryExercise[];
  libraryDrops: LibraryDrops;
  onChange: (cardio: CardioSession) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
};

export function OpenCardioSessionCard({
  cardio,
  articleRef,
  libraryExercises,
  libraryDrops,
  onChange,
  onOpenLibrary,
}: OpenCardioSessionCardProps) {
  const headingId = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const addSegmentTrigger = useRef<HTMLButtonElement>(null);
  const header = useMeasuredHeight();
  const confirm = useDestructiveConfirm();
  const announce = useEditorAnnouncer();
  const focusLater = usePendingFocus();
  const editing = new CardioEditing({
    newId: newBuilderId,
    libraryExercises,
  });
  const { segments } = cardio;
  const sessionPick = (exercise: LibraryExercise) => ({
    exercise,
    target: null,
    openSessionId: cardio.id,
  });
  const takesDropped = (dragged: DraggedItem) =>
    dragged.kind === LIBRARY_EXERCISE &&
    libraryDrops.accepts(sessionPick(dragged.item.exercise));

  const focusSegment = (segmentId: string) =>
    focusLater(() => actionsTriggerIn(`[data-segment-id="${segmentId}"]`));
  const segmentFocus: SegmentFocus = {
    onSegment: focusSegment,
    onRemoved: (segmentId) => {
      const index = segments.findIndex((segment) => segment.id === segmentId);
      const neighbour = segments[index + 1] ?? segments[index - 1];
      if (neighbour) focusSegment(neighbour.id);
      else focusLater(() => addSegmentTrigger.current);
    },
  };

  function applyPreset(kind: CardioPresetKind) {
    const preset = editing.applyPreset(cardio, kind);
    onChange(preset);
    focusSegment(preset.segments[0].id);
    announce(
      `${CardioPresets.nameOf(kind)} added, ${counted(preset.segments.length, "segment")}`,
    );
  }

  function addSegment(kind: SegmentKind) {
    onChange(editing.addSegment(cardio, kind));
    announce(`${SEGMENT_KIND_LABELS[kind]} segment added`);
  }

  function clear() {
    confirm.request({
      title: `Clear ${cardio.name}?`,
      confirmLabel: "Clear segments",
      lines: BlockLoss.cardioLoss(cardio),
      apply: () => {
        onChange(editing.clear(cardio));
        announce(`${cardio.name} cleared`);
      },
    });
  }

  return (
    <article
      aria-labelledby={headingId}
      className={cn(SESSION_ARTICLE_CLASS, EXPANDED_SESSION_CLASS)}
      data-parity-root="CardioSessionCard"
      ref={articleRef}
      style={sessionHeaderHeightStyle(header.height)}
    >
      <header
        className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-t-card border-b border-border-subtle bg-surface-base px-3 py-2"
        ref={header.measureRef}
      >
        <h3 className="sr-only" id={headingId}>
          {cardio.name}
        </h3>
        <Badge tone="training-recovery">Cardio</Badge>
        <SessionNameInput
          inputRef={nameField}
          onChange={(name) => onChange({ ...cardio, name })}
          value={cardio.name}
        />
        {segments.length > 0 && (
          <p className="text-sm text-text-secondary tabular-nums">{`${CardioTiming.sessionMinutes(cardio)} min`}</p>
        )}
        <RowActionsMenu
          actions={[
            {
              name: "rename",
              label: "Rename",
              icon: PencilLine,
              onSelect: () => {
                nameField.current?.focus();
                nameField.current?.select();
              },
            },
            {
              name: "clear",
              label: "Clear segments",
              icon: Eraser,
              tone: "destructive",
              disabled: segments.length === 0,
              onSelect: clear,
            },
          ]}
          label={`${cardio.name} actions`}
          size="xs"
        />
      </header>
      <DropZone
        accepts={takesDropped}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] gap-3 rounded-b-card p-3 sm:p-4",
          SESSION_CONTENT_CLASS,
        )}
        rules={{
          sessionId: cardio.id,
          onDrop: (dragged) => {
            if (dragged.kind === LIBRARY_EXERCISE) {
              libraryDrops.apply(sessionPick(dragged.item.exercise));
            }
          },
        }}
        tone="inset"
      >
        <div className="flex items-center justify-between gap-3">
          <h4 className={EYEBROW_CLASS}>Segments</h4>
          <AddSegmentMenu
            onAdd={addSegment}
            sessionName={cardio.name}
            triggerRef={addSegmentTrigger}
          />
        </div>
        {segments.length === 0 ? (
          <PresetRow onChoose={applyPreset} />
        ) : (
          <ol
            aria-label="Segments"
            className="grid grid-cols-[minmax(0,1fr)] gap-2"
          >
            {segments.map((segment, index) => (
              <li key={segment.id}>
                <CardioSegmentCard
                  cardio={cardio}
                  editing={editing}
                  focus={segmentFocus}
                  libraryDrops={libraryDrops}
                  libraryExercises={libraryExercises}
                  onChange={onChange}
                  onOpenLibrary={onOpenLibrary}
                  position={index + 1}
                  segment={segment}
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
