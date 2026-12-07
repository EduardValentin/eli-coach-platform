import type { ReactNode } from "react";

import type {
  CardioSegment,
  LibraryExercise,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

import { ExerciseNameButton } from "./exercise-name-button";
import { PositionBadge } from "./position-badge";
import { exerciseNameOf } from "./program-view";
import { steadyExerciseDetail } from "./session-exercise-details";
import {
  SegmentTable,
  type EffortColumn,
  type SegmentHeads,
} from "./segment-table";
import { TABLE_BESIDE_CLASS } from "./set-table";

type SegmentPlace = { number: number; count: number };

type SegmentBlockProps = {
  segment: CardioSegment;
  place: SegmentPlace;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  layout: { heads: SegmentHeads; effort: EffortColumn };
};

/** One segment of a cardio day; numbered, and its name says where it sits, only when the day has several. */
export function SegmentBlock({
  segment,
  place: { number, count },
  exercisesById,
  layout,
}: SegmentBlockProps) {
  const several = count > 1;
  const exercise = exercisesById.get(segment.exerciseId);

  return (
    <article
      className={cn("grid items-start gap-x-8 gap-y-2", TABLE_BESIDE_CLASS)}
      data-parity="segment"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
        {several && <PositionBadge label={String(number)} />}
        <h4 className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-base font-semibold text-text-primary">
          <ExerciseNameButton
            detail={steadyExerciseDetail(segment, exercise)}
            exercise={exercise}
            place={several ? `segment ${number}` : undefined}
          />
        </h4>
      </div>
      <SegmentTable
        caption={`Segment ${number}, ${exerciseNameOf(exercise)}`}
        intensity={segment.intensity}
        layout={layout}
        minutes={segment.minutes}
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
