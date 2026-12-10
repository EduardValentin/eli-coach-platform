import { Plus } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { useDrag, useDragLayer, useDrop } from "react-dnd";

import { cn } from "~/shared/design-system/lib";
import { Button } from "~/shared/design-system/primitives";

import type {
  LibraryExercise,
  LibraryPick,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { DragPreview, InsertionLine } from "./dnd-parts";

export const LIBRARY_EXERCISE = "LIBRARY_EXERCISE";
export const PLAN_ROW = "PLAN_ROW";
const CARDIO_SEGMENT = "CARDIO_SEGMENT";

export type LibraryItem = { exercise: LibraryExercise };
export type PlanRowItem = { sessionId: string; rowId: string; label: string };
export type CardioSegmentItem = {
  cardioId: string;
  segmentId: string;
  label: string;
};

/** Whether a library exercise dropped on a cardio session or one of its segments is taken, and what taking it does to the block. */
export type LibraryDrops = {
  accepts: (pick: LibraryPick) => boolean;
  apply: (pick: LibraryPick) => void;
};
export type DraggedItem =
  | { kind: typeof LIBRARY_EXERCISE; item: LibraryItem }
  | { kind: typeof PLAN_ROW; item: PlanRowItem }
  | { kind: typeof CARDIO_SEGMENT; item: CardioSegmentItem };

/** What a session, a warm-up or a cool-down can take: never a segment. */
export type SessionDraggedItem = Exclude<
  DraggedItem,
  { kind: typeof CARDIO_SEGMENT }
>;

export type SessionDropRules = {
  sessionId: string;
  onDrop: (dragged: SessionDraggedItem) => void;
};

type DropState = {
  isOver: boolean;
  canDrop: boolean;
  itemType: string | symbol | null;
};

function draggedFrom(
  type: string | symbol | null,
  item: unknown,
): DraggedItem | null {
  switch (type) {
    case LIBRARY_EXERCISE:
      return { kind: LIBRARY_EXERCISE, item: item as LibraryItem };
    case PLAN_ROW:
      return { kind: PLAN_ROW, item: item as PlanRowItem };
    case CARDIO_SEGMENT:
      return { kind: CARDIO_SEGMENT, item: item as CardioSegmentItem };
    default:
      return null;
  }
}

function sessionDraggedFrom(
  type: string | symbol | null,
  item: unknown,
): SessionDraggedItem | null {
  const dragged = draggedFrom(type, item);

  return dragged === null || dragged.kind === CARDIO_SEGMENT ? null : dragged;
}

export function acceptsIntoSession(
  dragged: SessionDraggedItem,
  sessionId: string,
): boolean {
  if (dragged.kind === PLAN_ROW) return dragged.item.sessionId === sessionId;

  return dragged.item.exercise.type === "resistance";
}

export function useSessionDrop(
  { sessionId, onDrop }: SessionDropRules,
  accepts = acceptsIntoSession,
) {
  return useDrop<LibraryItem | PlanRowItem, void, DropState>(
    () => ({
      accept: [LIBRARY_EXERCISE, PLAN_ROW],
      canDrop: (item, monitor) => {
        const dragged = sessionDraggedFrom(monitor.getItemType(), item);

        return dragged !== null && accepts(dragged, sessionId);
      },
      drop: (item, monitor) => {
        if (monitor.didDrop()) return;
        const dragged = sessionDraggedFrom(monitor.getItemType(), item);
        if (dragged !== null) onDrop(dragged);
      },
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }),
        canDrop: monitor.canDrop(),
        itemType: monitor.getItemType(),
      }),
    }),
    [sessionId, onDrop, accepts],
  );
}

export function DropSeparator({ rules }: { rules: SessionDropRules }) {
  const [{ isOver, canDrop }, drop] = useSessionDrop(rules);

  return (
    <div
      aria-hidden="true"
      className={cn("relative", { "py-2": canDrop, "py-1": !canDrop })}
      ref={drop as unknown as Ref<HTMLDivElement>}
    >
      <InsertionLine canDrop={canDrop} isOver={isOver} />
    </div>
  );
}

type EmptyTargetCue = "over" | "ready" | undefined;

function emptyTargetCue({
  isOver,
  canDrop,
}: {
  isOver: boolean;
  canDrop: boolean;
}): EmptyTargetCue {
  if (!canDrop) return undefined;

  return isOver ? "over" : "ready";
}

type EmptyDropTargetProps = {
  rules: SessionDropRules;
  place: string;
  onAdd: () => void;
};

