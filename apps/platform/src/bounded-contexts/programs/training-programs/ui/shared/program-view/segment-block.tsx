import type { ReactNode } from "react";

import {
  CardioTiming,
  type CardioSegment,
  type LibraryExercise,
  type RoundsSegment,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { cn } from "~/shared/design-system/lib";
import type { LinkReach } from "~/shared/design-system/primitives";

import { ExerciseNameButton } from "./exercise-name-button";
import { PositionBadge } from "./position-badge";
import { exerciseNameOf, formatRest, roundsItemAmount } from "./program-view";
import { useDocumentWording } from "./document-wording";
import {
  SegmentTable,
  type EffortColumn,
  type SegmentHeads,
  type SegmentRow,
  type SegmentSize,
} from "./segment-table";
import {
  roundsItemExerciseDetail,
  steadyExerciseDetail,
} from "./session-exercise-details";
import { TABLE_BESIDE_CLASS, UnitList } from "./day-layout";

type SegmentHeadingLevel = "h4" | "h5";

const HEADING_CLASSES: Record<
  SegmentSize,
  { frame: string; text: string; badge: SegmentSize }
> = {
  viewer: { frame: "", text: "text-base", badge: "viewer" },
  document: {
    frame: "min-h-document-row",
    text: "text-document-table",
    badge: "document",
  },
};

type SegmentHeadingProps = {
  level: SegmentHeadingLevel;
  size?: SegmentSize;
  number: number | null;
  id?: string;
  action?: ReactNode;
  children: ReactNode;
};

export function SegmentHeading({
  level: Heading,
  size = "viewer",
  number,
  id,
  action,
  children,
}: SegmentHeadingProps) {
  const classes = HEADING_CLASSES[size];

  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1",
        classes.frame,
      )}
    >
      {number !== null && (
        <PositionBadge label={String(number)} size={classes.badge} />
      )}
      <Heading
        className={cn(
          "flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 font-semibold text-text-primary",
          classes.text,
        )}
        id={id}
      >
        {children}
      </Heading>
      {action}
    </div>
  );
}

type SegmentPlace = { number: number; count: number };

/** How a printed session names an exercise, such as a link the first time it appears and plain text after. */
export type SegmentExerciseName = (
  exerciseId: string,
  reach: LinkReach,
) => ReactNode;

type SegmentBlockLayout =
  | { size: "viewer"; heads: SegmentHeads; effort: EffortColumn }
  | { size: "document"; exerciseName: SegmentExerciseName };

function namesOf(layout: SegmentBlockLayout): SegmentExerciseName | null {
  return layout.size === "document" ? layout.exerciseName : null;
}

type SegmentBlockProps = {
  segment: CardioSegment;
  place: SegmentPlace;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  layout: SegmentBlockLayout;
};

type SegmentParts = { title: string; heading: ReactNode; rows: SegmentRow[] };

type NameSource = {
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  place: string | undefined;
  exerciseName: SegmentExerciseName | null;
  sheet: DocumentWording;
};

function roundsRows(
  segment: RoundsSegment,
  { exercisesById, place, exerciseName, sheet }: NameSource,
): SegmentRow[] {
  const steps: SegmentRow[] =
    segment.items.length === 0
      ? [{ kind: "empty", key: "empty" }]
      : segment.items.flatMap((item) => {
          const exercise = exercisesById.get(item.exerciseId);
          const work: SegmentRow = {
            kind: "work",
            key: item.id,
            name: exerciseName ? (
              exerciseName(item.exerciseId, "line")
            ) : (
              <ExerciseNameButton
                detail={roundsItemExerciseDetail(segment, item, exercise)}
                exercise={exercise}
                place={place}
                size="in-table"
                weight="medium"
              />
            ),
            time: roundsItemAmount(item, sheet),
          };
          const easy: SegmentRow[] =
            segment.easySeconds > 0
              ? [
                  {
                    kind: "easy",
                    key: `${item.id}-easy`,
                    time: formatRest(segment.easySeconds),
                  },
                ]
              : [];

          return [work, ...easy];
        });
  const rest: SegmentRow[] =
    segment.restBetweenRoundsSeconds > 0
      ? [
          {
            kind: "rest",
            key: "rest",
            time: formatRest(segment.restBetweenRoundsSeconds),
          },
        ]
      : [];

  return [
    {
      kind: "rounds",
      key: "rounds",
      rounds: segment.rounds,
      total: `${CardioTiming.segmentMinutes(segment)} min`,
      intensity: segment.intensity,
    },
    ...steps,
    ...rest,
  ];
}

function partsOf(segment: CardioSegment, names: NameSource): SegmentParts {
  if (segment.kind === "rounds") {
    const title = names.sheet.cardio.kinds.rounds;

    return {
      title,
      heading: names.exerciseName ? (
        title
      ) : (
        <span className="inline-flex min-h-12 items-center">{title}</span>
      ),
      rows: roundsRows(segment, names),
    };
  }
  const exercise = names.exercisesById.get(segment.exerciseId);

  return {
    title: exerciseNameOf(exercise, names.sheet),
    heading: names.exerciseName ? (
      names.exerciseName(segment.exerciseId, "touch")
    ) : (
      <ExerciseNameButton
        detail={steadyExerciseDetail(segment, exercise)}
        exercise={exercise}
        place={names.place}
      />
    ),
    rows: [
      {
        kind: "steady",
        key: "steady",
        time: `${CardioTiming.segmentMinutes(segment)} min`,
        intensity: segment.intensity,
      },
    ],
  };
}

const HEADING_LEVEL: Record<SegmentSize, SegmentHeadingLevel> = {
  viewer: "h4",
  document: "h5",
};

/** In the document a segment's name stands in the term column beside its table on the sheet, and above it on a phone. */
const SIZE_CLASS: Record<SegmentSize, string> = {
  viewer: cn("gap-x-8", TABLE_BESIDE_CLASS),
  document:
    "sheet:grid-cols-[minmax(0,var(--document-term-column))_minmax(0,22em)] sheet:gap-x-(--document-term-gap)",
};

/** One segment of a cardio day; numbered, and its name says where it sits, only when the day has several. */
export function SegmentBlock({
  segment,
  place: { number, count },
  exercisesById,
  layout,
}: SegmentBlockProps) {
  const { size } = layout;
  const sheet = useDocumentWording();
  const several = count > 1;
  const { title, heading, rows } = partsOf(segment, {
    exercisesById,
    place: several ? `segment ${number}` : undefined,
    exerciseName: namesOf(layout),
    sheet,
  });

  return (
    <article className={cn("grid items-start gap-y-2", SIZE_CLASS[size])}>
      <SegmentHeading
        level={HEADING_LEVEL[size]}
        number={several ? number : null}
        size={size}
      >
        {heading}
      </SegmentHeading>
      <SegmentTable
        caption={sheet.cardio.segmentCaption(number, title)}
        layout={layout.size === "document" ? { size: "document" } : layout}
        rows={rows}
      />
    </article>
  );
}

type SegmentListProps = {
  segments: readonly CardioSegment[];
  size?: SegmentSize;
  children: (segment: CardioSegment, index: number) => ReactNode;
};

export function SegmentList({ segments, size, children }: SegmentListProps) {
  return (
    <UnitList items={segments} keyOf={(segment) => segment.id} size={size}>
      {children}
    </UnitList>
  );
}
