import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  CornerDownRight,
  Link2,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useState, type ReactNode, type Ref } from "react";
import { useDrag } from "react-dnd";

import { cn, LABEL_CLASS } from "~/shared/design-system/lib";
import {
  Button,
  RowActionsMenu,
  type RowMenuAction,
} from "~/shared/design-system/primitives";

import {
  ProgramProgression,
  SessionEditing,
  SINGLE_UNIT_SLOTS,
  type ExerciseRow,
  type LibraryExercise,
  type Session,
  type Slot,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ExerciseNameButton } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-name-button";
import { PositionBadge } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/position-badge";
import {
  exerciseNameOf,
  formatRest,
  musclesAndEquipmentText,
  repsSuffix,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import {
  rowTargets,
  weekRangeTargets,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/targets";
import { TargetsSummary } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/targets-summary";
import {
  DisclosureContent,
  DisclosureTrigger,
  TextDisclosureGroup,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-disclosure";

import { rowExerciseDetail } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/session-exercise-details";

import { progressionContextOf, type BlockSchedule } from "./block-schedule";
import {
  DragHandle,
  DRAGGABLE_CARD_CLASS,
  draggableCardState,
  DropOverlay,
} from "./dnd-parts";
import { useEditorAnnouncer } from "./editor-announcer";
import { ExerciseRowDetails } from "./exercise-row-details";
import { parseRest, REST_PROBLEM } from "./row-fields";
import { RowTextField } from "./row-text-field";
import {
  acceptsIntoSession,
  LIBRARY_EXERCISE,
  PLAN_ROW,
  useSessionDrop,
  type SessionDraggedItem,
  type PlanRowItem,
} from "./session-dnd";
import { SetGrid } from "./set-grid";
import { FIRST_WEEK } from "./weekly-sets";

export type SlotTarget = { slot: Slot; label: string };
export type RowFocus = {
  onRow: (rowId: string) => void;
  onSlotAdd: () => void;
};

type ExerciseCardProps = {
  session: Session;
  row: ExerciseRow;
  exercise: LibraryExercise | undefined;
  libraryExercises: readonly LibraryExercise[];
  editing: SessionEditing;
  slots: readonly SlotTarget[];
  focus: RowFocus;
  schedule: BlockSchedule;
  onChange: (session: Session) => void;
  onAddSubstitution: (rowId: string) => void;
};

type MenuContext = Pick<
  ExerciseCardProps,
  | "session"
  | "row"
  | "libraryExercises"
  | "editing"
  | "slots"
  | "focus"
  | "onChange"
> & {
  name: string;
  announce: (message: string) => void;
  onRowReset: () => void;
};

function groupingActions({
  session,
  row,
  libraryExercises,
  editing,
  focus,
  onChange,
  name,
  announce,
}: MenuContext): RowMenuAction[] {
  if (SINGLE_UNIT_SLOTS.includes(row.slot)) return [];
  const { rows } = session;
  const next = rows[rows.findIndex((other) => other.id === row.id) + 1];
  const nextName = exerciseNameOf(
    libraryExercises.find((item) => item.id === next?.exerciseId),
  );

  return [
    {
      name: "superset",
      label: "Superset with next",
      icon: Link2,
      disabled: !editing.canSupersetWithNext(session, row.id),
      onSelect: () => {
        onChange(editing.supersetWithNext(session, row.id));
        focus.onRow(row.id);
        announce(`${name} and ${nextName} grouped as a superset`);
      },
    },
  ];
}

function moveToSlotActions({
  session,
  row,
  editing,
  slots,
  focus,
  onChange,
  name,
  announce,
}: MenuContext): RowMenuAction[] {
  const canTakeRow = (target: SlotTarget) =>
    target.slot !== row.slot &&
    !(
      SINGLE_UNIT_SLOTS.includes(target.slot) &&
      session.rows.some((other) => other.slot === target.slot)
    );

  return slots.filter(canTakeRow).map((target) => ({
    name: `move-to-${target.slot}`,
    label: `Move to ${target.slot} · ${target.label}`,
    icon: CornerDownRight,
    onSelect: () => {
      onChange(editing.move(session, row.id, { slot: target.slot }));
      focus.onRow(row.id);
      announce(`${name} moved to ${target.slot} · ${target.label}`);
    },
  }));
}

function menuActions(context: MenuContext): RowMenuAction[] {
  const { session, row, editing, focus, onChange, name, announce, onRowReset } =
    context;
  const slotRows = session.rows.filter((other) => other.slot === row.slot);
  const index = slotRows.findIndex((other) => other.id === row.id);
  const move = (direction: "up" | "down") => {
    onChange(
      direction === "up"
        ? editing.moveUp(session, row.id)
        : editing.moveDown(session, row.id),
    );
    focus.onRow(row.id);
    announce(`${name} moved ${direction}`);
  };
  const remove = () => {
    const neighbour = slotRows[index + 1] ?? slotRows[index - 1];
    onChange(editing.remove(session, row.id));
    if (neighbour) focus.onRow(neighbour.id);
    else focus.onSlotAdd();
    announce(`${name} removed`);
  };
  const reset = () => {
    onChange(editing.reset(session, row.id));
    onRowReset();
    focus.onRow(row.id);
    announce(`${name} reset to block defaults`);
  };

  return [
    {
      name: "up",
      label: "Move up",
      icon: ArrowUp,
      disabled: index === 0,
      onSelect: () => move("up"),
    },
    {
      name: "down",
      label: "Move down",
      icon: ArrowDown,
      disabled: index === slotRows.length - 1,
      onSelect: () => move("down"),
    },
    ...moveToSlotActions(context),
    ...groupingActions(context),
    {
      name: "reset",
      label: "Reset to block defaults",
      icon: RotateCcw,
      onSelect: reset,
    },
    {
      name: "remove",
      label: "Remove",
      icon: Trash2,
      tone: "destructive",
      onSelect: remove,
    },
  ];
}

function dropHint(row: ExerciseRow, itemType: string | symbol | null): string {
  if (!SINGLE_UNIT_SLOTS.includes(row.slot)) return "Superset";

  return itemType === PLAN_ROW ? "Swap" : "Add to the next group";
}

const CARD_GRID_CLASS = cn(
  "grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 px-3",
  '[grid-template-areas:"handle_info_menu"_"._stats_stats"_"._toggles_toggles"_"panel_panel_panel"]',
  "sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]",
  'sm:[grid-template-areas:"handle_info_toggles_menu"_"._stats_stats_stats"_"panel_panel_panel_panel"]',
);

type PanelName = "sets" | "details";
type CardPanel = { name: PanelName; label: string; content: ReactNode };
type PanelTriggersProps = {
  panels: readonly CardPanel[];
  exerciseName: string;
};

function PanelTriggers({ panels, exerciseName }: PanelTriggersProps) {
  return (
    <div className="mt-2 mb-3 flex flex-wrap gap-x-2 gap-y-4 [grid-area:toggles] sm:mt-3 sm:mb-0">
      {panels.map((panel) => (
        <DisclosureTrigger key={panel.name} value={panel.name}>
          <Button
            data-panel-trigger={panel.name}
            size="xs"
            variant="disclosure"
          >
            {panel.label}
            <span className="sr-only">{` for ${exerciseName}`}</span>
            <ChevronDown aria-hidden="true" className="size-4" />
          </Button>
        </DisclosureTrigger>
      ))}
    </div>
  );
}

function OpenPanel({ panels }: Pick<PanelTriggersProps, "panels">) {
  return panels.map((panel) => (
    <DisclosureContent key={panel.name} value={panel.name}>
      <div
        className="-mx-3 grid grid-cols-[minmax(0,1fr)] gap-4 rounded-b-[calc(var(--radius-control)-1px)] border-t border-border-subtle bg-surface-subtle px-3 py-4 [grid-area:panel]"
        data-panel={panel.name}
      >
        {panel.content}
      </div>
    </DisclosureContent>
  ));
}

type RestFieldProps = {
  row: ExerciseRow;
  onChange: (row: ExerciseRow) => void;
};

function RestField({ row, onChange }: RestFieldProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border-subtle pt-3">
      <span
        aria-hidden="true"
        className={cn(LABEL_CLASS, "flex h-(--size-control-md) items-center")}
      >
        Rest between sets
      </span>
      <RowTextField
        className="w-20"
        format={formatRest}
        label="Rest between sets"
        onCommit={(seconds) =>
          onChange(SessionEditing.withField(row, "restSeconds", seconds))
        }
        parse={parseRest}
        problem={REST_PROBLEM}
        value={row.restSeconds}
      />
    </div>
  );
}

export function ExerciseCard({
  session,
  row,
  exercise,
  libraryExercises,
  editing,
  slots,
  focus,
  schedule,
  onChange,
  onAddSubstitution,
}: ExerciseCardProps) {
  const announce = useEditorAnnouncer();
  const [rowResets, setRowResets] = useState(0);
  const progressionContext = progressionContextOf(schedule, exercise);
  const firstWeek = ProgramProgression.rowAtWeek(
    row,
    FIRST_WEEK,
    progressionContext,
  );
  const position = SessionEditing.positionLabel(session, row);
  const name = exerciseNameOf(exercise);
  const facts = musclesAndEquipmentText(exercise);
  const changeRow = (next: ExerciseRow) =>
    onChange(editing.replaceRow(session, next));
  const detail = rowExerciseDetail({
    session,
    row: firstWeek,
    progression: row.progression.kind === "custom" ? row.progression.text : "",
    findExercise: (id) => libraryExercises.find((item) => item.id === id),
  });

  const [{ isDragging }, drag] = useDrag<
    PlanRowItem,
    void,
    { isDragging: boolean }
  >(
    () => ({
      type: PLAN_ROW,
      item: {
        sessionId: session.id,
        rowId: row.id,
        label: `${position} ${name}`,
      },
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [session.id, row.id, position, name],
  );

  const [{ isOver, canDrop, itemType }, drop] = useSessionDrop(
    {
      sessionId: session.id,
      onDrop: (dragged) => {
        if (dragged.kind === PLAN_ROW) {
          onChange(editing.supersetOnto(session, dragged.item.rowId, row.id));
        } else {
          onChange(editing.addOnto(session, dragged.item.exercise, row.id));
        }
      },
    },
    (dragged: SessionDraggedItem, sessionId: string) =>
      acceptsIntoSession(dragged, sessionId) &&
      !(dragged.kind === PLAN_ROW && dragged.item.rowId === row.id),
  );
  const targeted = isOver && canDrop;
  const setsPanel: CardPanel = {
    name: "sets",
    label: "Sets",
    content: (
      <>
        <SetGrid
          exercise={exercise}
          exerciseName={name}
          onChange={changeRow}
          row={row}
          rowResets={rowResets}
          schedule={schedule}
        />
        <RestField key={rowResets} onChange={changeRow} row={row} />
      </>
    ),
  };
  const detailsPanel: CardPanel = {
    name: "details",
    label: "Details",
    content: (
      <ExerciseRowDetails
        detail={detail}
        exercise={exercise}
        libraryExercises={libraryExercises}
        onAddSubstitution={() => onAddSubstitution(row.id)}
        onChange={changeRow}
        onRemoveSubstitution={(exerciseId) =>
          onChange(editing.removeSubstitution(session, row.id, exerciseId))
        }
        onSuggestSubstitutions={() =>
          onChange(editing.suggestSubstitutions(session, row.id))
        }
        row={row}
        substitutionDrop={{
          sessionId: session.id,
          onDrop: (dragged) =>
            dragged.kind === LIBRARY_EXERCISE &&
            onChange(
              editing.addSubstitution(
                session,
                row.id,
                dragged.item.exercise.id,
              ),
            ),
        }}
      />
    ),
  };
  const panels = [setsPanel, detailsPanel];
  const weekRange = weekRangeTargets(
    row,
    progressionContext,
    schedule.firstPlanWeek,
  );

  return (
    <article
      data-parity-root="ExerciseCard"
      aria-label={`${position} ${name}`}
      className={cn(
        DRAGGABLE_CARD_CLASS,
        draggableCardState({ targeted, dragging: isDragging }),
      )}
      data-row-id={row.id}
      ref={drop as unknown as Ref<HTMLElement>}
    >
      <TextDisclosureGroup>
        <div className={CARD_GRID_CLASS} data-parity="exercise-card-grid">
          <DragHandle
            className="mt-3.5 [grid-area:handle]"
            handleRef={drag as unknown as Ref<HTMLSpanElement>}
          />
          <div
            className="mt-3 grid min-w-0 gap-1 [grid-area:info]"
            data-parity="exercise-card-info"
          >
            <h5 className="flex items-center gap-2.5">
              <PositionBadge label={position} />{" "}
              <ExerciseNameButton
                detail={detail}
                exercise={exercise}
                size="compact"
                weight="medium"
              />
            </h5>
            {facts && (
              <p
                className="pl-9.5 text-sm text-text-secondary"
                data-parity="exercise-card-facts"
              >
                {facts}
              </p>
            )}
          </div>
          <TargetsSummary
            className="mt-2 ml-9.5 [grid-area:stats] sm:mb-3"
            items={[
              ...rowTargets(firstWeek, repsSuffix(exercise)),
              ...weekRange,
            ]}
            size="sm"
          />
          <PanelTriggers exerciseName={name} panels={panels} />
          <div className="mt-3 [grid-area:menu]">
            <RowActionsMenu
              actions={menuActions({
                session,
                row,
                libraryExercises,
                editing,
                slots,
                focus,
                onChange,
                name,
                announce,
                onRowReset: () => setRowResets((resets) => resets + 1),
              })}
              label={`${name} actions`}
              parityRoot="ExerciseActionsMenu"
              size="xs"
            />
          </div>
          <OpenPanel panels={panels} />
        </div>
      </TextDisclosureGroup>
      {targeted && <DropOverlay>{dropHint(row, itemType)}</DropOverlay>}
    </article>
  );
}
