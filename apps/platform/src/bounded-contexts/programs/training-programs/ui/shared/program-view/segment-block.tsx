import type { ReactNode } from "react";

import {
  CardioTiming,
  type CardioSegment,
  type LibraryExercise,
  type RoundsSegment,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

import { ExerciseNameButton } from "./exercise-name-button";
import { PositionBadge } from "./position-badge";
import { exerciseNameOf, formatRest, roundsItemAmount } from "./program-view";
import { SEGMENT_KIND_LABELS } from "./segment-wording";
import {
  SegmentTable,
  type EffortColumn,
  type SegmentHeads,
  type SegmentRow,
} from "./segment-table";
import {
  roundsItemExerciseDetail,
  steadyExerciseDetail,
} from "./session-exercise-details";
import { TABLE_BESIDE_CLASS } from "./set-table";

type SegmentHeadingLevel = "h4" | "h5";

type SegmentHeadingProps = {
  level: SegmentHeadingLevel;
  number: number | null;
  id?: string;
  action?: ReactNode;
  children: ReactNode;
};

export function SegmentHeading({
  level: Heading,
  number,
  id,
  action,
  children,
}: SegmentHeadingProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
      {number !== null && <PositionBadge label={String(number)} />}
      <Heading
        className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-base font-semibold text-text-primary"
        id={id}
      >
        {children}
      </Heading>
      {action}
    </div>
  );
}

type SegmentPlace = { number: number; count: number };

type SegmentBlockProps = {
  segment: CardioSegment;
  place: SegmentPlace;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  layout: { heads: SegmentHeads; effort: EffortColumn };
};

type SegmentParts = { title: string; heading: ReactNode; rows: SegmentRow[] };

type NameSource = {
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  place: string | undefined;
};

function roundsRows(
  segment: RoundsSegment,
  { exercisesById, place }: NameSource,
): SegmentRow[] {
  const steps: SegmentRow[] =
    segment.items.length === 0
      ? [{ kind: "empty", key: "empty" }]
      : segment.items.flatMap((item) => {
          const exercise = exercisesById.get(item.exerciseId);
          const work: SegmentRow = {
            kind: "work",
            key: item.id,
            name: (
              <ExerciseNameButton
                detail={roundsItemExerciseDetail(segment, item, exercise)}
                exercise={exercise}
                place={place}
                size="in-table"
                weight="medium"
              />
            ),
            time: roundsItemAmount(item),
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
    const title = SEGMENT_KIND_LABELS.rounds;

    return {
      title,
      heading: (
        <span className="inline-flex min-h-12 items-center">{title}</span>
      ),
      rows: roundsRows(segment, names),
    };
  }
  const exercise = names.exercisesById.get(segment.exerciseId);

  return {
    title: exerciseNameOf(exercise),
    heading: (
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

/** One segment of a cardio day; numbered, and its name says where it sits, only when the day has several. */
export function SegmentBlock({
  segment,
  place: { number, count },
  exercisesById,
  layout,
}: SegmentBlockProps) {
  const several = count > 1;
  const { title, heading, rows } = partsOf(segment, {
    exercisesById,
    place: several ? `segment ${number}` : undefined,
  });

  return (
    <article
      className={cn("grid items-start gap-x-8 gap-y-2", TABLE_BESIDE_CLASS)}
      data-parity="segment"
    >
      <SegmentHeading level="h4" number={several ? number : null}>
        {heading}
      </SegmentHeading>
      <SegmentTable
        caption={`Segment ${number}, ${title}`}
        layout={layout}
        rows={rows}
      />
    </article>
  );
}

type SegmentListProps = {
  segments: readonly CardioSegment[];
  children: (segment: CardioSegment, index: number) => ReactNode;
};

export function SegmentList({ segments, children }: SegmentListProps) {
  return (
    <ol className="border-t border-border-subtle first:border-t-0">
      {segments.map((segment, index) => (
        <li
          className="border-t border-border-subtle p-4 first:border-t-0 @3xl:px-6 @3xl:py-5"
          key={segment.id}
        >
          {children(segment, index)}
        </li>
      ))}
    </ol>
  );
}
