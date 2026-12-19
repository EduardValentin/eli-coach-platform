import type { CardioSession } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { exerciseNameOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import {
  SegmentBlock,
  SegmentList,
  type SegmentExerciseName,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/segment-block";
import type { WeekView } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";

import { DayPage } from "./day-page";
import type { DocumentReading } from "./document-reading";
import type { CardioDay } from "./document-weeks";
import { ExerciseLink } from "./exercise-links";
import { LOG_SURFACE_CLASS, WriteInCell } from "./write-in-cell";

/** The index of the first segment each exercise appears in. */
function firstSegmentIndexOf(
  cardio: CardioSession,
): ReadonlyMap<string, number> {
  const first = new Map<string, number>();
  cardio.segments.forEach((segment, index) => {
    const ids =
      segment.kind === "steady"
        ? [segment.exerciseId]
        : segment.items.map((item) => item.exerciseId);
    for (const id of ids) if (!first.has(id)) first.set(id, index);
  });

  return first;
}

type CardioPart = { reading: DocumentReading; cardio: CardioSession };

function CardioSegments({ reading, cardio }: CardioPart) {
  const { exercisesById } = reading;
  const firstSegment = firstSegmentIndexOf(cardio);
  const wording = useDocumentWording();
  const linkedOnceIn =
    (segmentIndex: number): SegmentExerciseName =>
    (exerciseId, reach) =>
      firstSegment.get(exerciseId) === segmentIndex ? (
        <ExerciseLink
          exerciseId={exerciseId}
          exercisesById={exercisesById}
          reach={reach}
        />
      ) : (
        exerciseNameOf(exercisesById.get(exerciseId), wording)
      );

  return (
    <SegmentList segments={cardio.segments} size="document">
      {(segment, index) => (
        <SegmentBlock
          exercisesById={exercisesById}
          layout={{ size: "document", exerciseName: linkedOnceIn(index) }}
          place={{ number: index + 1, count: cardio.segments.length }}
          segment={segment}
        />
      )}
    </SegmentList>
  );
}

function CardioLog() {
  const { cardioDay } = useDocumentWording();

  return (
    <div
      className={cn(
        "grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-[6mm] rounded-tile px-[3mm] py-[2.4mm]",
        LOG_SURFACE_CLASS,
      )}
    >
      <WriteInCell kind="tick">{cardioDay.done}</WriteInCell>
      <WriteInCell kind="entry">{cardioDay.minutesDone}</WriteInCell>
      <WriteInCell kind="entry">{cardioDay.howDidItFeel}</WriteInCell>
    </div>
  );
}

export function CardioDayPage({
  reading,
  week,
  day,
}: {
  reading: DocumentReading;
  week: WeekView;
  day: CardioDay;
}) {
  return (
    <DayPage day={day} rhythm="gap" week={week}>
      <CardioSegments cardio={day.plan.cardio} reading={reading} />
      <CardioLog />
    </DayPage>
  );
}