export function EmptyDropTarget({ rules, place, onAdd }: EmptyDropTargetProps) {
  const [state, drop] = useSessionDrop(rules);
  const cue = emptyTargetCue(state);

  return (
    <div ref={drop as unknown as Ref<HTMLDivElement>}>
      <Button
        data-drop={cue}
        data-slot-add=""
        onClick={onAdd}
        size="md"
        variant="drop"
      >
        <Plus aria-hidden="true" />
        {cue === "over" ? "Release to add" : "Add or drop an exercise"}
        <span className="sr-only">{` in ${place}`}</span>
      </Button>
    </div>
  );
}

type DropZoneTone = "ring" | "inset" | "fill";

const DROP_ZONE_ACTIVE_CLASS: Record<DropZoneTone, string> = {
  ring: "ring-2 ring-primary/40",
  inset: "ring-2 ring-inset ring-primary/40",
  fill: "bg-primary-soft",
};

type DropZoneProps = {
  rules: SessionDropRules;
  accepts?: typeof acceptsIntoSession;
  className?: string;
  tone?: DropZoneTone;
  parityRoot?: string;
  children: ReactNode;
};

export function DropZone({
  rules,
  accepts,
  className,
  tone = "ring",
  parityRoot,
  children,
}: DropZoneProps) {
  const [{ isOver, canDrop }, drop] = useSessionDrop(rules, accepts);

  return (
    <div
      className={cn(className, {
        [DROP_ZONE_ACTIVE_CLASS[tone]]: isOver && canDrop,
      })}
      data-parity-root={parityRoot}
      ref={drop as unknown as Ref<HTMLDivElement>}
    >
      {children}
    </div>
  );
}

/** What an accepted drag held over a segment is: another segment to move here, or a library exercise. */
export type SegmentHold = "segment" | "exercise" | null;

type SegmentDropRules = {
  segment: Omit<CardioSegmentItem, "label">;
  acceptsExercise: (exercise: LibraryExercise) => boolean;
  onMoveHere: (movedSegmentId: string) => void;
  onExercise: (exercise: LibraryExercise) => void;
};

type SegmentDropState = {
  isOver: boolean;
  canDrop: boolean;
  hold: SegmentHold;
};

export function useSegmentDrag(item: CardioSegmentItem) {
  const [{ isDragging }, drag] = useDrag<
    CardioSegmentItem,
    void,
    { isDragging: boolean }
  >(
    () => ({
      type: CARDIO_SEGMENT,
      item,
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [item.cardioId, item.segmentId, item.label],
  );

  return { isDragging, handleRef: drag as unknown as Ref<HTMLSpanElement> };
}

/** A segment takes another segment of its own cardio session, and a library exercise when its caller accepts it. */
export function useSegmentDrop({
  segment,
  acceptsExercise,
  onMoveHere,
  onExercise,
}: SegmentDropRules) {
  const [{ isOver, canDrop, hold }, drop] = useDrop<
    CardioSegmentItem | LibraryItem,
    void,
    SegmentDropState
  >({
    accept: [CARDIO_SEGMENT, LIBRARY_EXERCISE],
    canDrop: (item, monitor) => {
      const dragged = draggedFrom(monitor.getItemType(), item);
      switch (dragged?.kind) {
        case CARDIO_SEGMENT:
          return (
            dragged.item.cardioId === segment.cardioId &&
            dragged.item.segmentId !== segment.segmentId
          );
        case LIBRARY_EXERCISE:
          return acceptsExercise(dragged.item.exercise);
        default:
          return false;
      }
    },
    drop: (item, monitor) => {
      if (monitor.didDrop()) return;
      const dragged = draggedFrom(monitor.getItemType(), item);
      switch (dragged?.kind) {
        case CARDIO_SEGMENT:
          onMoveHere(dragged.item.segmentId);
          break;
        case LIBRARY_EXERCISE:
          onExercise(dragged.item.exercise);
          break;
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver({ shallow: true }),
      canDrop: monitor.canDrop(),
      hold:
        draggedFrom(monitor.getItemType(), monitor.getItem())?.kind ===
        CARDIO_SEGMENT
          ? "segment"
          : "exercise",
    }),
  });

  return {
    held: isOver && canDrop ? hold : null,
    dropRef: drop as unknown as Ref<HTMLElement>,
  };
}

function dragLabel(type: string | symbol | null, item: unknown): string | null {
  const dragged = draggedFrom(type, item);
  switch (dragged?.kind) {
    case LIBRARY_EXERCISE:
      return dragged.item.exercise.name;
    case PLAN_ROW:
    case CARDIO_SEGMENT:
      return dragged.item.label;
    default:
      return null;
  }
}

export function SessionDragLayer() {
  const { item, type, offset } = useDragLayer((monitor) => ({
    item: monitor.getItem() as unknown,
    type: monitor.getItemType(),
    offset: monitor.getSourceClientOffset(),
  }));
  if (!item || !offset) return null;
  const label = dragLabel(type, item);
  if (label === null) return null;

  return <DragPreview label={label} offset={offset} />;
}
