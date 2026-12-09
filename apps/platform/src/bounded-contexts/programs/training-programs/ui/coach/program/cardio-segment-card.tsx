import { ArrowDown, ArrowUp, Plus, Repeat, Trash2 } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";

import { cn, LABEL_CLASS } from "~/shared/design-system/lib";
import {
  Button,
  ChoiceGroup,
  ChoiceOption,
  RowActionsMenu,
} from "~/shared/design-system/primitives";

import {
  BlockFilling,
  CARDIO_INTENSITIES,
  CardioTiming,
  type CardioEditing,
  type CardioIntensity,
  type CardioSegment,
  type CardioSession,
  type LibraryExercise,
  type LibraryTarget,
  type RoundsItem,
  type RoundsSegment,
  type SteadySegment,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ExerciseNameButton } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-name-button";
import { CARDIO_INTENSITY_WORDING } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/intensity-value";
import {
  counted,
  exerciseNameOf,
  formatRest,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import { SegmentHeading } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/segment-block";
import {
  NO_EXERCISES_TEXT,
  REST_BETWEEN_ROUNDS_LABEL,
  SEGMENT_KIND_LABELS,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/segment-wording";
import {
  EasyTime,
  ThenLabel,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/segment-table";
import {
  roundsItemExerciseDetail,
  steadyExerciseDetail,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/session-exercise-details";

import {
  DragHandle,
  DRAGGABLE_CARD_CLASS,
  draggableCardState,
  DropOverlay,
} from "./dnd-parts";
import { useEditorAnnouncer } from "./editor-announcer";
import { ExerciseItemList } from "./exercise-item-list";
import { IconActionButton } from "./icon-action-button";
import { LIBRARY_TARGET_CLASS, useIsLibraryTarget } from "./library-target";
import { REST_PROBLEM, parseRest } from "./row-fields";
import { CountField, RowTextField } from "./row-text-field";
import {
  useSegmentDrag,
  useSegmentDrop,
  type LibraryDrops,
  type SegmentHold,
} from "./session-dnd";

/** Where focus goes after a segment moves or leaves; the cardio session knows its other segments and its add control. */
export type SegmentFocus = {
  onSegment: (segmentId: string) => void;
  onRemoved: (segmentId: string) => void;
};

type CardioSegmentCardProps = {
  cardio: CardioSession;
  segment: CardioSegment;
  position: number;
  editing: CardioEditing;
  libraryExercises: readonly LibraryExercise[];
  libraryDrops: LibraryDrops;
  focus: SegmentFocus;
  onChange: (cardio: CardioSession) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
};

type ItemMeasure = "reps" | "seconds";

const EASY_LABEL = "Easy after each exercise";
const KIND_CLASS = "text-sm font-semibold text-text-primary";
const DETAIL_CLASS =
  "min-w-0 text-sm font-normal text-text-secondary tabular-nums";

const INTENSITY_OPTIONS = CARDIO_INTENSITIES.map((value) => ({
  value,
  label: CARDIO_INTENSITY_WORDING[value].word,
}));

const MEASURE_OPTIONS: { value: ItemMeasure; label: string }[] = [
  { value: "reps", label: "Reps" },
  { value: "seconds", label: "Sec" },
];

const HOLD_CUE: Record<CardioSegment["kind"], string> = {
  steady: "Replace",
  rounds: "Add to the intervals",
};

function holdCue(hold: SegmentHold, segment: CardioSegment): string | null {
  if (hold === "segment") return "Move here";

  return hold === "exercise" ? HOLD_CUE[segment.kind] : null;
}

function libraryTargetOf(
  cardio: CardioSession,
  segment: CardioSegment,
): LibraryTarget {
  return {
    kind: segment.kind === "rounds" ? "rounds-item" : "cardio-exercise",
    sessionId: cardio.id,
    segmentId: segment.id,
  };
}

function measuredItem(
  item: RoundsItem,
  measure: ItemMeasure,
  amount: number,
): RoundsItem {
  const base = { id: item.id, exerciseId: item.exerciseId };

  return measure === "seconds"
    ? { ...base, workSeconds: amount }
    : { ...base, reps: amount };
}

type LabelledFieldProps = {
  label: string;
  labelId?: string;
  children: ReactNode;
};

function LabelledField({ label, labelId, children }: LabelledFieldProps) {
  return (
    <div className="grid content-start gap-1">
      <span
        aria-hidden={labelId === undefined ? "true" : undefined}
        className={LABEL_CLASS}
        id={labelId}
      >
        {label}
      </span>
      {children}
    </div>
  );
}

type NumberFieldProps = {
  label: string;
  value: number;
  onCommit: (value: number) => void;
};

function NumberField({ label, value, onCommit }: NumberFieldProps) {
  return (
    <LabelledField label={label}>
      <CountField
        className="w-20"
        label={label}
        onCommit={onCommit}
        value={value}
      />
    </LabelledField>
  );
}

type RestFieldProps = {
  label: string;
  seconds: number;
  onCommit: (seconds: number) => void;
};

function RestField({ label, seconds, onCommit }: RestFieldProps) {
  return (
    <LabelledField label={label}>
      <RowTextField
        className="w-20"
        format={formatRest}
        label={label}
        onCommit={onCommit}
        parse={parseRest}
        problem={REST_PROBLEM}
        value={seconds}
      />
    </LabelledField>
  );
}

type IntensityFieldProps = {
  value: CardioIntensity;
  onChange: (value: CardioIntensity) => void;
};

function IntensityField({ value, onChange }: IntensityFieldProps) {
  const labelId = useId();

  return (
    <LabelledField label="Intensity" labelId={labelId}>
      <div className="w-fit max-w-full">
        <ChoiceGroup
          aria-labelledby={labelId}
          onValueChange={(next) => onChange(next as CardioIntensity)}
          value={value}
        >
          {INTENSITY_OPTIONS.map((option) => (
            <ChoiceOption key={option.value} value={option.value}>
              {option.label}
            </ChoiceOption>
          ))}
        </ChoiceGroup>
      </div>
    </LabelledField>
  );
}

function EasyStep({ time }: { time: string }) {
  return (
    <p className="flex min-h-10 items-center gap-3">
      <span className="flex-1">
        <ThenLabel />
      </span>
      <span className="text-sm font-semibold text-text-primary tabular-nums">
        <EasyTime time={time} />
      </span>
    </p>
  );
}

type RoundsItemFieldsProps = {
  item: RoundsItem;
  name: string;
  onItem: (item: RoundsItem) => void;
};

function RoundsItemFields({ item, name, onItem }: RoundsItemFieldsProps) {
  const measure: ItemMeasure =
    item.workSeconds === undefined ? "reps" : "seconds";
  const amount = item.workSeconds ?? item.reps ?? 0;

  return (
    <>
      <CountField
        className="w-16"
        label={`${name} ${measure}`}
        onCommit={(next) => onItem(measuredItem(item, measure, next))}
        value={amount}
      />
      <div className="w-fit shrink-0">
        <ChoiceGroup
          aria-label={`${name} measured in`}
          onValueChange={(next) =>
            onItem(measuredItem(item, next as ItemMeasure, amount))
          }
          value={measure}
        >
          {MEASURE_OPTIONS.map((option) => (
            <ChoiceOption key={option.value} value={option.value}>
              {option.label}
            </ChoiceOption>
          ))}
        </ChoiceGroup>
      </div>
    </>
  );
}

type FieldsProps<Segment extends CardioSegment> = Pick<
  CardioSegmentCardProps,
  "cardio" | "editing" | "onChange"
> & { segment: Segment };

type RoundsFieldsProps = FieldsProps<RoundsSegment> &
  Pick<CardioSegmentCardProps, "position" | "libraryExercises"> & {
    onAddItem: () => void;
  };

function RoundsFields({
  cardio,
  segment,
  position,
  editing,
  libraryExercises,
  onChange,
  onAddItem,
}: RoundsFieldsProps) {
  const addButton = useRef<HTMLButtonElement>(null);
  const changeSegment = (next: RoundsSegment) =>
    onChange(editing.changeSegment(cardio, next));
  const changeItem = (item: RoundsItem) =>
    onChange(editing.changeRoundsItem(cardio, segment.id, item));
  const { items } = segment;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <fieldset className="flex min-w-0 flex-wrap items-start gap-x-4 gap-y-3">
        <legend className="sr-only">Interval settings</legend>
        <NumberField
          label="Rounds"
          onCommit={(rounds) => changeSegment({ ...segment, rounds })}
          value={segment.rounds}
        />
        <IntensityField
          onChange={(intensity) => changeSegment({ ...segment, intensity })}
          value={segment.intensity}
        />
        {items.length > 0 && (
          <RestField
            label={EASY_LABEL}
            onCommit={(easySeconds) =>
              changeSegment({ ...segment, easySeconds })
            }
            seconds={segment.easySeconds}
          />
        )}
        <RestField
          label={REST_BETWEEN_ROUNDS_LABEL}
          onCommit={(restBetweenRoundsSeconds) =>
            changeSegment({ ...segment, restBetweenRoundsSeconds })
          }
          seconds={segment.restBetweenRoundsSeconds}
        />
      </fieldset>
      <div className="flex items-center justify-between gap-3">
        <span className={LABEL_CLASS}>Exercises</span>
        <IconActionButton
          hint="Add exercise"
          icon={Plus}
          label="Add exercise to the intervals"
          onClick={onAddItem}
          ref={addButton}
        />
      </div>
      <ExerciseItemList
        actions={{
          onMoveUp: (itemId) =>
            onChange(editing.moveRoundsItemUp(cardio, segment.id, itemId)),
          onMoveDown: (itemId) =>
            onChange(editing.moveRoundsItemDown(cardio, segment.id, itemId)),
          onRemove: (itemId) =>
            onChange(editing.removeRoundsItem(cardio, segment.id, itemId)),
        }}
        after={() =>
          segment.easySeconds > 0 && (
            <EasyStep time={formatRest(segment.easySeconds)} />
          )
        }
        detailFor={(item, exercise) =>
          roundsItemExerciseDetail(segment, item, exercise)
        }
        emptyFocus={addButton}
        emptyText={
          BlockFilling.segmentNamesNoExercise(segment)
            ? NO_EXERCISES_TEXT
            : undefined
        }
        frame="bracket"
        items={items}
        label="Interval exercises"
        libraryExercises={libraryExercises}
        place={`segment ${position}`}
      >
        {(item, name) => (
          <RoundsItemFields item={item} name={name} onItem={changeItem} />
        )}
      </ExerciseItemList>
    </div>
  );
}

function SteadyFields({
  cardio,
  segment,
  editing,
  onChange,
}: FieldsProps<SteadySegment>) {
  const changeSegment = (next: SteadySegment) =>
    onChange(editing.changeSegment(cardio, next));

  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
      <NumberField
        label="Minutes"
        onCommit={(minutes) => changeSegment({ ...segment, minutes })}
        value={segment.minutes}
      />
      <IntensityField
        onChange={(intensity) => changeSegment({ ...segment, intensity })}
        value={segment.intensity}
      />
    </div>
  );
}

type ReplaceExerciseProps = {
  segment: SteadySegment;
  exercise: LibraryExercise | undefined;
  onReplace: () => void;
};

function ReplaceExercise({
  segment,
  exercise,
  onReplace,
}: ReplaceExerciseProps) {
  if (BlockFilling.segmentNamesNoExercise(segment)) {
    return (
      <Button onClick={onReplace} size="xs" variant="outline">
        <Repeat aria-hidden="true" className="size-4" />
        Choose exercise
      </Button>
    );
  }

  return (
    <IconActionButton
      hint="Replace exercise"
      icon={Repeat}
      label={`Replace ${exerciseNameOf(exercise)}`}
      onClick={onReplace}
    />
  );
}

type SteadyExerciseProps = {
  segment: SteadySegment;
  exercise: LibraryExercise | undefined;
  position: number;
};

function SteadyExercise({ segment, exercise, position }: SteadyExerciseProps) {
  if (BlockFilling.segmentNamesNoExercise(segment)) {
    return (
      <span className={cn(DETAIL_CLASS, "font-medium text-text-primary")}>
        No exercise yet
      </span>
    );
  }

  return (
    <ExerciseNameButton
      detail={steadyExerciseDetail(segment, exercise)}
      exercise={exercise}
      place={`segment ${position}`}
      size="compact"
      weight="medium"
    />
  );
}

type SegmentTitleProps = {
  segment: CardioSegment;
  position: number;
  headingId: string;
  libraryExercises: readonly LibraryExercise[];
  onReplaceExercise: () => void;
};

function SegmentTitle({
  segment,
  position,
  headingId,
  libraryExercises,
  onReplaceExercise,
}: SegmentTitleProps) {
  const kind = (
    <span className={KIND_CLASS}>{SEGMENT_KIND_LABELS[segment.kind]}</span>
  );
  if (segment.kind === "rounds") {
    return (
      <SegmentHeading id={headingId} level="h5" number={position}>
        {kind}
        <span
          className={DETAIL_CLASS}
        >{`${counted(segment.rounds, "round")} · ${CardioTiming.segmentMinutes(segment)} min`}</span>
      </SegmentHeading>
    );
  }
  const exercise = libraryExercises.find(
    (other) => other.id === segment.exerciseId,
  );

  return (
    <SegmentHeading
      action={
        <ReplaceExercise
          exercise={exercise}
          onReplace={onReplaceExercise}
          segment={segment}
        />
      }
      id={headingId}
      level="h5"
      number={position}
    >
      {kind}
      <SteadyExercise
        exercise={exercise}
        position={position}
        segment={segment}
      />
    </SegmentHeading>
  );
}

export function CardioSegmentCard({
  cardio,
  segment,
  position,
  editing,
  libraryExercises,
  libraryDrops,
  focus,
  onChange,
  onOpenLibrary,
}: CardioSegmentCardProps) {
  const headingId = useId();
  const announce = useEditorAnnouncer();
  const kindLabel = SEGMENT_KIND_LABELS[segment.kind];
  const label = `${position}. ${kindLabel}`;
  const target = libraryTargetOf(cardio, segment);
  const pickOf = (exercise: LibraryExercise) => ({
    exercise,
    target,
    openSessionId: undefined,
  });
  const { isDragging, handleRef } = useSegmentDrag({
    cardioId: cardio.id,
    segmentId: segment.id,
    label,
  });
  const { held, dropRef } = useSegmentDrop({
    segment: { cardioId: cardio.id, segmentId: segment.id },
    acceptsExercise: (exercise) => libraryDrops.accepts(pickOf(exercise)),
    onExercise: (exercise) => libraryDrops.apply(pickOf(exercise)),
    onMoveHere: (movedSegmentId) =>
      onChange(editing.moveBefore(cardio, movedSegmentId, segment.id)),
  });
  const cue = holdCue(held, segment);
  const filling = useIsLibraryTarget(target);
  const openLibrary = () => onOpenLibrary(target);

  function move(direction: "up" | "down") {
    onChange(
      direction === "up"
        ? editing.moveUp(cardio, segment.id)
        : editing.moveDown(cardio, segment.id),
    );
    focus.onSegment(segment.id);
    announce(`${kindLabel} segment moved ${direction}`);
  }

  function remove() {
    onChange(editing.remove(cardio, segment.id));
    focus.onRemoved(segment.id);
    announce(`${kindLabel} segment removed`);
  }

  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        DRAGGABLE_CARD_CLASS,
        "grid grid-cols-[minmax(0,1fr)] gap-3 p-3",
        draggableCardState({ targeted: cue !== null, dragging: isDragging }),
        { [LIBRARY_TARGET_CLASS]: filling },
      )}
      data-parity-root="CardioSegmentCard"
      data-segment-id={segment.id}
      ref={dropRef}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <DragHandle handleRef={handleRef} />
        <SegmentTitle
          headingId={headingId}
          libraryExercises={libraryExercises}
          onReplaceExercise={openLibrary}
          position={position}
          segment={segment}
        />
        <RowActionsMenu
          actions={[
            {
              name: "up",
              label: "Move up",
              icon: ArrowUp,
              disabled: position === 1,
              onSelect: () => move("up"),
            },
            {
              name: "down",
              label: "Move down",
              icon: ArrowDown,
              disabled: position === cardio.segments.length,
              onSelect: () => move("down"),
            },
            {
              name: "remove",
              label: "Remove",
              icon: Trash2,
              tone: "destructive",
              onSelect: remove,
            },
          ]}
          label={`${label} actions`}
          size="xs"
        />
      </div>
      <div className="pl-9.5">
        {segment.kind === "rounds" ? (
          <RoundsFields
            cardio={cardio}
            editing={editing}
            libraryExercises={libraryExercises}
            onAddItem={openLibrary}
            onChange={onChange}
            position={position}
            segment={segment}
          />
        ) : (
          <SteadyFields
            cardio={cardio}
            editing={editing}
            onChange={onChange}
            segment={segment}
          />
        )}
      </div>
      {cue && <DropOverlay>{cue}</DropOverlay>}
    </article>
  );
}
