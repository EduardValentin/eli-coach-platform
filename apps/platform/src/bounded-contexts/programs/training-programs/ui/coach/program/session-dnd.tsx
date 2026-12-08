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
  | { kind: typeof PLAN_ROW; item: PlanRowItem };

export type SessionDropRules = {
  sessionId: string;
  onDrop: (dragged: DraggedItem) => void;
};

type DropState = {
  isOver: boolean;
  canDrop: boolean;
  itemType: string | symbol | null;
};

function draggedFrom(type: string | symbol | null, item: unknown): DraggedItem {
  return type === PLAN_ROW
    ? { kind: PLAN_ROW, item: item as PlanRowItem }
    : { kind: LIBRARY_EXERCISE, item: item as LibraryItem };
}

export function acceptsIntoSession(
  dragged: DraggedItem,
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
      canDrop: (item, monitor) =>
        accepts(draggedFrom(monitor.getItemType(), item), sessionId),
      drop: (item, monitor) => {
        if (monitor.didDrop()) return;
        onDrop(draggedFrom(monitor.getItemType(), item));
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
  >(
    () => ({
      accept: [CARDIO_SEGMENT, LIBRARY_EXERCISE],
      canDrop: (item, monitor) => {
        if (monitor.getItemType() !== CARDIO_SEGMENT) {
          return acceptsExercise((item as LibraryItem).exercise);
        }
        const moving = item as CardioSegmentItem;

        return (
          moving.cardioId === segment.cardioId &&
          moving.segmentId !== segment.segmentId
        );
      },
      drop: (item, monitor) => {
        if (monitor.didDrop()) return;
        if (monitor.getItemType() === CARDIO_SEGMENT) {
          onMoveHere((item as CardioSegmentItem).segmentId);
        } else {
          onExercise((item as LibraryItem).exercise);
        }
      },
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }),
        canDrop: monitor.canDrop(),
        hold: monitor.getItemType() === CARDIO_SEGMENT ? "segment" : "exercise",
      }),
    }),
    [
      segment.cardioId,
      segment.segmentId,
      acceptsExercise,
      onMoveHere,
      onExercise,
    ],
  );

  return {
    held: isOver && canDrop ? hold : null,
    dropRef: drop as unknown as Ref<HTMLElement>,
  };
}

type DraggedLabelItem = LibraryItem | PlanRowItem | CardioSegmentItem;

function dragLabel(
  type: string | symbol | null,
  item: DraggedLabelItem,
): string | null {
  if (type === CARDIO_SEGMENT) return (item as CardioSegmentItem).label;
  if (type !== LIBRARY_EXERCISE && type !== PLAN_ROW) return null;
  const dragged = draggedFrom(type, item);

  return dragged.kind === PLAN_ROW
    ? dragged.item.label
    : dragged.item.exercise.name;
}

export function SessionDragLayer() {
  const { item, type, offset } = useDragLayer((monitor) => ({
    item: monitor.getItem() as DraggedLabelItem | null,
    type: monitor.getItemType(),
    offset: monitor.getSourceClientOffset(),
  }));
  if (!item || !offset) return null;
  const label = dragLabel(type, item);
  if (label === null) return null;

  return <DragPreview label={label} offset={offset} />;
}
